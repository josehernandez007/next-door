import {
  buildCollider,
  doorObb,
  moveWithCollision,
  pushOutOfObb,
  pushOutOfRect,
  segmentHitsObb,
  segmentHitsRect,
  type Collider,
  type Obb,
} from "../collision";
import type { DoorState } from "../player";
import type { FloorLevel, HouseConfig, Rect, Vec2 } from "../houses/types";
import type { NeighborConfig, NeighborState } from "./types";

export const NEIGHBOR_RADIUS = 0.3;
const CELL = 0.25;
const TURN_RATE = 7; // radians per second
const DOOR_OPEN_RANGE = 1.5;
const LOSE_SIGHT_GRACE = 0.6; // seconds out of sight before he gives up the chase
const ARRIVE = 0.35;

export interface PlayerView {
  pos: Vec2;
  crouching: boolean;
  hidden: boolean;
  /** Story level the player is on (default 0). */
  level?: FloorLevel;
}

interface Grid {
  cols: number;
  rows: number;
  minX: number;
  minZ: number;
  blocked: Uint8Array;
}

function angleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Yaw (same convention as the player) that faces direction (dx, dz). */
export function yawToward(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

/**
 * Neighbor brain: patrol -> chase -> search -> patrol, plus caught.
 * Pure game logic (no Three.js) so it can be unit tested.
 */
export class NeighborAI {
  readonly config: NeighborConfig;
  readonly house: HouseConfig;
  readonly collider: Collider;
  readonly level: FloorLevel;
  pos: Vec2;
  yaw: number;
  state: NeighborState = "patrol";
  lastSeenPos: Vec2 | null = null;
  /** True while he can currently see the player. */
  seesPlayer = false;
  /** Walk cycle amount, 0..1, for swinging arms and legs. */
  walkAmount = 0;
  walkPhase = 0;

  private doors: DoorState[];
  private waypoint = 0;
  private pauseTimer = 0;
  private lostTimer = 0;
  private searchTimer = 0;
  private searchArrived = false;
  private searchTotal = 0;
  private searchLookBase = 0;
  private grid: Grid;
  private path: Vec2[] = [];
  private pathGoal: Vec2 | null = null;
  private repathTimer = 0;
  /** Seconds spent trying to walk without making progress. */
  private stuckTimer = 0;
  private stuckAnchor: Vec2 | null = null;
  /** Seconds left of a sidestep maneuver to get around an obstacle. */
  private sidestepTimer = 0;
  private sidestepDir = 1;
  /** How many times in a row we've been stuck on the current goal. */
  private stuckCount = 0;
  private stuckGoalDist = Infinity;
  private stuckPathDist = Infinity;
  private stuckGoalRef: Vec2 | null = null;

  constructor(config: NeighborConfig, house: HouseConfig, collider: Collider, doors: DoorState[]) {
    this.config = config;
    this.house = house;
    this.level = config.level ?? 0;
    this.collider = this.level === 0 ? collider : buildCollider(house, this.level);
    this.doors = doors.filter((d) => (d.door.level ?? 0) === this.level);
    const start = config.spawn ?? config.patrolWaypoints[0] ?? house.spawn;
    this.pos = { x: start.x, z: start.z };
    this.yaw = config.spawn?.yaw ?? Math.PI; // face into the house (+z is the street)
    this.grid = this.buildGrid();
    // Start heading for the next waypoint if spawned on the first one.
    if (!config.spawn && config.patrolWaypoints.length > 1) this.waypoint = 1;
  }

  reset(): void {
    const start = this.config.spawn ?? this.config.patrolWaypoints[0] ?? this.house.spawn;
    this.pos = { x: start.x, z: start.z };
    this.yaw = this.config.spawn?.yaw ?? Math.PI;
    this.state = "patrol";
    this.lastSeenPos = null;
    this.seesPlayer = false;
    this.walkAmount = 0;
    this.waypoint = !this.config.spawn && this.config.patrolWaypoints.length > 1 ? 1 : 0;
    this.pauseTimer = 0;
    this.lostTimer = 0;
    this.searchTimer = 0;
    this.searchArrived = false;
    this.path = [];
    this.pathGoal = null;
    this.stuckTimer = 0;
    this.stuckAnchor = null;
    this.sidestepTimer = 0;
    this.stuckCount = 0;
    this.stuckGoalDist = Infinity;
  }

  private doorObbs(): Obb[] {
    return this.doors.map((d) => doorObb(d.door, d.open));
  }

  /** Solids that block sight: walls and closets (furniture is low). */
  private sightRects(): Rect[] {
    return [
      ...this.house.walls.filter((w) => w.kind === "wall" && (w.level ?? 0) === this.level),
      ...this.house.closets.filter((c) => (c.level ?? 0) === this.level),
    ];
  }

  /** Doors that block sight: mostly closed panels. */
  private sightDoors(): Obb[] {
    return this.doors.filter((d) => d.open < 0.6).map((d) => doorObb(d.door, d.open));
  }

  hasLineOfSight(a: Vec2, b: Vec2): boolean {
    for (const r of this.sightRects()) if (segmentHitsRect(a, b, r)) return false;
    for (const d of this.sightDoors()) if (segmentHitsObb(a, b, d)) return false;
    return true;
  }

  /** Can the neighbor see the player right now? */
  canSee(player: PlayerView): boolean {
    if (player.hidden) return false; // hiding in a closet breaks detection
    if ((player.level ?? 0) !== this.level) return false; // cannot see through floors/ceilings
    const dx = player.pos.x - this.pos.x;
    const dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const range = player.crouching ? this.config.crouchVisionRange : this.config.visionRange;
    if (dist > range) return false;
    if (dist > this.config.catchRadius) {
      const f = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
      const dot = (dx / dist) * f.x + (dz / dist) * f.z;
      const half = (this.config.visionHalfAngleDeg * Math.PI) / 180;
      // Close behind him he can still hear/notice a standing player within 1.5 m.
      if (dot < Math.cos(half) && !(dist < 1.5 && !player.crouching)) return false;
    }
    return this.hasLineOfSight(this.pos, player.pos);
  }

  update(dt: number, player: PlayerView): void {
    if (this.state === "caught") {
      this.walkAmount += (0 - this.walkAmount) * Math.min(1, dt * 8);
      return;
    }

    this.seesPlayer = this.canSee(player);
    const dist = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);

    // Catch an unhidden player on the same floor who gets too close.
    if (!player.hidden && (player.level ?? 0) === this.level && dist <= this.config.catchRadius) {
      this.state = "caught";
      this.faceToward(player.pos, dt, 20);
      return;
    }

    switch (this.state) {
      case "patrol":
        if (this.seesPlayer) this.startChase(player);
        else this.patrol(dt);
        break;
      case "chase":
        if (this.seesPlayer) {
          this.lostTimer = 0;
          this.lastSeenPos = { x: player.pos.x, z: player.pos.z };
          this.goTo(this.lastSeenPos, this.config.chaseSpeed, dt);
        } else {
          this.lostTimer += dt;
          if (this.lastSeenPos) this.goTo(this.lastSeenPos, this.config.chaseSpeed, dt);
          if (this.lostTimer >= LOSE_SIGHT_GRACE || player.hidden) this.startSearch();
        }
        break;
      case "search":
        if (this.seesPlayer) {
          this.startChase(player);
          break;
        }
        this.search(dt);
        break;
    }
  }

  private startChase(player: PlayerView): void {
    this.state = "chase";
    this.lostTimer = 0;
    this.lastSeenPos = { x: player.pos.x, z: player.pos.z };
    this.pathGoal = null;
  }

  private startSearch(): void {
    this.state = "search";
    this.searchTimer = 0;
    this.searchArrived = false;
    this.searchTotal = 0;
    this.stuckCount = 0;
    this.pathGoal = null;
    if (!this.lastSeenPos) this.lastSeenPos = { ...this.pos };
  }

  private patrol(dt: number): void {
    const wps = this.config.patrolWaypoints;
    if (wps.length === 0) return;
    if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      // Look around slowly while paused.
      this.yaw += Math.sin(this.pauseTimer * 3) * dt * 0.8;
      this.settleWalk(dt, false);
      return;
    }
    const target = wps[this.waypoint % wps.length];
    const arrived = this.goTo(target, this.config.patrolSpeed, dt);
    if (arrived) {
      this.waypoint = (this.waypoint + 1) % wps.length;
      this.pauseTimer = this.config.waypointPauseSec ?? 0.8;
      this.stuckCount = 0;
    } else if (this.stuckCount >= 3) {
      // Couldn't reach this waypoint after several recovery attempts: move on.
      this.waypoint = (this.waypoint + 1) % wps.length;
      this.stuckCount = 0;
      this.path = [];
      this.pathGoal = null;
    }
  }

  private search(dt: number): void {
    const goal = this.lastSeenPos!;
    this.searchTotal += dt;
    // Never search forever: if he can't reach the spot (blocked by a door panel,
    // furniture, or a corner), give up and go back to patrolling.
    if (this.searchTotal >= this.config.searchDurationSec + 6 || (this.stuckCount >= 4 && !this.searchArrived)) {
      this.endSearch();
      return;
    }
    if (!this.searchArrived) {
      const arrived = this.goTo(goal, this.config.patrolSpeed * 1.2, dt);
      if (arrived || Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < ARRIVE + 0.2) {
        this.searchArrived = true;
        this.searchLookBase = this.yaw;
      }
      return;
    }
    this.searchTimer += dt;
    // Look left and right.
    const want = this.searchLookBase + Math.sin(this.searchTimer * 2.2) * 1.3;
    this.yaw += angleDiff(this.yaw, want) * Math.min(1, dt * 5);
    this.settleWalk(dt, false);
    if (this.searchTimer >= this.config.searchDurationSec) this.endSearch();
  }

  private endSearch(): void {
    {
      this.state = "patrol";
      this.pathGoal = null;
      this.path = [];
      this.stuckCount = 0;
      this.sidestepTimer = 0;
      // Resume at the closest waypoint.
      let best = 0;
      let bestD = Infinity;
      this.config.patrolWaypoints.forEach((w, i) => {
        const d = Math.hypot(w.x - this.pos.x, w.z - this.pos.z);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      this.waypoint = best;
    }
  }

  private settleWalk(dt: number, moving: boolean): void {
    this.walkAmount += ((moving ? 1 : 0) - this.walkAmount) * Math.min(1, dt * 8);
  }

  private faceToward(p: Vec2, dt: number, rate = TURN_RATE): void {
    const dx = p.x - this.pos.x;
    const dz = p.z - this.pos.z;
    if (Math.hypot(dx, dz) < 1e-4) return;
    this.yaw += angleDiff(this.yaw, yawToward(dx, dz)) * Math.min(1, dt * rate);
  }

  /** Walk toward a goal along a path. Returns true when arrived. */
  private goTo(goal: Vec2, speed: number, dt: number): boolean {
    if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < ARRIVE) {
      this.settleWalk(dt, false);
      return true;
    }
    this.repathTimer -= dt;
    const goalMoved = !this.pathGoal || Math.hypot(goal.x - this.pathGoal.x, goal.z - this.pathGoal.z) > 0.6;
    if (goalMoved || this.path.length === 0 || this.repathTimer <= 0) {
      this.path = this.findPath(this.pos, goal);
      this.pathGoal = { ...goal };
      this.repathTimer = 0.5;
    }
    // Drop reached path points.
    while (this.path.length > 1 && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < 0.3) {
      this.path.shift();
    }
    let next = this.path[0] ?? goal;
    if (this.sidestepTimer > 0) {
      // Slide sideways (perpendicular to the path) to get around whatever blocks us.
      this.sidestepTimer -= dt;
      const ddx = next.x - this.pos.x;
      const ddz = next.z - this.pos.z;
      const dl = Math.hypot(ddx, ddz) || 1;
      next = {
        x: this.pos.x + (-ddz / dl) * this.sidestepDir * 1.0 + (ddx / dl) * 0.35,
        z: this.pos.z + (ddx / dl) * this.sidestepDir * 1.0 + (ddz / dl) * 0.35,
      };
    }
    const dx = next.x - this.pos.x;
    const dz = next.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-5) {
      this.settleWalk(dt, false);
      return this.path.length <= 1 && Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < ARRIVE + 0.2;
    }
    this.openDoorsAhead(next);
    const step = Math.min(d, speed * dt);
    const before = { ...this.pos };
    this.pos = moveWithCollision(this.pos, (dx / d) * step, (dz / d) * step, this.collider, this.doorObbs(), NEIGHBOR_RADIUS);
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
    this.trackStuck(dt, goal);
    this.settleWalk(dt, moved > 0.0005);
    this.walkPhase += moved * 5.5;
    const mx = this.pos.x - before.x;
    const mz = this.pos.z - before.z;
    if (moved > 0.0005) this.yaw += angleDiff(this.yaw, yawToward(mx, mz)) * Math.min(1, dt * TURN_RATE);
    else this.faceToward(next, dt);
    return false;
  }

  /** Detect being stuck against a door panel / corner and recover (sidestep + repath). */
  private trackStuck(dt: number, goal: Vec2): void {
    if (this.stuckGoalRef && Math.hypot(goal.x - this.stuckGoalRef.x, goal.z - this.stuckGoalRef.z) > 0.6) {
      this.stuckGoalDist = Infinity;
      this.stuckCount = 0;
    }
    this.stuckGoalRef = { ...goal };
    if (!this.stuckAnchor) {
      this.stuckAnchor = { ...this.pos };
      this.stuckTimer = 0;
      return;
    }
    this.stuckTimer += dt;
    if (this.stuckTimer < 0.7) return;
    const progress = Math.hypot(this.pos.x - this.stuckAnchor.x, this.pos.z - this.stuckAnchor.z);
    this.stuckAnchor = { ...this.pos };
    this.stuckTimer = 0;
    // Progress toward the next path point counts too: a valid detour can move
    // away from the final goal for a while (around a table or through a doorway).
    const goalD = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    const next = this.path[0] ?? goal;
    const pathD = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
    const closerToGoal = goalD < this.stuckGoalDist - 0.25;
    const closerToPath = this.stuckPathDist !== Infinity && pathD < this.stuckPathDist - 0.2;
    const followingPath = progress > 0.35 && pathD < this.stuckPathDist - 0.08;
    this.stuckPathDist = pathD;
    if (closerToGoal || closerToPath || followingPath) {
      if (closerToGoal) this.stuckGoalDist = goalD;
      if (this.sidestepTimer <= 0) this.stuckCount = 0;
      return;
    }
    // Stuck: try a sidestep to alternating sides and force a fresh path.
    this.stuckCount++;
    this.sidestepDir = this.stuckCount % 2 === 1 ? 1 : -1;
    this.sidestepTimer = 0.55;
    this.path = [];
    this.pathGoal = null;
    this.repathTimer = 0;
    void goal;
  }

  /** Open closed, unlocked doors he is walking up to. */
  private openDoorsAhead(next: Vec2): void {
    for (const d of this.doors) {
      if (d.door.locked || d.target === 1) continue;
      const c = doorObb(d.door, 0);
      const dist = Math.hypot(c.cx - this.pos.x, c.cz - this.pos.z);
      if (dist > DOOR_OPEN_RANGE) continue;
      // Only doors roughly on the way to the next path point.
      const toDoor = Math.hypot(c.cx - next.x, c.cz - next.z);
      if (toDoor > dist + 0.6 && dist > 0.9) continue;
      d.target = 1;
    }
  }

  // ---------- Grid pathfinding ----------

  private buildGrid(): Grid {
    const b = this.collider.bounds;
    const cols = Math.ceil((b.maxX - b.minX) / CELL);
    const rows = Math.ceil((b.maxZ - b.minZ) / CELL);
    const grid: Grid = { cols, rows, minX: b.minX, minZ: b.minZ, blocked: new Uint8Array(cols * rows) };
    const pad = NEIGHBOR_RADIUS + 0.04;
    // Rasterize each static rect onto only the grid cells it can overlap.
    for (const r of this.collider.rects) {
      const i0 = Math.max(0, Math.floor((r.minX - pad - b.minX) / CELL));
      const i1 = Math.min(cols - 1, Math.floor((r.maxX + pad - b.minX) / CELL));
      const j0 = Math.max(0, Math.floor((r.minZ - pad - b.minZ) / CELL));
      const j1 = Math.min(rows - 1, Math.floor((r.maxZ + pad - b.minZ) / CELL));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (grid.blocked[j * cols + i]) continue;
          const p = this.cellCenter(grid, i, j);
          if (pushOutOfRect({ x: p.x, z: p.z }, pad, r)) grid.blocked[j * cols + i] = 1;
        }
      }
    }
    // Locked doors always block; unlocked doors are treated as open for planning.
    // An open door's panel swings out beside the doorway, so block where that
    // panel stands (otherwise paths cut straight through the swung-open door and
    // the neighbor gets stuck against it).
    const locked = [
      ...this.doors.filter((d) => d.door.locked).map((d) => doorObb(d.door, 0)),
      ...this.doors.filter((d) => !d.door.locked).map((d) => doorObb(d.door, 1)),
    ];
    for (const o of locked) {
      const reach = o.halfLen + o.halfThick + pad;
      const i0 = Math.max(0, Math.floor((o.cx - reach - b.minX) / CELL));
      const i1 = Math.min(cols - 1, Math.floor((o.cx + reach - b.minX) / CELL));
      const j0 = Math.max(0, Math.floor((o.cz - reach - b.minZ) / CELL));
      const j1 = Math.min(rows - 1, Math.floor((o.cz + reach - b.minZ) / CELL));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (grid.blocked[j * cols + i]) continue;
          const p = this.cellCenter(grid, i, j);
          if (pushOutOfObb({ x: p.x, z: p.z }, pad, o)) grid.blocked[j * cols + i] = 1;
        }
      }
    }
    return grid;
  }

  private cellCenter(g: Grid, i: number, j: number): Vec2 {
    return { x: g.minX + (i + 0.5) * CELL, z: g.minZ + (j + 0.5) * CELL };
  }

  private cellOf(g: Grid, p: Vec2): [number, number] {
    const i = Math.max(0, Math.min(g.cols - 1, Math.floor((p.x - g.minX) / CELL)));
    const j = Math.max(0, Math.min(g.rows - 1, Math.floor((p.z - g.minZ) / CELL)));
    return [i, j];
  }

  private nearestFree(g: Grid, i: number, j: number): [number, number] {
    if (!g.blocked[j * g.cols + i]) return [i, j];
    for (let r = 1; r < 8; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= g.cols || nj >= g.rows) continue;
          if (!g.blocked[nj * g.cols + ni]) return [ni, nj];
        }
      }
    }
    return [i, j];
  }

  /** Door panels that block walking right now (locked closed doors + swung-open panels). */
  private blockingDoorPanels(): Obb[] {
    const out: Obb[] = [];
    for (const d of this.doors) {
      if (d.door.locked) out.push(doorObb(d.door, 0));
      else if (d.open > 0.5) out.push(doorObb(d.door, d.open));
    }
    return out;
  }

  private clearLine(a: Vec2, b: Vec2): boolean {
    const locked = this.blockingDoorPanels();
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(len / 0.15));
    for (let s = 0; s <= steps; s++) {
      const p = { x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps };
      const q = { ...p };
      let hit = false;
      for (const r of this.collider.rects) if (pushOutOfRect(q, NEIGHBOR_RADIUS + 0.02, r)) hit = true;
      for (const o of locked) if (pushOutOfObb(q, NEIGHBOR_RADIUS + 0.02, o)) hit = true;
      if (hit) return false;
    }
    return true;
  }

  /** A* on the grid, then smoothed. Returns points to walk through (excluding start). */
  findPath(from: Vec2, to: Vec2): Vec2[] {
    if (this.clearLine(from, to)) return [{ ...to }];
    const g = this.grid;
    const [si, sj] = this.nearestFree(g, ...this.cellOf(g, from));
    const [gi, gj] = this.nearestFree(g, ...this.cellOf(g, to));
    const start = sj * g.cols + si;
    const goal = gj * g.cols + gi;
    const n = g.cols * g.rows;
    const gScore = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const h = (k: number) => Math.hypot((k % g.cols) - gi, Math.floor(k / g.cols) - gj);
    gScore[start] = 0;
    const open: number[] = [start];
    let found = false;
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) {
        if (gScore[open[k]] + h(open[k]) < gScore[open[bi]] + h(open[bi])) bi = k;
      }
      const cur = open.splice(bi, 1)[0];
      if (cur === goal) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ci = cur % g.cols;
      const cj = Math.floor(cur / g.cols);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= g.cols || nj >= g.rows) continue;
          const nk = nj * g.cols + ni;
          if (g.blocked[nk]) continue;
          if (di !== 0 && dj !== 0) {
            // Don't cut corners.
            if (g.blocked[cj * g.cols + ni] || g.blocked[nj * g.cols + ci]) continue;
          }
          const cost = gScore[cur] + (di !== 0 && dj !== 0 ? Math.SQRT2 : 1);
          if (cost < gScore[nk]) {
            gScore[nk] = cost;
            came[nk] = cur;
            open.push(nk);
          }
        }
      }
    }
    if (!found) return [{ ...to }];
    const cells: Vec2[] = [];
    for (let k = goal; k !== -1 && k !== start; k = came[k]) {
      cells.push(this.cellCenter(g, k % g.cols, Math.floor(k / g.cols)));
    }
    cells.reverse();
    cells.push({ ...to });
    // Smooth: skip points reachable in a straight line.
    const out: Vec2[] = [];
    let anchor = from;
    let idx = 0;
    while (idx < cells.length) {
      let far = idx;
      for (let k = cells.length - 1; k > idx; k--) {
        if (this.clearLine(anchor, cells[k])) {
          far = k;
          break;
        }
      }
      out.push(cells[far]);
      anchor = cells[far];
      idx = far + 1;
    }
    return out;
  }
}

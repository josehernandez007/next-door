import {
  buildCollider,
  doorObb,
  floorAtElevation,
  moveWithCollision,
  segmentHitsObb,
  segmentHitsRect,
  stairElevationAt,
  type Collider,
  type Obb,
} from "./collision";
import { FLOOR_HEIGHT, type Cabinet, type Room, type Closet, type Door, type EasterEgg, type FloorLevel, type HideSpot, type HouseConfig, type ItemSpawn, type Vec2 } from "./houses/types";

export const EYE_STAND = 1.65;
export const EYE_CROUCH = 1.0;
export const WALK_SPEED = 3.2;
export const CROUCH_SPEED = 1.6;
export const INTERACT_RANGE = 2.3;
/** Lives at the start of every new game. */
export const START_LIVES = 3;

/** Sound-effect events produced by interactions (played by the audio engine). */
export type SfxEvent = "door-open" | "door-close" | "cabinet-open" | "cabinet-close" | "closet" | "key" | "egg" | "unlock";
const DOOR_SWING_SECONDS = 0.45;

/** Pick which house hides the single Basement Key. Pass an index for deterministic tests. */
export function pickKeyHouseIndex(count: number, index?: number, random: () => number = Math.random): number {
  if (count <= 0) return 0;
  if (index !== undefined && Number.isFinite(index)) return ((Math.floor(index) % count) + count) % count;
  return Math.min(count - 1, Math.floor(random() * count));
}

/**
 * Pick the house that hides the key this run: random, but never the same house
 * as the previous run (when there is more than one house).
 */
export function pickNextKeyHouseId(
  houseIds: string[],
  lastHouseId: string | null | undefined,
  rng: () => number = Math.random,
): string | null {
  if (houseIds.length === 0) return null;
  const pool = houseIds.length > 1 && lastHouseId ? houseIds.filter((id) => id !== lastHouseId) : houseIds;
  const choices = pool.length ? pool : houseIds;
  const i = Math.min(choices.length - 1, Math.max(0, Math.floor(rng() * choices.length)));
  return choices[i];
}

export interface CabinetState {
  cabinet: Cabinet;
  /** 0 = closed, 1 = open. */
  open: number;
  target: 0 | 1;
}

export interface DoorState {
  door: Door;
  /** 0 = closed, 1 = open. */
  open: number;
  target: 0 | 1;
}

export type InteractTarget =
  | { type: "door"; door: DoorState }
  | { type: "closet"; closet: Closet; action: "hide" | "exit" }
  | { type: "item"; item: ItemSpawn }
  | { type: "egg"; egg: EasterEgg }
  | { type: "cabinet"; cabinet: CabinetState };

export interface PlayerInput {
  /** Forward/back, -1..1. */
  forward: number;
  /** Strafe right/left, -1..1. */
  strafe: number;
}

/**
 * Game rules for Split 1, kept free of Three.js so they can be unit tested.
 */
export class Game {
  readonly house: HouseConfig;
  readonly collider: Collider;
  readonly colliders: Record<FloorLevel, Collider>;
  readonly doors: DoorState[];
  pos: Vec2;
  /** Vertical height of the player's feet (0 = ground floor, FLOOR_HEIGHT = 2nd floor). */
  elevation = 0;
  yaw: number;
  crouching = false;
  eyeHeight = EYE_STAND;
  hiddenIn: Closet | null = null;
  /** Set by the Neighbor when he catches the player (Split 2). */
  caught = false;
  /** Last message from an interaction (e.g. locked door). */
  message: string | null = null;
  private messageTimer = 0;
  /** Ids of keys/items picked up this run. */
  readonly inventory = new Set<string>();
  /** Ids of Easter eggs found this run. */
  readonly eggsFound = new Set<string>();
  /** True once the basement door has been unlocked with the key. */
  won = false;
  /** Seconds played this run (frozen on win or caught). */
  elapsed = 0;
  private lockedAtStart = new Map<string, boolean>();
  /** Neighborhood: the one key item that exists this run. */
  runKey: ItemSpawn | null = null;
  /** Neighborhood: house id where the key is hidden this run. */
  keyHouseId: string | null = null;
  /** House id that hid the key on the previous run (never repeated). */
  lastKeyHouseId: string | null = null;
  /** Where the key is hidden this run (neighborhood). */
  keySpot: HideSpot | null = null;
  /** Openable cabinets. */
  readonly cabinets: CabinetState[];
  /** Deterministic key placement (tests / screenshots): house index and spot kind. */
  private forcedKeyIndex: number | undefined;
  private forcedSpotKind: string | undefined;
  private rng: () => number;
  /** Neighborhood: house ids whose basement door has been unlocked (kept across catches). */
  readonly cleared = new Set<string>();
  /** Neighborhood: set when a house is newly cleared; read (and cleared) by the HUD. */
  lastCleared: string | null = null;
  /** Set when an Easter egg is found; read (and cleared) by the HUD. */
  lastEggFound: EasterEgg | null = null;
  /** False while paused or on a menu, so the run timer stops. */
  clockRunning = true;
  /** Lives left this game (3 at the start; each catch costs one). */
  lives = START_LIVES;
  /** True after the last life is lost. */
  gameOver = false;
  /** Sound events waiting to be played; drained by the main loop. */
  readonly sfx: SfxEvent[] = [];

  constructor(house: HouseConfig, keyHouseIndex?: number, opts: { lastKeyHouseId?: string | null; spotKind?: string; rng?: () => number } = {}) {
    this.house = house;
    this.forcedKeyIndex = keyHouseIndex;
    this.forcedSpotKind = opts.spotKind;
    this.lastKeyHouseId = opts.lastKeyHouseId ?? null;
    this.rng = opts.rng ?? Math.random;
    this.cabinets = (house.cabinets ?? []).map((cabinet) => ({ cabinet, open: 0, target: 0 }));
    this.colliders = { 0: buildCollider(house, 0), 1: buildCollider(house, 1) };
    this.collider = this.colliders[0];
    this.doors = house.doors.map((door) => ({
      door,
      open: door.startsOpen ? 1 : 0,
      target: door.startsOpen ? 1 : 0,
    }));
    this.pos = { x: house.spawn.x, z: house.spawn.z };
    this.yaw = house.spawn.yaw;
    for (const d of house.doors) this.lockedAtStart.set(d.id, d.locked);
    if (this.isNeighborhood) this.placeKey(keyHouseIndex);
  }

  /** House ids that have somewhere to hide the key. */
  keyHouseIds(): string[] {
    const spots = this.house.hideSpots ?? [];
    if (spots.length) return [...new Set(spots.map((s) => s.id.split(":")[0]))];
    return (this.house.items ?? []).filter((i) => i.kind === "key").map((k) => k.id.split(":")[0]);
  }

  /**
   * Neighborhood: hide the single Basement Key in one house, in one of that
   * house's hiding spots. The house is never the same as the previous run
   * unless an explicit index is given (tests / screenshots).
   */
  placeKey(index?: number): void {
    const spots = this.house.hideSpots ?? [];
    if (spots.length) {
      const ids = this.keyHouseIds();
      let houseId: string | null;
      if (index !== undefined && Number.isFinite(index)) houseId = ids[pickKeyHouseIndex(ids.length, index)];
      else houseId = pickNextKeyHouseId(ids, this.lastKeyHouseId, this.rng);
      const inHouse = spots.filter((s) => s.id.split(":")[0] === houseId);
      let choices = inHouse;
      if (this.forcedSpotKind) {
        const f = inHouse.filter((s) => s.kind === this.forcedSpotKind);
        if (f.length) choices = f;
      }
      const spot = choices[Math.min(choices.length - 1, Math.floor(this.rng() * choices.length))] ?? inHouse[0];
      this.keySpot = spot ?? null;
      this.keyHouseId = houseId;
      this.runKey = spot
        ? { id: houseId + ":basement-key", kind: "key", x: spot.x, z: spot.z, y: spot.y ?? 0.1, level: spot.level, unlocks: houseId + ":basement", label: "Basement Key" }
        : null;
      if (houseId) this.lastKeyHouseId = houseId;
      return;
    }
    const keys = (this.house.items ?? []).filter((i) => i.kind === "key");
    const key = keys[pickKeyHouseIndex(keys.length, index)] ?? null;
    this.runKey = key;
    this.keyHouseId = key ? key.id.split(":")[0] : null;
  }

  cabinetState(id: string | undefined): CabinetState | undefined {
    return this.cabinets.find((c) => c.cabinet.id === id);
  }

  /** True if the run key can be seen / picked up right now. */
  keyReachable(item: ItemSpawn): boolean {
    if (!this.keySpot || item.id !== this.runKey?.id) return true;
    const spot = this.keySpot;
    if (spot.kind === "under-bed") return this.crouching;
    if (spot.kind === "closet") return this.hiddenIn?.id === spot.closetId;
    if (spot.kind === "cabinet") {
      const c = this.cabinetState(spot.cabinetId);
      return !!c && c.open > 0.6;
    }
    return true;
  }

  /** True if the run key should be drawn right now. */
  keyVisible(): boolean {
    if (!this.runKey || !this.keySpot) return true;
    if (this.keySpot.kind === "cabinet") {
      const c = this.cabinetState(this.keySpot.cabinetId);
      return !!c && c.open > 0.35;
    }
    return true;
  }

  /** Items that exist this run (neighborhood: only the one chosen key). */
  get activeItems(): ItemSpawn[] {
    const items = this.house.items ?? [];
    if (!this.isNeighborhood) return items;
    if ((this.house.hideSpots ?? []).length) return this.runKey ? [this.runKey] : [];
    return items.filter((i) => i.kind !== "key" || i.id === this.runKey?.id);
  }

  get hasKey(): boolean {
    if (this.runKey && (this.house.hideSpots ?? []).length && this.isNeighborhood) return this.inventory.has(this.runKey.id);
    return (this.house.items ?? []).some((i) => i.kind === "key" && this.inventory.has(i.id));
  }

  /** The key that unlocks a door, if the house has one. */
  private keyFor(doorId: string): ItemSpawn | undefined {
    if (this.isNeighborhood && this.basementHouse(doorId)) return this.runKey ?? undefined;
    return (this.house.items ?? []).find((i) => i.kind === "key" && i.unlocks === doorId);
  }

  private showMessage(text: string): string {
    this.message = text;
    this.messageTimer = 2.5;
    return text;
  }

  get speed(): number {
    return this.crouching ? CROUCH_SPEED : WALK_SPEED;
  }

  /** Current story level (0 = ground floor, 1 = 2nd floor). */
  get floor(): FloorLevel {
    return floorAtElevation(this.elevation);
  }

  /** House id for a prefixed basement door, or null if this isn't a basement door. */
  private basementHouse(doorId: string): string | null {
    if (doorId === "basement") return this.house.id;
    if (doorId.endsWith(":basement")) return doorId.slice(0, -":basement".length);
    return null;
  }

  /** Neighborhood: mark houses cleared from saved progress (their basement doors start open). */
  restoreCleared(ids: Iterable<string>): void {
    for (const id of ids) this.cleared.add(id);
    for (const d of this.doors) {
      const h = this.basementHouse(d.door.id);
      if (h && this.cleared.has(h)) {
        d.door.locked = false;
        d.open = 1;
        d.target = 1;
      }
    }
  }

  get isNeighborhood(): boolean {
    return !!this.house.lots;
  }

  /**
   * A neighbor caught the player: lose one life. With lives left the player can
   * Continue (see continueAfterCatch); at 0 lives it's Game Over.
   * Returns the lives remaining.
   */
  loseLife(): number {
    if (this.gameOver) return 0;
    this.lives = Math.max(0, this.lives - 1);
    if (this.lives === 0) this.gameOver = true;
    return this.lives;
  }

  /**
   * Continue after a catch with lives remaining: back to Maple Street, but the
   * Basement Key stays in the exact same house and hiding spot. If the player
   * was carrying it, it goes back to that hiding spot. Doors, cabinets, and
   * Easter eggs stay as they were.
   */
  continueAfterCatch(): void {
    this.pos = { x: this.house.spawn.x, z: this.house.spawn.z };
    this.elevation = 0;
    this.yaw = this.house.spawn.yaw;
    this.crouching = false;
    this.eyeHeight = EYE_STAND;
    this.hiddenIn = null;
    this.caught = false;
    this.message = null;
    this.messageTimer = 0;
    // Put the key back in its hiding spot (same house, same spot).
    if (this.runKey) this.inventory.delete(this.runKey.id);
    if (this.keySpot && this.runKey) {
      this.runKey.x = this.keySpot.x;
      this.runKey.z = this.keySpot.z;
    }
    if (!this.isNeighborhood) this.inventory.clear();
  }

  /**
   * Back to the start: position, doors, crouch, and hiding.
   * A brand new game: 3 lives, and the key moves to a different house.
   */
  reset(): void {
    this.lives = START_LIVES;
    this.gameOver = false;
    this.sfx.length = 0;
    for (const d of this.doors) {
      d.open = d.door.startsOpen ? 1 : 0;
      d.target = d.door.startsOpen ? 1 : 0;
    }
    this.pos = { x: this.house.spawn.x, z: this.house.spawn.z };
    this.elevation = 0;
    this.yaw = this.house.spawn.yaw;
    this.crouching = false;
    this.eyeHeight = EYE_STAND;
    this.hiddenIn = null;
    this.caught = false;
    this.message = null;
    this.messageTimer = 0;
    this.inventory.clear();
    this.eggsFound.clear();
    this.won = false;
    this.elapsed = 0;
    this.lastEggFound = null;
    for (const d of this.doors) d.door.locked = this.lockedAtStart.get(d.door.id) ?? d.door.locked;
    this.lastCleared = null;
    for (const c of this.cabinets) {
      c.open = 0;
      c.target = 0;
    }
    // New run: hide the key in a different random house. Every basement starts locked.
    if (this.isNeighborhood) this.placeKey(this.forcedKeyIndex);
  }

  toggleCrouch(): void {
    this.crouching = !this.crouching;
  }

  doorObbs(level: FloorLevel = this.floor): Obb[] {
    return this.doors.filter((d) => (d.door.level ?? 0) === level).map((d) => doorObb(d.door, d.open));
  }

  /** Direction the camera looks, flattened. */
  facing(): Vec2 {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  update(dt: number, input: PlayerInput): void {
    // Cabinet doors swing smoothly.
    for (const c of this.cabinets) {
      const step = dt / DOOR_SWING_SECONDS;
      if (c.open < c.target) c.open = Math.min(c.target, c.open + step);
      else if (c.open > c.target) c.open = Math.max(c.target, c.open - step);
    }

    // Doors swing smoothly.
    for (const d of this.doors) {
      const step = dt / DOOR_SWING_SECONDS;
      if (d.open < d.target) d.open = Math.min(d.target, d.open + step);
      else if (d.open > d.target) d.open = Math.max(d.target, d.open - step);
    }

    // Eye height eases between standing and crouching.
    const wantEye = this.crouching ? EYE_CROUCH : EYE_STAND;
    this.eyeHeight += (wantEye - this.eyeHeight) * Math.min(1, dt * 10);

    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message = null;
    }
    if (this.clockRunning && !this.won && !this.caught) this.elapsed += dt;

    if (this.hiddenIn || this.caught || this.won) return; // can't walk while hidden, caught, or after winning

    let mf = input.forward;
    let ms = input.strafe;
    const mag = Math.hypot(mf, ms);
    if (mag > 1) {
      mf /= mag;
      ms /= mag;
    }
    if (mf === 0 && ms === 0) return;
    const f = this.facing();
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);
    const dist = this.speed * dt;
    const dx = (f.x * mf + rx * ms) * dist;
    const dz = (f.z * mf + rz * ms) * dist;
    const lv = this.floor;
    this.pos = moveWithCollision(this.pos, dx, dz, this.colliders[lv], this.doorObbs(lv));
    this.elevation = stairElevationAt(this.pos, this.house.stairs, this.elevation);
  }


  /** Interior rooms (not yards or porches) on a story level. */
  private interiorRooms(level: FloorLevel): Room[] {
    return this.house.rooms.filter((r) => (r.level ?? 0) === level && r.floor !== "grass" && r.floor !== "porch");
  }

  /** True if p is inside one of the given house's interior rooms on this level. */
  private insideHouse(p: Vec2, level: FloorLevel, houseId: string | null): boolean {
    const rooms = this.interiorRooms(level);
    const m = 0.12; // allow standing in a doorway / against the inside of a wall
    return rooms.some(
      (r) =>
        (houseId === null || !this.house.lots || r.id.startsWith(houseId + ":")) &&
        p.x >= r.minX - m &&
        p.x <= r.maxX + m &&
        p.z >= r.minZ - m &&
        p.z <= r.maxZ + m,
    );
  }

  /**
   * Can the player reach an interaction point?
   * - same floor (callers already filter by level)
   - no solid wall / fence / closed door panel between the player and the point
   - for indoor things (closets, cabinets, keys, eggs): the player must be
   *   standing inside the same house, not outside an exterior wall.
   */
  private canReach(point: Vec2, level: FloorLevel, indoor: boolean, ignoreDoor?: Door): boolean {
    if (indoor) {
      const owner = this.house.lots ? this.ownerHouse(point, level) : null;
      if (this.house.lots && owner === null) {
        // Point isn't in any interior room: fall back to "player is indoors somewhere".
        if (!this.insideHouse(this.pos, level, null)) return false;
      } else if (!this.insideHouse(this.pos, level, owner)) return false;
    }
    // Trim the segment ends so touching the target's own wall/door doesn't count.
    const dx = point.x - this.pos.x;
    const dz = point.z - this.pos.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return true;
    const trim = Math.min(0.12, len * 0.25) / len;
    const a = { x: this.pos.x + dx * trim, z: this.pos.z + dz * trim };
    const b = { x: point.x - dx * trim, z: point.z - dz * trim };
    for (const w of this.house.walls) {
      if ((w.level ?? 0) !== level || w.kind === "low") continue;
      if (segmentHitsRect(a, b, w)) return false;
    }
    for (const d of this.doors) {
      if ((d.door.level ?? 0) !== level || d.door === ignoreDoor) continue;
      if (d.open > 0.6) continue; // open doors don't block
      if (segmentHitsObb(a, b, doorObb(d.door, d.open))) return false;
    }
    return true;
  }

  /** Which house's interior contains this point (neighborhood), if any. */
  private ownerHouse(point: Vec2, level: FloorLevel): string | null {
    for (const r of this.interiorRooms(level)) {
      if (point.x >= r.minX - 0.3 && point.x <= r.maxX + 0.3 && point.z >= r.minZ - 0.3 && point.z <= r.maxZ + 0.3) return r.id.split(":")[0];
    }
    // Closets are inside rooms; fall back to the nearest interior room.
    let best: string | null = null;
    let bestD = 1.5;
    for (const r of this.interiorRooms(level)) {
      const cx = Math.max(r.minX, Math.min(point.x, r.maxX));
      const cz = Math.max(r.minZ, Math.min(point.z, r.maxZ));
      const d = Math.hypot(point.x - cx, point.z - cz);
      if (d < bestD) {
        bestD = d;
        best = r.id.split(":")[0];
      }
    }
    return best;
  }

  /** What the player is aiming at within reach, if anything. */
  findTarget(): InteractTarget | null {
    if (this.hiddenIn) {
      // A key hidden in this closet can be picked up while hiding here.
      const key = this.runKey;
      if (key && this.keySpot?.kind === "closet" && !this.inventory.has(key.id) && this.hiddenIn.id === this.keySpot.closetId)
        return { type: "item", item: key };
      return { type: "closet", closet: this.hiddenIn, action: "exit" };
    }
    const f = this.facing();
    let best: InteractTarget | null = null;
    let bestScore = Infinity;

    const lv = this.floor;
    const consider = (point: Vec2, target: InteractTarget, range: number, indoor = true, ignoreDoor?: Door) => {
      const vx = point.x - this.pos.x;
      const vz = point.z - this.pos.z;
      const dist = Math.hypot(vx, vz);
      if (dist > range || dist < 1e-6) return;
      const dot = (vx / dist) * f.x + (vz / dist) * f.z;
      if (dot < 0.55) return; // must be looking roughly at it
      // Can't reach through walls, closed doors, or from outside the house.
      if (!this.canReach(point, lv, indoor, ignoreDoor)) return;
      const score = dist + (1 - dot) * 2;
      if (score < bestScore) {
        bestScore = score;
        best = target;
      }
    };

    for (const d of this.doors) {
      if ((d.door.level ?? 0) !== lv) continue;
      const closed = doorObb(d.door, 0);
      const now = doorObb(d.door, d.open);
      consider({ x: closed.cx, z: closed.cz }, { type: "door", door: d }, INTERACT_RANGE, false, d.door);
      consider({ x: now.cx, z: now.cz }, { type: "door", door: d }, INTERACT_RANGE, false, d.door);
    }
    for (const c of this.house.closets) {
      if ((c.level ?? 0) !== lv) continue;
      const cx = (c.minX + c.maxX) / 2;
      const cz = (c.minZ + c.maxZ) / 2;
      consider({ x: cx, z: cz }, { type: "closet", closet: c, action: "hide" }, INTERACT_RANGE + 0.4);
    }
    for (const item of this.activeItems) {
      if ((item.level ?? 0) !== lv) continue;
      if (!this.inventory.has(item.id) && this.keyReachable(item)) consider(item, { type: "item", item }, INTERACT_RANGE);
    }
    for (const c of this.cabinets) {
      if ((c.cabinet.level ?? 0) !== lv) continue;
      const cab = c.cabinet;
      consider({ x: (cab.minX + cab.maxX) / 2, z: (cab.minZ + cab.maxZ) / 2 }, { type: "cabinet", cabinet: c }, INTERACT_RANGE);
    }
    for (const egg of this.house.easterEggs ?? []) {
      if ((egg.level ?? 0) !== lv) continue;
      if (!this.eggsFound.has(egg.id)) consider(egg, { type: "egg", egg }, INTERACT_RANGE);
    }
    return best;
  }

  /** Prompt text for the current target. */
  promptFor(t: InteractTarget | null): string | null {
    if (!t) return null;
    if (t.type === "closet") return t.action === "exit" ? "Leave Closet" : "Hide in " + t.closet.name;
    if (t.type === "item") return t.item.kind === "key" ? (this.isNeighborhood ? "Pick up Basement Key" : "Pick up " + (t.item.label ?? "Basement Key")) : "Pick up";
    if (t.type === "egg") return "Look at " + t.egg.name;
    if (t.type === "cabinet") return (t.cabinet.target === 1 ? "Close " : "Open ") + t.cabinet.cabinet.name;
    if (t.door.door.locked) {
      const key = this.keyFor(t.door.door.id);
      if (key && this.inventory.has(key.id)) return "Unlock " + t.door.door.name;
      return t.door.door.lockedPrompt ?? t.door.door.name + " — Locked";
    }
    return (t.door.target === 1 ? "Close " : "Open ") + t.door.door.name;
  }

  /** Use whatever the player is aiming at. Returns the prompt/result text. */
  interact(): string | null {
    const t = this.findTarget();
    if (!t) return null;
    if (this.won) return null;
    if (t.type === "closet") {
      this.sfx.push("closet");
      if (t.action === "exit") this.exitCloset();
      else this.hideIn(t.closet);
      return null;
    }
    if (t.type === "item") {
      this.inventory.add(t.item.id);
      if (t.item.kind === "key") this.sfx.push("key");
      return this.showMessage(t.item.kind === "key" ? (this.isNeighborhood ? "Key Found!" : "Got the " + (t.item.label ?? "Basement Key") + "!") : "Picked up");
    }
    if (t.type === "cabinet") {
      t.cabinet.target = t.cabinet.target === 1 ? 0 : 1;
      this.sfx.push(t.cabinet.target === 1 ? "cabinet-open" : "cabinet-close");
      return null;
    }
    if (t.type === "egg") {
      if (!this.eggsFound.has(t.egg.id)) this.sfx.push("egg");
      this.eggsFound.add(t.egg.id);
      this.lastEggFound = t.egg;
      return null;
    }
    const d = t.door;
    if (d.door.locked) {
      const key = this.keyFor(d.door.id);
      if (key && this.inventory.has(key.id)) {
        d.door.locked = false;
        d.target = 1;
        const hid = this.basementHouse(d.door.id);
        // The single key unlocks any basement, and that wins the run.
        if (hid) this.won = true;
        this.sfx.push("unlock");
        return null;
      }
      return this.showMessage(d.door.lockedPrompt ?? d.door.name + " — Locked");
    }
    d.target = d.target === 1 ? 0 : 1;
    this.sfx.push(d.target === 1 ? "door-open" : "door-close");
    return null;
  }

  hideIn(c: Closet): void {
    this.hiddenIn = c;
    this.pos = { x: c.inside.x, z: c.inside.z };
    this.elevation = (c.level ?? 0) * FLOOR_HEIGHT;
    this.yaw = c.hiddenYaw;
  }

  exitCloset(): void {
    if (!this.hiddenIn) return;
    this.pos = { x: this.hiddenIn.exit.x, z: this.hiddenIn.exit.z };
    this.hiddenIn = null;
  }
}

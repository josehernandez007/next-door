import { FLOOR_HEIGHT, type Door, type FloorLevel, type HouseConfig, type Rect, type Staircase, type Vec2 } from "./houses/types";

export const PLAYER_RADIUS = 0.3;
const EPS = 1e-9;

export interface Obb {
  cx: number;
  cz: number;
  /** Unit vector along the panel. */
  dx: number;
  dz: number;
  halfLen: number;
  halfThick: number;
}

export const AXIS_DIR: Record<Door["axis"], Vec2> = {
  "+x": { x: 1, z: 0 },
  "-x": { x: -1, z: 0 },
  "+z": { x: 0, z: 1 },
  "-z": { x: 0, z: -1 },
};

/** Door panel as an oriented box for a given open amount (0 closed .. 1 open). */
export function doorObb(door: Door, open: number): Obb {
  const base = AXIS_DIR[door.axis];
  const a = door.swing * open * (Math.PI / 2);
  const dx = base.x * Math.cos(a) - base.z * Math.sin(a);
  const dz = base.x * Math.sin(a) + base.z * Math.cos(a);
  const halfLen = door.width / 2;
  return {
    cx: door.hinge.x + dx * halfLen,
    cz: door.hinge.z + dz * halfLen,
    dx,
    dz,
    halfLen,
    halfThick: (door.thickness ?? 0.08) / 2,
  };
}

/** Push a circle out of an axis-aligned rectangle. Returns true if it overlapped. */
export function pushOutOfRect(p: Vec2, r: number, b: Rect): boolean {
  const cx = Math.max(b.minX, Math.min(p.x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
  const ddx = p.x - cx;
  const ddz = p.z - cz;
  const d2 = ddx * ddx + ddz * ddz;
  if (d2 >= r * r - EPS) return false;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const push = r - d;
    p.x += (ddx / d) * push;
    p.z += (ddz / d) * push;
    return true;
  }
  // Center is inside the rectangle: push out through the nearest side.
  const left = p.x - b.minX;
  const right = b.maxX - p.x;
  const top = p.z - b.minZ;
  const bottom = b.maxZ - p.z;
  const m = Math.min(left, right, top, bottom);
  if (m === left) p.x = b.minX - r;
  else if (m === right) p.x = b.maxX + r;
  else if (m === top) p.z = b.minZ - r;
  else p.z = b.maxZ + r;
  return true;
}

/** Push a circle out of an oriented box. */
export function pushOutOfObb(p: Vec2, r: number, o: Obb): boolean {
  const rx = p.x - o.cx;
  const rz = p.z - o.cz;
  // Local axes: u along the panel, v across it.
  let u = rx * o.dx + rz * o.dz;
  let v = -rx * o.dz + rz * o.dx;
  const cu = Math.max(-o.halfLen, Math.min(u, o.halfLen));
  const cv = Math.max(-o.halfThick, Math.min(v, o.halfThick));
  const du = u - cu;
  const dv = v - cv;
  const d2 = du * du + dv * dv;
  if (d2 >= r * r - EPS) return false;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const push = r - d;
    u += (du / d) * push;
    v += (dv / d) * push;
  } else {
    const pu = o.halfLen - Math.abs(u);
    const pv = o.halfThick - Math.abs(v);
    if (pv <= pu) v = (v >= 0 ? 1 : -1) * (o.halfThick + r);
    else u = (u >= 0 ? 1 : -1) * (o.halfLen + r);
  }
  p.x = o.cx + u * o.dx - v * o.dz;
  p.z = o.cz + u * o.dz + v * o.dx;
  return true;
}

export interface Collider {
  rects: Rect[];
  bounds: Rect;
}

/** Static solids for a house on a specific story level (default 0 = ground floor). */
export function buildCollider(house: HouseConfig, level: FloorLevel = 0): Collider {
  const onLevel = (x: { level?: FloorLevel }) => (x.level ?? 0) === level;
  const rects: Rect[] = [
    ...house.walls.filter(onLevel),
    ...house.furniture.filter((f) => f.solid !== false && onLevel(f)),
    ...house.closets.filter(onLevel),
    ...(house.cabinets ?? []).filter(onLevel),
  ];
  return { rects, bounds: house.bounds };
}

/** Which story level an elevation (m) belongs to. */
export function floorAtElevation(elevation: number): FloorLevel {
  return elevation >= FLOOR_HEIGHT * 0.5 ? 1 : 0;
}

/**
 * Compute smooth elevation (m) when standing on or off a staircase.
 * - Inside a staircase footprint: linear ramp 0 .. FLOOR_HEIGHT along `ascend`.
 * - Outside all staircases: snaps cleanly to 0 (ground) or FLOOR_HEIGHT (2nd floor)
 *   based on currentElevation so the player stays on whichever floor they exited onto.
 */
export function stairElevationAt(pos: Vec2, stairs: Staircase[] | undefined, currentElevation: number): number {
  if (stairs && stairs.length) {
    for (const s of stairs) {
      if (pos.x >= s.minX && pos.x <= s.maxX && pos.z >= s.minZ && pos.z <= s.maxZ) {
        let t: number;
        if (s.ascend === "+x") t = (pos.x - s.minX) / (s.maxX - s.minX);
        else if (s.ascend === "-x") t = (s.maxX - pos.x) / (s.maxX - s.minX);
        else if (s.ascend === "+z") t = (pos.z - s.minZ) / (s.maxZ - s.minZ);
        else t = (s.maxZ - pos.z) / (s.maxZ - s.minZ);
        return Math.max(0, Math.min(1, t)) * FLOOR_HEIGHT;
      }
    }
  }
  return currentElevation >= FLOOR_HEIGHT * 0.5 ? FLOOR_HEIGHT : 0;
}

/**
 * Move the player by (dx, dz) in small steps, resolving collisions with
 * static solids, door panels, and the outer bounds.
 */
export function moveWithCollision(
  pos: Vec2,
  dx: number,
  dz: number,
  collider: Collider,
  doors: Obb[],
  radius = PLAYER_RADIUS,
): Vec2 {
  const p = { x: pos.x, z: pos.z };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
  for (let s = 0; s < steps; s++) {
    p.x += dx / steps;
    p.z += dz / steps;
    for (let iter = 0; iter < 3; iter++) {
      for (const b of collider.rects) pushOutOfRect(p, radius, b);
      for (const d of doors) pushOutOfObb(p, radius, d);
      const b = collider.bounds;
      p.x = Math.max(b.minX + radius, Math.min(b.maxX - radius, p.x));
      p.z = Math.max(b.minZ + radius, Math.min(b.maxZ - radius, p.z));
    }
  }
  return p;
}

/** True if a circle at p overlaps any solid (used by tests and validation). */
export function overlapsAny(p: Vec2, collider: Collider, doors: Obb[], radius = PLAYER_RADIUS): boolean {
  const q = { x: p.x, z: p.z };
  for (const b of collider.rects) if (pushOutOfRect(q, radius, b)) return true;
  for (const d of doors) if (pushOutOfObb(q, radius, d)) return true;
  return false;
}

/** True if the segment a->b intersects (or touches) an axis-aligned rectangle. */
export function segmentHitsRect(a: Vec2, b: Vec2, r: Rect): boolean {
  // Liang–Barsky clipping.
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const checks: [number, number][] = [
    [-dx, a.x - r.minX],
    [dx, r.maxX - a.x],
    [-dz, a.z - r.minZ],
    [dz, r.maxZ - a.z],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return true;
}

/** True if the segment a->b intersects an oriented box. */
export function segmentHitsObb(a: Vec2, b: Vec2, o: Obb): boolean {
  const toLocal = (p: Vec2) => {
    const rx = p.x - o.cx;
    const rz = p.z - o.cz;
    return { x: rx * o.dx + rz * o.dz, z: -rx * o.dz + rz * o.dx };
  };
  return segmentHitsRect(toLocal(a), toLocal(b), {
    minX: -o.halfLen,
    maxX: o.halfLen,
    minZ: -o.halfThick,
    maxZ: o.halfThick,
  });
}

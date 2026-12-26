import type { HouseConfig, Rect, Vec2 } from "./houses/types";

/**
 * Haunted doll room: the Master Bedroom of 9 Willow Bend (house4).
 *
 * The approved creepy porcelain toy doll sits on the floor in the bedroom's
 * back-east corner, turned 45 degrees to face out into the room toward the
 * Bedroom Door. The room starts with its ceiling light on; the first time the
 * player steps into the room during a run, the light flickers and snaps off,
 * and stays off until a New Game / Restart.
 */

export const HAUNTED_HOUSE_ID = "house4";
export const HAUNTED_ROOM_ID = "house4:bedroom";
/** Resized approved image (512px wide). */
export const DOLL_JPG = "./art/creepy-doll.jpg";
/** Same approved image with the dark room background removed, so the seated doll reads as a real toy in the corner. */
export const DOLL_CUTOUT = "./art/creepy-doll.png";

/** Seated doll panel size (m). */
export const DOLL_WIDTH = 0.65;
export const DOLL_HEIGHT = 0.85;
/** Distance from each corner wall to the doll panel center (m). */
export const DOLL_CORNER_INSET = 0.56;
/** Seconds the ceiling light flickers before it snaps off. */
export const BLACKOUT_FLICKER_SECONDS = 0.6;

export interface DollPlacement {
  /** Panel center on the floor. */
  x: number;
  z: number;
  /** Rotation around Y so the doll's face points out of the corner into the room. */
  rotY: number;
  width: number;
  height: number;
  /** The corner the doll sits in. */
  corner: Vec2;
  room: Rect & { id: string };
}

export function hauntedRoom(world: HouseConfig): (Rect & { id: string }) | null {
  return world.rooms.find((r) => r.id === HAUNTED_ROOM_ID) ?? null;
}

/**
 * Place the doll in the bedroom corner farthest from the Bedroom Door (the
 * parlor doorway), so she faces out toward that doorway.
 */
export function dollPlacement(world: HouseConfig): DollPlacement | null {
  const room = hauntedRoom(world);
  if (!room) return null;
  const door = world.doors.find((d) => d.id === "house4:parlor-bed");
  const ref: Vec2 = door ? { x: door.hinge.x, z: door.hinge.z } : { x: (room.minX + room.maxX) / 2, z: room.minZ };
  let corner: Vec2 = { x: room.minX, z: room.minZ };
  let best = -1;
  for (const cx of [room.minX, room.maxX]) {
    for (const cz of [room.minZ, room.maxZ]) {
      const d = Math.hypot(cx - ref.x, cz - ref.z);
      if (d > best) {
        best = d;
        corner = { x: cx, z: cz };
      }
    }
  }
  const sx = corner.x === room.minX ? 1 : -1; // direction from the corner into the room along x
  const sz = corner.z === room.minZ ? 1 : -1;
  const x = corner.x + sx * DOLL_CORNER_INSET;
  const z = corner.z + sz * DOLL_CORNER_INSET;
  // A plane's front normal at rotation rotY is (sin rotY, cos rotY).
  const rotY = Math.atan2(sx, sz);
  return { x, z, rotY, width: DOLL_WIDTH, height: DOLL_HEIGHT, corner, room };
}

/** The ceiling lamp that belongs to the haunted bedroom (nearest lamp inside the room). */
export function hauntedRoomLamp<T extends Vec2 & { level?: number }>(world: HouseConfig): T | null {
  const room = hauntedRoom(world);
  if (!room) return null;
  const inside = (world.lamps as unknown as T[]).filter(
    (l) => (l.level ?? 0) === 0 && l.x >= room.minX && l.x <= room.maxX && l.z >= room.minZ && l.z <= room.maxZ,
  );
  const cx = (room.minX + room.maxX) / 2;
  const cz = (room.minZ + room.maxZ) / 2;
  inside.sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));
  return inside[0] ?? null;
}

export function inHauntedRoom(world: HouseConfig, p: Vec2, level: number): boolean {
  const room = hauntedRoom(world);
  if (!room || level !== 0) return false;
  return p.x >= room.minX && p.x <= room.maxX && p.z >= room.minZ && p.z <= room.maxZ;
}

export type DollRoomPhase = "lit" | "flicker" | "dark";

/**
 * Pure state for the haunted bedroom light.
 * lit -> (player enters) flicker -> dark. Stays dark for the rest of the run.
 */
export class HauntedDollRoom {
  phase: DollRoomPhase = "lit";
  private flickerT = 0;
  /** Set once the blackout has been triggered this run. */
  triggered = false;

  /** True while the ceiling light is on (including while it flickers). */
  get lightsOn(): boolean {
    return this.phase !== "dark";
  }

  /** New Game / Restart: the bedroom light is on again and the scare is armed. */
  reset(): void {
    this.phase = "lit";
    this.flickerT = 0;
    this.triggered = false;
  }

  /**
   * Advance the state. Returns "blackout" on the frame the player first enters
   * the room (play the sting), otherwise null.
   */
  update(dt: number, inside: boolean, active = true): "blackout" | null {
    if (!active) return null;
    let ev: "blackout" | null = null;
    if (this.phase === "lit" && inside && !this.triggered) {
      this.triggered = true;
      this.phase = "flicker";
      this.flickerT = 0;
      ev = "blackout";
    }
    if (this.phase === "flicker") {
      this.flickerT += dt;
      if (this.flickerT >= BLACKOUT_FLICKER_SECONDS) this.phase = "dark";
    }
    return ev;
  }

  /** Brightness multiplier for the bedroom ceiling light and fixture (0..1). */
  level(time = 0): number {
    if (this.phase === "lit") return 1;
    if (this.phase === "dark") return 0;
    // Quick irregular flicker: on, off, on, off...
    const t = this.flickerT;
    const pattern = [1, 0.1, 0.8, 0.05, 0.6, 0.0, 0.35];
    const i = Math.min(pattern.length - 1, Math.floor((t / BLACKOUT_FLICKER_SECONDS) * pattern.length));
    void time;
    return pattern[i];
  }
}

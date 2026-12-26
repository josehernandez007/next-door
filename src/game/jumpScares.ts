import type { FloorLevel, HouseConfig, Rect, Vec2 } from "./houses/types";

export type ScareKind = "shadow" | "flicker" | "slam";
export const SCARE_KINDS: ScareKind[] = ["shadow", "flicker", "slam"];
export const SCARE_MIN_GAP = 20;
export const SCARE_MAX_GAP = 35;
/** How long the shadow figure stays visible (s). */
export const SHADOW_SECONDS = 0.45;

export interface ScareInput {
  pos: Vec2;
  level: FloorLevel;
  /** Gameplay running (not paused, not on a menu, not caught / won). */
  active: boolean;
  hidden: boolean;
}

export interface ScareEvent {
  kind: ScareKind;
  roomId: string;
}

/** Interior room (not yard / porch) containing p on this level, if any. */
export function interiorRoomAt(house: HouseConfig, p: Vec2, level: FloorLevel): (Rect & { id: string }) | null {
  for (const r of house.rooms) {
    if ((r.level ?? 0) !== level || r.floor === "grass" || r.floor === "porch") continue;
    if (p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ) return r;
  }
  return null;
}

/**
 * Minor jump-scare scheduler: when the player walks into a new room inside a
 * house, maybe trigger a brief scare, never more often than every 20-35 s.
 * Pure logic so it can be unit tested.
 */
export class JumpScareDirector {
  private rng: () => number;
  private lastRoom: string | null = null;
  /** Seconds until another scare is allowed. */
  cooldown: number;
  readonly history: ScareKind[] = [];

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    // Give the player a little time before the first scare.
    this.cooldown = 8 + rng() * 6;
  }

  private gap(): number {
    return SCARE_MIN_GAP + this.rng() * (SCARE_MAX_GAP - SCARE_MIN_GAP);
  }

  private pickKind(): ScareKind {
    const last = this.history[this.history.length - 1];
    const pool = SCARE_KINDS.filter((k) => k !== last);
    return pool[Math.min(pool.length - 1, Math.floor(this.rng() * pool.length))];
  }

  update(dt: number, house: HouseConfig, input: ScareInput): ScareEvent | null {
    if (!input.active) return null; // paused / menus: frozen, no scares
    this.cooldown = Math.max(0, this.cooldown - dt);
    const room = interiorRoomAt(house, input.pos, input.level);
    const roomId = room?.id ?? null;
    if (roomId === this.lastRoom) return null;
    const entered = roomId !== null;
    this.lastRoom = roomId;
    if (!entered || input.hidden) return null;
    if (this.cooldown > 0) return null;
    // Not every room entry scares: about 60% chance once the cooldown is over.
    if (this.rng() > 0.6) return null;
    const kind = this.pickKind();
    this.history.push(kind);
    this.cooldown = this.gap();
    return { kind, roomId: roomId! };
  }
}

import {
  buildCollider,
  doorObb,
  moveWithCollision,
  type Collider,
  type Obb,
} from "./collision";
import type { Closet, Door, EasterEgg, HouseConfig, ItemSpawn, Vec2 } from "./houses/types";

export const EYE_STAND = 1.65;
export const EYE_CROUCH = 1.0;
export const WALK_SPEED = 3.2;
export const CROUCH_SPEED = 1.6;
export const INTERACT_RANGE = 2.3;
const DOOR_SWING_SECONDS = 0.45;

/** Pick which house hides the single Basement Key. Pass an index for deterministic tests. */
export function pickKeyHouseIndex(count: number, index?: number, random: () => number = Math.random): number {
  if (count <= 0) return 0;
  if (index !== undefined && Number.isFinite(index)) return ((Math.floor(index) % count) + count) % count;
  return Math.min(count - 1, Math.floor(random() * count));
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
  | { type: "egg"; egg: EasterEgg };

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
  readonly doors: DoorState[];
  pos: Vec2;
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
  /** Neighborhood: house ids whose basement door has been unlocked (kept across catches). */
  readonly cleared = new Set<string>();
  /** Neighborhood: set when a house is newly cleared; read (and cleared) by the HUD. */
  lastCleared: string | null = null;
  /** Set when an Easter egg is found; read (and cleared) by the HUD. */
  lastEggFound: EasterEgg | null = null;
  /** False while paused or on a menu, so the run timer stops. */
  clockRunning = true;

  constructor(house: HouseConfig, keyHouseIndex?: number) {
    this.house = house;
    this.collider = buildCollider(house);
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

  /** Neighborhood: hide the single Basement Key in one house (random unless an index is given). */
  placeKey(index?: number): void {
    const keys = (this.house.items ?? []).filter((i) => i.kind === "key");
    const key = keys[pickKeyHouseIndex(keys.length, index)] ?? null;
    this.runKey = key;
    this.keyHouseId = key ? key.id.split(":")[0] : null;
  }

  /** Items that exist this run (neighborhood: only the one chosen key). */
  get activeItems(): ItemSpawn[] {
    const items = this.house.items ?? [];
    if (!this.isNeighborhood) return items;
    return items.filter((i) => i.kind !== "key" || i.id === this.runKey?.id);
  }

  get hasKey(): boolean {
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

  /** Back to the start: position, doors, crouch, and hiding (used by Try Again). */
  reset(): void {
    for (const d of this.doors) {
      d.open = d.door.startsOpen ? 1 : 0;
      d.target = d.door.startsOpen ? 1 : 0;
    }
    this.pos = { x: this.house.spawn.x, z: this.house.spawn.z };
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
    // New run: hide the key in a new random house. Every basement starts locked.
    if (this.isNeighborhood) this.placeKey();
  }

  toggleCrouch(): void {
    this.crouching = !this.crouching;
  }

  doorObbs(): Obb[] {
    return this.doors.map((d) => doorObb(d.door, d.open));
  }

  /** Direction the camera looks, flattened. */
  facing(): Vec2 {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  update(dt: number, input: PlayerInput): void {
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
    this.pos = moveWithCollision(this.pos, dx, dz, this.collider, this.doorObbs());
  }

  /** What the player is aiming at within reach, if anything. */
  findTarget(): InteractTarget | null {
    if (this.hiddenIn) return { type: "closet", closet: this.hiddenIn, action: "exit" };
    const f = this.facing();
    let best: InteractTarget | null = null;
    let bestScore = Infinity;

    const consider = (point: Vec2, target: InteractTarget, range: number) => {
      const vx = point.x - this.pos.x;
      const vz = point.z - this.pos.z;
      const dist = Math.hypot(vx, vz);
      if (dist > range || dist < 1e-6) return;
      const dot = (vx / dist) * f.x + (vz / dist) * f.z;
      if (dot < 0.55) return; // must be looking roughly at it
      const score = dist + (1 - dot) * 2;
      if (score < bestScore) {
        bestScore = score;
        best = target;
      }
    };

    for (const d of this.doors) {
      const closed = doorObb(d.door, 0);
      const now = doorObb(d.door, d.open);
      consider({ x: closed.cx, z: closed.cz }, { type: "door", door: d }, INTERACT_RANGE);
      consider({ x: now.cx, z: now.cz }, { type: "door", door: d }, INTERACT_RANGE);
    }
    for (const c of this.house.closets) {
      const cx = (c.minX + c.maxX) / 2;
      const cz = (c.minZ + c.maxZ) / 2;
      consider({ x: cx, z: cz }, { type: "closet", closet: c, action: "hide" }, INTERACT_RANGE + 0.4);
    }
    for (const item of this.activeItems) {
      if (!this.inventory.has(item.id)) consider(item, { type: "item", item }, INTERACT_RANGE);
    }
    for (const egg of this.house.easterEggs ?? []) {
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
      if (t.action === "exit") this.exitCloset();
      else this.hideIn(t.closet);
      return null;
    }
    if (t.type === "item") {
      this.inventory.add(t.item.id);
      return this.showMessage(t.item.kind === "key" ? (this.isNeighborhood ? "Key Found!" : "Got the " + (t.item.label ?? "Basement Key") + "!") : "Picked up");
    }
    if (t.type === "egg") {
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
        return null;
      }
      return this.showMessage(d.door.lockedPrompt ?? d.door.name + " — Locked");
    }
    d.target = d.target === 1 ? 0 : 1;
    return null;
  }

  hideIn(c: Closet): void {
    this.hiddenIn = c;
    this.pos = { x: c.inside.x, z: c.inside.z };
    this.yaw = c.hiddenYaw;
  }

  exitCloset(): void {
    if (!this.hiddenIn) return;
    this.pos = { x: this.hiddenIn.exit.x, z: this.hiddenIn.exit.z };
    this.hiddenIn = null;
  }
}

/**
 * House data format for Next Door.
 *
 * Every house is a plain data file (see house1.ts). To add a new house later,
 * copy house1.ts, change the numbers, and register it in index.ts.
 * Coordinates are in meters on the ground: x goes left/right, z goes
 * front/back. y (height) is only used for drawing.
 */

import type { NeighborConfig } from "../neighbors/types";

export interface Vec2 {
  x: number;
  z: number;
}

/** Axis-aligned rectangle on the ground. */
export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Room extends Rect {
  id: string;
  name: string;
  floor: "wood" | "tile" | "carpet" | "grass" | "porch";
}

export type WallKind = "wall" | "fence" | "low";

/** A solid box: exterior/interior wall, fence, or low barrier. */
export interface WallSegment extends Rect {
  id: string;
  kind: WallKind;
  height?: number;
  color?: number;
}

export interface Door {
  id: string;
  name: string;
  /** Hinge position. The door panel starts here and extends along `axis`. */
  hinge: Vec2;
  /** Direction the closed panel runs from the hinge. */
  axis: "+x" | "-x" | "+z" | "-z";
  width: number;
  thickness?: number;
  /** Which way the door swings: +1 or -1 (rotation sign). */
  swing: 1 | -1;
  locked: boolean;
  /** Prompt shown when the player tries a locked door. */
  lockedPrompt?: string;
  startsOpen?: boolean;
  color?: number;
}

/** A closet the player can hide inside. */
export interface Closet extends Rect {
  id: string;
  name: string;
  /** Where the player stands while hidden. */
  inside: Vec2;
  /** Where the player stands after leaving. */
  exit: Vec2;
  /** Direction the player faces while hidden (yaw, radians). */
  hiddenYaw: number;
}

export type FurnitureKind =
  | "sofa"
  | "table"
  | "chair"
  | "bed"
  | "counter"
  | "fridge"
  | "dresser"
  | "tv"
  | "shelf"
  | "box"
  | "tree"
  | "bush";

/** Furniture or yard object. Blocks the player unless `solid` is false. */
export interface Furniture extends Rect {
  id: string;
  kind: FurnitureKind;
  height?: number;
  color?: number;
  solid?: boolean;
}

export interface Lamp {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

// ---------- Optional fields for later splits ----------

/** Split 2: a neighbor's patrol route. */
export interface NeighborPatrol {
  neighborId: string;
  /** Personality key, e.g. "grumpy", "sleepy". Used from Split 4. */
  personality?: string;
  waypoints: Vec2[];
  walkSpeed?: number;
  viewDistance?: number;
}

/** Split 3: keys and other pickups. */
export interface ItemSpawn extends Vec2 {
  id: string;
  kind: "key" | "note" | "tool";
  /** Door this item unlocks. */
  unlocks?: string;
}

/** Split 4: hidden secrets. */
export interface EasterEgg extends Vec2 {
  id: string;
  name: string;
  hint?: string;
}

export interface HouseConfig {
  id: string;
  name: string;
  address: string;
  rooms: Room[];
  walls: WallSegment[];
  doors: Door[];
  closets: Closet[];
  furniture: Furniture[];
  lamps: Lamp[];
  spawn: Vec2 & { yaw: number };
  /** Area the player can walk in (usually inside the fence). */
  bounds: Rect;
  neighborPatrol?: NeighborPatrol[];
  /** Split 2: neighbors living in this house (see neighbors/types.ts). */
  neighbors?: NeighborConfig[];
  items?: ItemSpawn[];
  easterEggs?: EasterEgg[];
}

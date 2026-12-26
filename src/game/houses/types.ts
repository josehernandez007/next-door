/**
 * House data format for Next Door.
 *
 * Every house is a plain data file (see house1.ts). To add a new house later,
 * copy house1.ts, change the numbers, and register it in index.ts.
 * Coordinates are in meters on the ground: x goes left/right, z goes
 * front/back. Multi-story houses place upstairs elements on floor: 1
 * (y = FLOOR_HEIGHT).
 */

import type { NeighborConfig } from "../neighbors/types";

/** Vertical height (m) between ground floor (floor 0) and 2nd floor (floor 1). */
export const FLOOR_HEIGHT = 3.0;

export type FloorLevel = 0 | 1;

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
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

export type WallKind = "wall" | "fence" | "low";

/** A solid box: exterior/interior wall, fence, or low barrier/railing. */
export interface WallSegment extends Rect {
  id: string;
  kind: WallKind;
  height?: number;
  color?: number;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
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
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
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
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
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
  | "bush"
  | "rug"
  | "armchair"
  | "nightstand"
  | "clock"
  | "floorlamp"
  | "island";

/** Furniture or yard object. Blocks the player unless `solid` is false. */
export interface Furniture extends Rect {
  id: string;
  kind: FurnitureKind;
  height?: number;
  color?: number;
  solid?: boolean;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

export interface Lamp {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

/** Walkable staircase connecting ground floor (y = 0) to 2nd floor (y = FLOOR_HEIGHT). */
export interface Staircase extends Rect {
  id: string;
  /** Direction the player walks to ascend from floor 0 to floor 1. */
  ascend: "+x" | "-x" | "+z" | "-z";
  /** Number of visual steps (default 12). */
  steps?: number;
  color?: number;
}

/** Split 2: a neighbor's patrol route. */
export interface NeighborPatrol {
  neighborId: string;
  personality?: string;
  waypoints: Vec2[];
  walkSpeed?: number;
  viewDistance?: number;
}

/** Split 3: keys and other pickups. */
export interface ItemSpawn extends Vec2 {
  id: string;
  kind: "key" | "note" | "tool";
  /** Height of the surface it floats above (m), relative to its floor level. Default 0.8. */
  y?: number;
  /** Door this item unlocks. */
  unlocks?: string;
  /** Display name, e.g. "14 Maple Lane Key". */
  label?: string;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

export type EasterEggKind = "duck" | "vhs" | "photo";

/** Split 4: hidden secrets. */
export interface EasterEgg extends Vec2 {
  id: string;
  name: string;
  /** Which secret prop to draw. */
  kind?: EasterEggKind;
  /** Height of the surface it sits on (m). Default 0.8. */
  y?: number;
  hint?: string;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

export type Difficulty = "Easy" | "Medium" | "Hard";

export type RoofStyle = "gable" | "hip" | "mansard" | "saltbox" | "flat-modern" | "gambrel";

/** A framed picture hanging on a wall. Add more frames by adding entries. */
export interface WallFrameConfig {
  id: string;
  /** Center of the frame, in meters. Put x/z just off the wall surface. */
  x: number;
  y: number;
  z: number;
  /** Rotation around Y (radians). 0 = picture faces +z; Math.PI = faces -z; ±Math.PI / 2 = faces ±x. */
  rotY: number;
  /** Artwork size (not counting the wooden border). */
  width: number;
  height: number;
  /** Relative image path, e.g. "./art/portrait-frame.jpg". */
  imageUrl: string;
  frameColor?: number;
}

export type HideSpotKind = "closet" | "under-bed" | "cabinet";

/**
 * A place the Basement Key can be hidden.
 * - closet: inside a hiding closet (hide in the closet to reach it)
 * - under-bed: under a bed with clearance (crouch to reach it)
 * - cabinet: inside an openable cabinet (open it first)
 */
export interface HideSpot extends Vec2 {
  id: string;
  kind: HideSpotKind;
  /** Height of the key above its floor level (m). */
  y?: number;
  /** Closet id (closet spots). */
  closetId?: string;
  /** Cabinet id (cabinet spots). */
  cabinetId?: string;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

/** An openable cabinet / cupboard. Starts closed; its body is solid. */
export interface Cabinet extends Rect {
  id: string;
  name: string;
  /** Side the swinging door is on. */
  face: "+x" | "-x" | "+z" | "-z";
  color?: number;
  /** Story level: 0 = ground floor (default), 1 = 2nd floor. */
  level?: FloorLevel;
}

export interface HouseConfig {
  id: string;
  name: string;
  address: string;
  /** Shown on the house picker card. */
  difficulty: Difficulty;
  /** One short line describing the house on the picker. */
  tagline: string;
  /** Number of stories (default 1). */
  stories?: 1 | 2;
  /** Distinct exterior roof silhouette. */
  roofStyle?: RoofStyle;
  /** Exterior roof color override. */
  roofColor?: number;
  rooms: Room[];
  walls: WallSegment[];
  doors: Door[];
  closets: Closet[];
  furniture: Furniture[];
  lamps: Lamp[];
  /** Walkable staircases connecting floor 0 and floor 1 (2-story houses). */
  stairs?: Staircase[];
  spawn: Vec2 & { yaw: number };
  /** Area the player can walk in (usually inside the fence). */
  bounds: Rect;
  neighborPatrol?: NeighborPatrol[];
  /** Neighbors living in this house (one or more). */
  neighbors?: NeighborConfig[];
  items?: ItemSpawn[];
  easterEggs?: EasterEgg[];
  /** Framed pictures on the walls. */
  wallFrames?: WallFrameConfig[];
  /** Which side of Maple Street this house stands on (default north). South houses face -z. */
  side?: "north" | "south";
  /** Openable cabinets. */
  cabinets?: Cabinet[];
  /** Places the Basement Key can hide. */
  hideSpots?: HideSpot[];
  /** Set when this config is a composed neighborhood street. */
  lots?: import("./neighborhood").Lot[];
  street?: import("./neighborhood").StreetLayout;
}

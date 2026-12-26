import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * The Neighbor of House #1: a watchful patroller who loops through the porch,
 * living room, bedroom, and kitchen.
 */
export const house1Neighbor: NeighborConfig = {
  id: "neighbor-1",
  name: "Mr. Grump",
  personality: "grumpy",
  outfitColor: 0xd9782d, // orange sweater
  patrolSpeed: 1.6,
  chaseSpeed: 3.6,
  visionRange: 9,
  crouchVisionRange: 5,
  visionHalfAngleDeg: 50,
  searchDurationSec: 5,
  catchRadius: 1.0,
  spawn: { x: 3.0, z: -3.6, yaw: -Math.PI / 2 },
  patrolWaypoints: [
    { x: 3.0, z: -3.6 }, // bedroom
    { x: 3.25, z: -0.2 }, // bedroom -> kitchen doorway
    { x: 4.8, z: 0.8 }, // kitchen
    { x: 5.0, z: 3.8 }, // kitchen, front
    { x: 1.0, z: 2.05 }, // kitchen -> living doorway
    { x: -1.2, z: 2.05 }, // living room
    { x: -2.6, z: 4.2 }, // living room, by the front door
    { x: -2.6, z: 6.2 }, // porch
    { x: -2.6, z: 3.6 }, // back inside
    { x: -3.95, z: -0.2 }, // living -> bedroom doorway
    { x: -3.9, z: -2.3 }, // bedroom, just inside the living-room doorway
    { x: -0.2, z: -3.6 }, // bedroom, middle
  ],
};


/**
 * House #1: "14 Maple Lane".
 * A small suburban house at dusk: fenced front yard, porch, living room,
 * kitchen, bedroom, a locked basement door, and two closets to hide in.
 *
 * Top-down sketch (z grows toward the street, at the bottom):
 *
 *        x=-7                          x=0                    x=7
 *  z=-6   +-----------------------------+----------------------+
 *         |          BEDROOM            |Bsmt|   (bedroom)     | Closet B
 *  z=-1   +--------[door]---------------+----+----[door]-------+
 *         |  LIVING ROOM   |  [door]    |       KITCHEN        |
 *         |  Closet A      |            |                      |
 *  z=5    +----------------+------------+--------[front]-------+
 *         |                 PORCH                              |
 *         |                  YARD (fence, gate at the front)   |
 *  z=17   +----------------------------------------------------+
 */

const WALL = 0xcdbfa6;
const FENCE = 0x8a6a48;
const T = 0.2; // wall thickness

export const house1: HouseConfig = {
  id: "house1",
  name: "House #1",
  address: "14 Maple Lane",
  difficulty: "Easy",
  stories: 1,
  roofStyle: "gable",
  roofColor: 0x3b2c2a,
  tagline: "A small bungalow. Mr. Grump keeps a steady, balanced patrol.",
  bounds: { minX: -12, maxX: 12, minZ: -6, maxZ: 17 },
  spawn: { x: -2.6, z: 13.5, yaw: 0 },

  rooms: [
    { id: "yard", name: "Front Yard", minX: -12, maxX: 12, minZ: 5, maxZ: 17, floor: "grass" },
    { id: "porch", name: "Porch", minX: -3, maxX: 3, minZ: 5, maxZ: 7, floor: "porch" },
    { id: "living", name: "Living Room", minX: -7, maxX: 0, minZ: -1, maxZ: 5, floor: "wood" },
    { id: "kitchen", name: "Kitchen", minX: 0, maxX: 7, minZ: -1, maxZ: 5, floor: "tile" },
    { id: "bedroom", name: "Bedroom", minX: -7, maxX: 7, minZ: -6, maxZ: -1, floor: "carpet" },
  ],

  walls: [
    // Exterior walls
    { id: "ext-west", kind: "wall", minX: -7 - T, maxX: -7, minZ: -6 - T, maxZ: 5 + T, color: WALL },
    { id: "ext-east", kind: "wall", minX: 7, maxX: 7 + T, minZ: -6 - T, maxZ: 5 + T, color: WALL },
    // Back wall with a gap for the locked basement door (x 4.6 .. 5.7)
    { id: "ext-back-a", kind: "wall", minX: -7, maxX: 4.6, minZ: -6 - T, maxZ: -6, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: 5.7, maxX: 7, minZ: -6 - T, maxZ: -6, color: WALL },
    // Front wall with a gap for the front door (x -3.3 .. -1.9, in the living room)
    { id: "ext-front-a", kind: "wall", minX: -7, maxX: -3.3, minZ: 5, maxZ: 5 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: -1.9, maxX: 7, minZ: 5, maxZ: 5 + T, color: WALL },

    // Wall between the bedroom and the front rooms, with two doorways
    { id: "int-bed-a", kind: "wall", minX: -7, maxX: -4.6, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },
    { id: "int-bed-b", kind: "wall", minX: -3.3, maxX: 2.6, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },
    { id: "int-bed-c", kind: "wall", minX: 3.9, maxX: 7, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },

    // Wall between living room and kitchen, with a doorway (z 1.4 .. 2.7)
    { id: "int-mid-a", kind: "wall", minX: -T / 2, maxX: T / 2, minZ: -1, maxZ: 1.4, color: WALL },
    { id: "int-mid-b", kind: "wall", minX: -T / 2, maxX: T / 2, minZ: 2.7, maxZ: 5, color: WALL },

    // Yard fence with a gate gap at the front (x -1.2 .. 1.2)
    { id: "fence-west", kind: "fence", minX: -12, maxX: -11.85, minZ: 5, maxZ: 17, color: FENCE },
    { id: "fence-east", kind: "fence", minX: 11.85, maxX: 12, minZ: 5, maxZ: 17, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: -12, maxX: -1.2, minZ: 16.85, maxZ: 17, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: 1.2, maxX: 12, minZ: 16.85, maxZ: 17, color: FENCE },
    // Fence from the house corners to the side fences
    { id: "fence-back-w", kind: "fence", minX: -12, maxX: -7 - T, minZ: 5, maxZ: 5.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: 7 + T, maxX: 12, minZ: 5, maxZ: 5.15, color: FENCE },

    // Porch railings (low), leaving the steps in the middle open
    { id: "porch-rail-w", kind: "low", minX: -3, maxX: -2.9, minZ: 5.2, maxZ: 7, color: 0xe8e0d0 },
    { id: "porch-rail-e", kind: "low", minX: 2.9, maxX: 3, minZ: 5.2, maxZ: 7, color: 0xe8e0d0 },
    
    { id: "porch-rail-fb", kind: "low", minX: -1.9, maxX: 3, minZ: 6.9, maxZ: 7, color: 0xe8e0d0 },
  ],

  doors: [
    {
      id: "front",
      name: "Front Door",
      hinge: { x: -3.3, z: 5.1 },
      axis: "+x",
      width: 1.4,
      swing: -1,
      locked: false,
      color: 0x6e2f2a,
    },
    {
      id: "living-bedroom",
      name: "Bedroom Door",
      hinge: { x: -4.6, z: -1 },
      axis: "+x",
      width: 1.3,
      swing: -1,
      locked: false,
      color: 0x8b5a34,
    },
    {
      id: "kitchen-bedroom",
      name: "Bedroom Door",
      hinge: { x: 3.9, z: -1 },
      axis: "-x",
      width: 1.3,
      swing: -1,
      locked: false,
      color: 0x8b5a34,
    },
    {
      id: "living-kitchen",
      name: "Kitchen Door",
      hinge: { x: 0, z: 1.4 },
      axis: "+z",
      width: 1.3,
      swing: 1,
      locked: false,
      color: 0x8b5a34,
    },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: 4.6, z: -6.1 },
      axis: "+x",
      width: 1.1,
      swing: 1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the key)",
      color: 0x3d4a3a,
    },
  ],

  closets: [
    {
      id: "closet-living",
      name: "Closet",
      minX: -6.95, maxX: -5.75, minZ: 2.6, maxZ: 4.6,
      inside: { x: -6.35, z: 3.6 },
      exit: { x: -5.2, z: 3.6 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-bedroom",
      name: "Closet",
      minX: 5.75, maxX: 6.95, minZ: -5.9, maxZ: -3.9,
      inside: { x: 6.35, z: -4.9 },
      exit: { x: 5.2, z: -4.9 },
      hiddenYaw: Math.PI / 2,
    },
  ],

  furniture: [
    // Living room
    { id: "sofa", kind: "sofa", minX: -6.8, maxX: -6.0, minZ: -0.4, maxZ: 2.0, color: 0x5b6f8a },
    { id: "coffee-table", kind: "table", minX: -5.2, maxX: -4.2, minZ: 0.2, maxZ: 1.4, color: 0x6b4528 },
    { id: "tv-stand", kind: "tv", minX: -2.9, maxX: -1.25, minZ: -0.8, maxZ: -0.3, color: 0x3a2a20 },
    { id: "armchair", kind: "chair", minX: -1.6, maxX: -0.7, minZ: 3.6, maxZ: 4.5, color: 0x7a4b3a },
    // Kitchen
    { id: "counter-east", kind: "counter", minX: 6.1, maxX: 7.0, minZ: -0.6, maxZ: 3.0, color: 0xd8d2c4 },
    { id: "fridge", kind: "fridge", minX: 6.1, maxX: 7.0, minZ: 3.1, maxZ: 4.0, color: 0xc9d3d6 },
    { id: "kitchen-table", kind: "table", minX: 2.4, maxX: 4.0, minZ: 1.6, maxZ: 3.0, color: 0x7a5232 },
    { id: "chair-1", kind: "chair", minX: 1.8, maxX: 2.3, minZ: 2.0, maxZ: 2.6, color: 0x7a5232 },
    { id: "chair-2", kind: "chair", minX: 4.1, maxX: 4.6, minZ: 2.0, maxZ: 2.6, color: 0x7a5232 },
    // Bedroom
    { id: "bed", kind: "bed", minX: -6.8, maxX: -4.6, minZ: -5.8, maxZ: -3.2, color: 0x6d5a8a },
    { id: "dresser", kind: "dresser", minX: -2.6, maxX: -0.8, minZ: -5.8, maxZ: -5.2, color: 0x6b4528 },
    { id: "shelf", kind: "shelf", minX: 0.4, maxX: 2.2, minZ: -5.8, maxZ: -5.3, color: 0x6b4528 },
    // Yard
    { id: "tree-1", kind: "tree", minX: -9.2, maxX: -8.2, minZ: 9.0, maxZ: 10.0, color: 0x4a3524 },
    { id: "tree-2", kind: "tree", minX: 8.0, maxX: 9.0, minZ: 11.5, maxZ: 12.5, color: 0x4a3524 },
    { id: "bush-1", kind: "bush", minX: -6.4, maxX: -5.2, minZ: 5.4, maxZ: 6.4, color: 0x2f4a2a },
    { id: "bush-2", kind: "bush", minX: 5.2, maxX: 6.4, minZ: 5.4, maxZ: 6.4, color: 0x2f4a2a },
    { id: "mailbox", kind: "box", minX: 1.8, maxX: 2.2, minZ: 15.8, maxZ: 16.2, color: 0x2d3b55 },
    // Spooky decor: more lived-in furniture
    { id: "rug-living", kind: "rug", minX: -5.6, maxX: -3.4, minZ: -0.2, maxZ: 1.8, color: 0x5a2a2a, solid: false },
    { id: "floorlamp-living", kind: "floorlamp", minX: -0.75, maxX: -0.35, minZ: -0.75, maxZ: -0.35, color: 0x3a2c20 },
    { id: "clock-bedroom", kind: "clock", minX: 2.6, maxX: 3.2, minZ: -5.95, maxZ: -5.5, color: 0x3e2818 },
    { id: "nightstand-bed", kind: "nightstand", minX: -4.45, maxX: -3.95, minZ: -5.8, maxZ: -5.3, color: 0x5a3a22 },
    { id: "armchair-bedroom", kind: "armchair", minX: -6.95, maxX: -6.05, minZ: -2.55, maxZ: -1.65, color: 0x4a3a5a },
    { id: "rug-bedroom", kind: "rug", minX: -3.6, maxX: -0.6, minZ: -4.6, maxZ: -2.4, color: 0x3a2a4a, solid: false },
  ],

  lamps: [
    { x: -3.5, y: 2.5, z: 2.0, color: 0xffc98a, intensity: 18, distance: 9 },
    { x: 3.5, y: 2.5, z: 2.0, color: 0xffd9a0, intensity: 18, distance: 9 },
    { x: 0, y: 2.5, z: -3.5, color: 0xffbe7a, intensity: 16, distance: 9 },
    { x: 0, y: 2.6, z: 6.2, color: 0xffc070, intensity: 10, distance: 7 },
  ],

  neighbors: [house1Neighbor],
  items: [
    // Basement Key on the bedroom dresser.
    { id: "basement-key", kind: "key", x: -1.7, z: -5.5, y: 1.0, unlocks: "basement" },
  ],
  // Cartoon portrait on the living-room wall straight ahead of the front door
  // (wall face at z = -0.9), at eye level, just right of the TV.
  wallFrames: [
    {
      id: "portrait-living",
      x: -1.65,
      y: 1.65,
      z: -0.895,
      rotY: 0,
      width: 0.75,
      height: 1.0,
      imageUrl: "./art/portrait-frame.jpg",
      frameColor: 0x5a3418,
    },
  ],

  easterEggs: [
    // Golden Rubber Duck tucked in the back corner of the kitchen.
    { id: "golden-duck", kind: "duck", name: "Golden Rubber Duck", x: 5.6, z: -0.55, y: 0 },
  ],

  cabinets: [
    // Kitchen cupboard against the front wall.
    { id: "cabinet-kitchen", name: "Cabinet", minX: 1.2, maxX: 2.6, minZ: 4.3, maxZ: 4.95, face: "-z", color: 0x7a5232 },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: 6.35, z: -4.9, y: 0.1, closetId: "closet-bedroom" },
    { id: "hide-bed", kind: "under-bed", x: -5.7, z: -4.5, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: 1.9, z: 4.62, y: 0.12, cabinetId: "cabinet-kitchen" },
  ],
};

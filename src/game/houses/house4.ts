import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * The Neighbor of House #1: a watchful patroller who loops through the porch,
 * living room, bedroom, and kitchen.
 */
export const house4Neighbor: NeighborConfig = {
  id: "nosy",
  name: "Nosy Nora",
  personality: "nosy",
  outfitColor: 0x8e44ad, // purple cardigan
  patrolSpeed: 1.6,
  chaseSpeed: 3.6,
  visionRange: 9,
  crouchVisionRange: 5,
  visionHalfAngleDeg: 50,
  searchDurationSec: 5,
  catchRadius: 1.0,
  spawn: { x: -3.0, z: -3.6, yaw: Math.PI / 2},
  patrolWaypoints: [
    { x: -3.0, z: -3.6 }, // bedroom
    { x: -3.25, z: -0.2 }, // bedroom -> kitchen doorway
    { x: -4.8, z: 0.8 }, // kitchen
    { x: -5.0, z: 3.8 }, // kitchen, front
    { x: -1.0, z: 2.05 }, // kitchen -> living doorway
    { x: 1.2, z: 2.05 }, // living room
    { x: 2.6, z: 4.2 }, // living room, by the front door
    { x: 2.6, z: 6.2 }, // porch
    { x: 2.6, z: 3.6 }, // back inside
    { x: 3.95, z: -0.2 }, // living -> bedroom doorway
    { x: 3.6, z: -2.6 }, // bedroom, west side
    { x: 0.2, z: -3.6 }, // bedroom, middle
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

const WALL = 0xe3cf7a; // butter yellow
const FENCE = 0xd8d2c0; // white picket
const T = 0.2; // wall thickness

export const house4: HouseConfig = {
  id: "house4",
  name: "House #4",
  address: "9 Willow Bend",
  difficulty: "Easy",
  tagline: "A sunny yellow bungalow across the street. Nosy Nora peeks into every room.",
  bounds: { minX: -12, maxX: 12, minZ: -6, maxZ: 17 },
  spawn: { x: 2.6, z: 13.5, yaw: 0},

  rooms: [
    { id: "yard", name: "Front Yard", minX: -12, maxX: 12, minZ: 5, maxZ: 17, floor: "grass" },
    { id: "porch", name: "Porch", minX: -3, maxX: 3, minZ: 5, maxZ: 7, floor: "porch" },
    { id: "living", name: "Living Room", minX: 0, maxX: 7, minZ: -1, maxZ: 5, floor: "wood" },
    { id: "kitchen", name: "Kitchen", minX: -7, maxX: 0, minZ: -1, maxZ: 5, floor: "tile" },
    { id: "bedroom", name: "Bedroom", minX: -7, maxX: 7, minZ: -6, maxZ: -1, floor: "carpet" },
  ],

  walls: [
    // Exterior walls
    { id: "ext-east", kind: "wall", minX: 7, maxX: 7 + T, minZ: -6 - T, maxZ: 5 + T, color: WALL },
    { id: "ext-west", kind: "wall", minX: -7 - T, maxX: -7, minZ: -6 - T, maxZ: 5 + T, color: WALL },
    // Back wall with a gap for the locked basement door (x 4.6 .. 5.7)
    { id: "ext-back-a", kind: "wall", minX: -4.6, maxX: 7, minZ: -6 - T, maxZ: -6, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: -7, maxX: -5.7, minZ: -6 - T, maxZ: -6, color: WALL },
    // Front wall with a gap for the front door (x -3.3 .. -1.9, in the living room)
    { id: "ext-front-a", kind: "wall", minX: 3.3, maxX: 7, minZ: 5, maxZ: 5 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: -7, maxX: 1.9, minZ: 5, maxZ: 5 + T, color: WALL },

    // Wall between the bedroom and the front rooms, with two doorways
    { id: "int-bed-a", kind: "wall", minX: 4.6, maxX: 7, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },
    { id: "int-bed-b", kind: "wall", minX: -2.6, maxX: 3.3, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },
    { id: "int-bed-c", kind: "wall", minX: -7, maxX: -3.9, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },

    // Wall between living room and kitchen, with a doorway (z 1.4 .. 2.7)
    { id: "int-mid-a", kind: "wall", minX: -T / 2, maxX: T / 2, minZ: -1, maxZ: 1.4, color: WALL },
    { id: "int-mid-b", kind: "wall", minX: -T / 2, maxX: T / 2, minZ: 2.7, maxZ: 5, color: WALL },

    // Yard fence with a gate gap at the front (x -1.2 .. 1.2)
    { id: "fence-east", kind: "fence", minX: 11.85, maxX: 12, minZ: 5, maxZ: 17, color: FENCE },
    { id: "fence-west", kind: "fence", minX: -12, maxX: -11.85, minZ: 5, maxZ: 17, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: 1.2, maxX: 12, minZ: 16.85, maxZ: 17, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: -12, maxX: -1.2, minZ: 16.85, maxZ: 17, color: FENCE },
    // Fence from the house corners to the side fences
    { id: "fence-back-w", kind: "fence", minX: 7 + T, maxX: 12, minZ: 5, maxZ: 5.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: -12, maxX: -7 - T, minZ: 5, maxZ: 5.15, color: FENCE },

    // Porch railings (low), leaving the steps in the middle open
    { id: "porch-rail-w", kind: "low", minX: 2.9, maxX: 3, minZ: 5.2, maxZ: 7, color: 0xe8e0d0 },
    { id: "porch-rail-e", kind: "low", minX: -3, maxX: -2.9, minZ: 5.2, maxZ: 7, color: 0xe8e0d0 },
    
    { id: "porch-rail-fb", kind: "low", minX: -3, maxX: 1.9, minZ: 6.9, maxZ: 7, color: 0xe8e0d0 },
  ],

  doors: [
    {
      id: "front",
      name: "Front Door",
      hinge: { x: 3.3, z: 5.1 },
      axis: "-x",
      width: 1.4,
      swing: 1,
      locked: false,
      color: 0x2a7f7a,
    },
    {
      id: "living-bedroom",
      name: "Bedroom Door",
      hinge: { x: 4.6, z: -1 },
      axis: "-x",
      width: 1.3,
      swing: 1,
      locked: false,
      color: 0x8b5a34,
    },
    {
      id: "kitchen-bedroom",
      name: "Bedroom Door",
      hinge: { x: -3.9, z: -1 },
      axis: "+x",
      width: 1.3,
      swing: 1,
      locked: false,
      color: 0x8b5a34,
    },
    {
      id: "living-kitchen",
      name: "Kitchen Door",
      hinge: { x: 0, z: 1.4 },
      axis: "+z",
      width: 1.3,
      swing: -1,
      locked: false,
      color: 0x8b5a34,
    },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: -4.6, z: -6.1 },
      axis: "-x",
      width: 1.1,
      swing: -1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the key)",
      color: 0x3d4a3a,
    },
  ],

  closets: [
    {
      id: "closet-living",
      name: "Closet",
      minX: 5.75, maxX: 6.95, minZ: 2.6, maxZ: 4.6,
      inside: { x: 6.35, z: 3.6 },
      exit: { x: 5.2, z: 3.6 },
      hiddenYaw: Math.PI / 2,
    },
    {
      id: "closet-bedroom",
      name: "Closet",
      minX: -6.95, maxX: -5.75, minZ: -5.9, maxZ: -3.9,
      inside: { x: -6.35, z: -4.9 },
      exit: { x: -5.2, z: -4.9 },
      hiddenYaw: -Math.PI / 2,
    },
  ],

  furniture: [
    // Living room
    { id: "sofa", kind: "sofa", minX: 6.0, maxX: 6.8, minZ: -0.4, maxZ: 2.0, color: 0x5b6f8a },
    { id: "coffee-table", kind: "table", minX: 4.2, maxX: 5.2, minZ: 0.2, maxZ: 1.4, color: 0x6b4528 },
    { id: "tv-stand", kind: "tv", minX: 2.4, maxX: 4.4, minZ: -0.8, maxZ: -0.3, color: 0x3a2a20 },
    { id: "armchair", kind: "chair", minX: 0.7, maxX: 1.6, minZ: 3.6, maxZ: 4.5, color: 0x7a4b3a },
    // Kitchen
    { id: "counter-east", kind: "counter", minX: -7.0, maxX: -6.1, minZ: -0.6, maxZ: 3.0, color: 0xd8d2c4 },
    { id: "fridge", kind: "fridge", minX: -7.0, maxX: -6.1, minZ: 3.1, maxZ: 4.0, color: 0xc9d3d6 },
    { id: "kitchen-table", kind: "table", minX: -4.0, maxX: -2.4, minZ: 1.6, maxZ: 3.0, color: 0x7a5232 },
    { id: "chair-1", kind: "chair", minX: -2.3, maxX: -1.8, minZ: 2.0, maxZ: 2.6, color: 0x7a5232 },
    { id: "chair-2", kind: "chair", minX: -4.6, maxX: -4.1, minZ: 2.0, maxZ: 2.6, color: 0x7a5232 },
    // Bedroom
    { id: "bed", kind: "bed", minX: 4.6, maxX: 6.8, minZ: -5.8, maxZ: -3.2, color: 0x6d5a8a },
    { id: "dresser", kind: "dresser", minX: 0.8, maxX: 2.6, minZ: -5.8, maxZ: -5.2, color: 0x6b4528 },
    { id: "shelf", kind: "shelf", minX: -2.2, maxX: -0.4, minZ: -5.8, maxZ: -5.3, color: 0x6b4528 },
    // Yard
    { id: "tree-1", kind: "tree", minX: 8.2, maxX: 9.2, minZ: 9.0, maxZ: 10.0, color: 0x4a3524 },
    { id: "tree-2", kind: "tree", minX: -9.0, maxX: -8.0, minZ: 11.5, maxZ: 12.5, color: 0x4a3524 },
    { id: "bush-1", kind: "bush", minX: 5.2, maxX: 6.4, minZ: 5.4, maxZ: 6.4, color: 0x2f4a2a },
    { id: "bush-2", kind: "bush", minX: -6.4, maxX: -5.2, minZ: 5.4, maxZ: 6.4, color: 0x2f4a2a },
    { id: "mailbox", kind: "box", minX: -2.2, maxX: -1.8, minZ: 15.8, maxZ: 16.2, color: 0x2d3b55 },
  ],

  lamps: [
    { x: 3.5, y: 2.5, z: 2.0, color: 0xffc98a, intensity: 18, distance: 9 },
    { x: -3.5, y: 2.5, z: 2.0, color: 0xffd9a0, intensity: 18, distance: 9 },
    { x: 0, y: 2.5, z: -3.5, color: 0xffbe7a, intensity: 16, distance: 9 },
    { x: 0, y: 2.6, z: 6.2, color: 0xffc070, intensity: 10, distance: 7 },
  ],

  neighbors: [house4Neighbor],

  side: "south",

  cabinets: [
    // Kitchen cupboard against the front wall.
    { id: "cabinet-kitchen", name: "Cabinet", minX: -2.6, maxX: -1.2, minZ: 4.3, maxZ: 4.95, face: "-z", color: 0x3f7f6a },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: -6.35, z: -4.9, y: 0.1, closetId: "closet-bedroom" },
    { id: "hide-bed", kind: "under-bed", x: 5.7, z: -4.5, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: -1.9, z: 4.62, y: 0.12, cabinetId: "cabinet-kitchen" },
  ],
};

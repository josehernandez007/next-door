import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * Neighbor of House #4: Nosy Nora patrols the sunroom, parlor, bedroom,
 * galley kitchen, and front porch.
 */
export const house4Neighbor: NeighborConfig = {
  id: "nosy",
  name: "Nosy Nora",
  personality: "nosy",
  outfitColor: 0x8e44ad, // purple cardigan
  patrolSpeed: 1.65,
  chaseSpeed: 3.65,
  visionRange: 9.5,
  crouchVisionRange: 5.2,
  visionHalfAngleDeg: 52,
  searchDurationSec: 5,
  catchRadius: 1.0,
  spawn: { x: -4.0, z: 2.0, yaw: Math.PI / 2 },
  patrolWaypoints: [
    { x: -4.0, z: 2.0 }, // parlor
    { x: -0.5, z: 2.2 }, // parlor -> sunroom doorway
    { x: 4.0, z: 2.5 }, // sunroom foyer
    { x: 4.0, z: 6.0 }, // east-offset porch
    { x: 4.0, z: 2.8 }, // back into sunroom
    { x: 4.5, z: -0.5 }, // sunroom -> kitchen doorway
    { x: 4.6, z: -4.5 }, // galley kitchen
    { x: 1.8, z: -4.5 }, // kitchen -> bedroom doorway
    { x: -2.0, z: -4.5 }, // bedroom
    { x: -3.2, z: -1.5 }, // bedroom -> parlor doorway
  ],
};

/**
 * House #4: "9 Willow Bend" (1-story L-Style Cottage, across Maple Street).
 * Completely distinct 16m x 13m layout with an east-offset front porch,
 * Sunroom Foyer, Cozy Parlor, Galley Kitchen, and back-west Master Bedroom.
 */
const WALL = 0xc99a7a; // warm terracotta stucco
const FENCE = 0x6b4e38;
const T = 0.2;

export const house4: HouseConfig = {
  id: "house4",
  name: "House #4",
  address: "9 Willow Bend",
  difficulty: "Easy",
  tagline: "A cozy terracotta cottage with an east-wing sunroom. Watch out for Nosy Nora.",
  side: "south",
  stories: 1,
  roofStyle: "saltbox",
  roofColor: 0x5a3826,
  bounds: { minX: -12, maxX: 12, minZ: -8, maxZ: 16 },
  spawn: { x: 4.0, z: 13.0, yaw: 0 },

  rooms: [
    { id: "yard", name: "Front Yard", minX: -12, maxX: 12, minZ: 5, maxZ: 16, floor: "grass" },
    { id: "porch", name: "Porch", minX: 1.5, maxX: 6.5, minZ: 5, maxZ: 7, floor: "porch" },
    { id: "sunroom", name: "Sunroom Foyer", minX: 1, maxX: 8, minZ: 0, maxZ: 5, floor: "tile" },
    { id: "parlor", name: "Cozy Parlor", minX: -8, maxX: 1, minZ: -1, maxZ: 5, floor: "wood" },
    { id: "kitchen", name: "Galley Kitchen", minX: 2, maxX: 8, minZ: -8, maxZ: 0, floor: "tile" },
    { id: "bedroom", name: "Master Bedroom", minX: -8, maxX: 2, minZ: -8, maxZ: -1, floor: "carpet" },
  ],

  walls: [
    // Exterior walls (16m x 13m: x -8..8, z -8..5)
    { id: "ext-west", kind: "wall", minX: -8 - T, maxX: -8, minZ: -8 - T, maxZ: 5 + T, color: WALL },
    { id: "ext-east", kind: "wall", minX: 8, maxX: 8 + T, minZ: -8 - T, maxZ: 5 + T, color: WALL },
    // Back wall with locked basement door gap (x -1.5 .. -0.4)
    { id: "ext-back-a", kind: "wall", minX: -8, maxX: -1.5, minZ: -8 - T, maxZ: -8, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: -0.4, maxX: 8, minZ: -8 - T, maxZ: -8, color: WALL },
    // Front wall with east-offset front door gap (x 3.3 .. 4.7)
    { id: "ext-front-a", kind: "wall", minX: -8, maxX: 3.3, minZ: 5, maxZ: 5 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: 4.7, maxX: 8, minZ: 5, maxZ: 5 + T, color: WALL },

    // Parlor <-> Sunroom wall (x = 1), doorway z 1.5 .. 2.8
    { id: "int-sun-a", kind: "wall", minX: 1 - T / 2, maxX: 1 + T / 2, minZ: -1, maxZ: 1.5, color: WALL },
    { id: "int-sun-b", kind: "wall", minX: 1 - T / 2, maxX: 1 + T / 2, minZ: 2.8, maxZ: 5, color: WALL },

    // Parlor <-> Bedroom wall (z = -1), doorway x -3.9 .. -2.6
    { id: "int-parlor-a", kind: "wall", minX: -8, maxX: -3.9, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },
    { id: "int-parlor-b", kind: "wall", minX: -2.6, maxX: 2, minZ: -1 - T / 2, maxZ: -1 + T / 2, color: WALL },

    // Sunroom <-> Kitchen wall (z = 0), doorway x 3.8 .. 5.1
    { id: "int-kit-a", kind: "wall", minX: 1, maxX: 3.8, minZ: -T / 2, maxZ: T / 2, color: WALL },
    { id: "int-kit-b", kind: "wall", minX: 5.1, maxX: 8, minZ: -T / 2, maxZ: T / 2, color: WALL },

    // Bedroom <-> Kitchen wall (x = 2), doorway z -5.2 .. -3.9
    { id: "int-bedkit-a", kind: "wall", minX: 2 - T / 2, maxX: 2 + T / 2, minZ: -8, maxZ: -5.2, color: WALL },
    { id: "int-bedkit-b", kind: "wall", minX: 2 - T / 2, maxX: 2 + T / 2, minZ: -3.9, maxZ: -1, color: WALL },

    // Yard fence
    { id: "fence-west", kind: "fence", minX: -12, maxX: -11.85, minZ: 5, maxZ: 16, color: FENCE },
    { id: "fence-east", kind: "fence", minX: 11.85, maxX: 12, minZ: 5, maxZ: 16, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: -12, maxX: 2.8, minZ: 15.85, maxZ: 16, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: 5.2, maxX: 12, minZ: 15.85, maxZ: 16, color: FENCE },
    { id: "fence-back-w", kind: "fence", minX: -12, maxX: -8 - T, minZ: 5, maxZ: 5.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: 8 + T, maxX: 12, minZ: 5, maxZ: 5.15, color: FENCE },

    // Porch railings
    { id: "porch-rail-w", kind: "low", minX: 1.5, maxX: 1.6, minZ: 5.2, maxZ: 7.0, color: 0xe8e0d0 },
    { id: "porch-rail-e", kind: "low", minX: 6.4, maxX: 6.5, minZ: 5.2, maxZ: 7.0, color: 0xe8e0d0 },
    { id: "porch-rail-fa", kind: "low", minX: 1.5, maxX: 3.1, minZ: 6.9, maxZ: 7.0, color: 0xe8e0d0 },
    { id: "porch-rail-fb", kind: "low", minX: 4.9, maxX: 6.5, minZ: 6.9, maxZ: 7.0, color: 0xe8e0d0 },
  ],

  doors: [
    { id: "front", name: "Front Door", hinge: { x: 3.3, z: 5.1 }, axis: "+x", width: 1.4, swing: -1, locked: false, color: 0x5c3424 },
    { id: "sun-parlor", name: "Parlor Door", hinge: { x: 1, z: 1.5 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    { id: "parlor-bed", name: "Bedroom Door", hinge: { x: -3.9, z: -1 }, axis: "+x", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    { id: "sun-kit", name: "Kitchen Door", hinge: { x: 3.8, z: 0 }, axis: "+x", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    { id: "bed-kit", name: "Kitchen Door", hinge: { x: 2, z: -5.2 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: -1.5, z: -8.1 },
      axis: "+x",
      width: 1.1,
      swing: 1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the Basement Key)",
      color: 0x4a3530,
    },
  ],

  closets: [
    {
      id: "closet-bedroom",
      name: "Bedroom Closet",
      minX: -7.95, maxX: -6.75, minZ: -3.8, maxZ: -1.8,
      inside: { x: -7.35, z: -2.8 },
      exit: { x: -6.15, z: -2.8 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-sunroom",
      name: "Coat Closet",
      minX: 6.75, maxX: 7.95, minZ: 2.2, maxZ: 4.2,
      inside: { x: 7.35, z: 3.2 },
      exit: { x: 6.15, z: 3.2 },
      hiddenYaw: Math.PI / 2,
    },
  ],

  furniture: [
    // Parlor
    { id: "parlor-sofa", kind: "sofa", minX: -6.8, maxX: -3.6, minZ: 3.8, maxZ: 4.8, color: 0x7a4a42 },
    { id: "parlor-table", kind: "table", minX: -6.0, maxX: -4.2, minZ: 0.0, maxZ: 1.0, color: 0x6b4528 },
    { id: "parlor-tv", kind: "tv", minX: -7.8, maxX: -7.0, minZ: 0.8, maxZ: 2.6, color: 0x3a2a20 },
    // Bedroom
    { id: "bed", kind: "bed", minX: -7.6, maxX: -5.2, minZ: -7.6, maxZ: -5.0, color: 0x8a4e6a },
    { id: "bed-dresser", kind: "dresser", minX: -4.4, maxX: -2.6, minZ: -7.8, maxZ: -7.0, color: 0x5a3a22 },
    // Kitchen
    { id: "counter-east", kind: "counter", minX: 7.0, maxX: 7.95, minZ: -7.5, maxZ: -2.0, color: 0xd8d2c4 },
    { id: "fridge", kind: "fridge", minX: 7.0, maxX: 7.95, minZ: -1.8, maxZ: -0.7, color: 0xc9d3d6 },
    { id: "kit-table", kind: "table", minX: 4.1, maxX: 5.8, minZ: -7.3, maxZ: -6.1, color: 0x7a5232 },
    // Yard
    { id: "tree-w", kind: "tree", minX: -9.5, maxX: -8.5, minZ: 9.0, maxZ: 10.0, color: 0x4a3524 },
    { id: "bush-w", kind: "bush", minX: -4.5, maxX: -3.3, minZ: 5.6, maxZ: 6.6, color: 0x2f4a2a },
    { id: "mailbox", kind: "box", minX: 5.6, maxX: 6.0, minZ: 14.8, maxZ: 15.2, color: 0x4a3524 },
    // Spooky decor: more lived-in furniture
    { id: "rug-parlor", kind: "rug", minX: -6.6, maxX: -3.6, minZ: -0.4, maxZ: 1.6, color: 0x4a2a3a, solid: false },
    { id: "armchair-parlor", kind: "armchair", minX: -2.6, maxX: -1.7, minZ: 3.9, maxZ: 4.8, color: 0x5a3a4a },
    { id: "floorlamp-parlor", kind: "floorlamp", minX: -7.8, maxX: -7.4, minZ: 3.9, maxZ: 4.3, color: 0x3a2c20 },
    { id: "clock-parlor", kind: "clock", minX: 0.35, maxX: 0.9, minZ: -0.9, maxZ: -0.3, color: 0x3e2818 },
    { id: "nightstand-bed", kind: "nightstand", minX: -5.05, maxX: -4.55, minZ: -7.7, maxZ: -7.2, color: 0x5a3a22 },
    { id: "shelf-bedroom", kind: "shelf", minX: 1.35, maxX: 1.85, minZ: -2.95, maxZ: -1.35, color: 0x4a3020 },
    { id: "armchair-bedroom", kind: "armchair", minX: -3.6, maxX: -2.7, minZ: -3.2, maxZ: -2.3, color: 0x4a3a5a },
    { id: "rug-bedroom", kind: "rug", minX: -4.8, maxX: -2.2, minZ: -5.6, maxZ: -3.2, color: 0x3a2a4a, solid: false },
    { id: "rug-sunroom", kind: "rug", minX: 2.6, maxX: 5.6, minZ: 1.6, maxZ: 3.8, color: 0x3a3a2a, solid: false },
    { id: "plant-sunroom", kind: "bush", minX: 7.3, maxX: 7.9, minZ: 0.2, maxZ: 0.8, color: 0x2f4a2a },
    { id: "chair-kitchen-1", kind: "chair", minX: 4.6, maxX: 5.2, minZ: -6.0, maxZ: -5.45, color: 0x7a5232 },
  ],

  lamps: [
    { x: -3.5, y: 2.5, z: 2.0, color: 0xffc98a, intensity: 20, distance: 10 },
    { x: 4.5, y: 2.5, z: 2.5, color: 0xffd9a0, intensity: 16, distance: 9 },
    { x: -3.5, y: 2.5, z: -4.5, color: 0xffbe7a, intensity: 18, distance: 10 },
    { x: 5.0, y: 2.5, z: -4.0, color: 0xffd9a0, intensity: 18, distance: 10 },
    { x: 4.0, y: 2.6, z: 6.0, color: 0xffc070, intensity: 10, distance: 7 },
  ],

  neighbors: [house4Neighbor],
  items: [{ id: "basement-key", kind: "key", x: 4.5, z: -6.8, y: 0.78, unlocks: "basement" }],
  cabinets: [
    { id: "cabinet-kitchen", name: "Cabinet", minX: 2.3, maxX: 3.7, minZ: -7.9, maxZ: -7.25, face: "+z", color: 0x6b4528 },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: -7.35, z: -2.8, y: 0.1, closetId: "closet-bedroom" },
    { id: "hide-bed", kind: "under-bed", x: -6.4, z: -6.3, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: 3.0, z: -7.57, y: 0.12, cabinetId: "cabinet-kitchen" },
  ],
};

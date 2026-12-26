import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * Neighbor of House #5: Coach Carter sprints across the wide modern ranch
 * from the west bedroom wing through the great room into the chef's kitchen.
 */
export const house5Neighbor: NeighborConfig = {
  id: "gardener",
  name: "Coach Carter",
  personality: "coach",
  outfitColor: 0x2d6fb5, // blue tracksuit
  patrolSpeed: 2.3,
  chaseSpeed: 4.3,
  visionRange: 9.8,
  crouchVisionRange: 5.5,
  visionHalfAngleDeg: 52,
  searchDurationSec: 3.5,
  catchRadius: 1.0,
  spawn: { x: 6.0, z: 0.5, yaw: Math.PI / 2 },
  waypointPauseSec: 0.4,
  patrolWaypoints: [
    { x: 6.0, z: 0.5 }, // east kitchen
    { x: 6.0, z: -3.2 }, // kitchen back
    { x: 3.5, z: -2.0 }, // kitchen -> great room doorway
    { x: 0.0, z: -1.5 }, // great room center
    { x: 0.0, z: 3.4 }, // front door inside
    { x: 0.0, z: 5.8 }, // wide modern porch
    { x: 0.0, z: 3.0 }, // back inside
    { x: -3.5, z: 1.0 }, // great room -> west bedroom doorway
    { x: -6.2, z: 1.0 }, // west wing
    { x: -6.2, z: -2.5 }, // west wing back
    { x: -3.5, z: -2.0 }, // back to great room
  ],
};

/**
 * House #5: "52 Birch Lane" (1-story Wide Modern Split-Wing Ranch, across Maple Street).
 * Completely distinct 20m x 10m wide & shallow footprint with flat overhanging
 * modern roof and three side-by-side wings: West Master, Center Great Room, East Kitchen.
 */
const WALL = 0x8ea3b8; // crisp modern slate-blue
const FENCE = 0x4c5866;
const T = 0.2;

export const house5: HouseConfig = {
  id: "house5",
  name: "House #5",
  address: "52 Birch Lane",
  difficulty: "Medium",
  tagline: "A wide modern ranch with long sightlines. Coach Carter covers ground fast.",
  side: "south",
  stories: 1,
  roofStyle: "flat-modern",
  roofColor: 0x262d36,
  bounds: { minX: -13, maxX: 13, minZ: -5, maxZ: 16 },
  spawn: { x: 0, z: 13, yaw: 0 },

  rooms: [
    { id: "yard", name: "Front Yard", minX: -13, maxX: 13, minZ: 5, maxZ: 16, floor: "grass" },
    { id: "porch", name: "Porch", minX: -4, maxX: 4, minZ: 5, maxZ: 6.8, floor: "porch" },
    { id: "west-bed", name: "West Master Wing", minX: -10, maxX: -3.5, minZ: -5, maxZ: 5, floor: "carpet" },
    { id: "great-room", name: "Great Room", minX: -3.5, maxX: 3.5, minZ: -5, maxZ: 5, floor: "wood" },
    { id: "east-kitchen", name: "Chef's Kitchen", minX: 3.5, maxX: 10, minZ: -5, maxZ: 5, floor: "tile" },
  ],

  walls: [
    // Exterior walls (20m x 10m: x -10..10, z -5..5)
    { id: "ext-west", kind: "wall", minX: -10 - T, maxX: -10, minZ: -5 - T, maxZ: 5 + T, color: WALL },
    { id: "ext-east", kind: "wall", minX: 10, maxX: 10 + T, minZ: -5 - T, maxZ: 5 + T, color: WALL },
    // Back wall with centered locked basement door gap (x -0.55 .. 0.55)
    { id: "ext-back-a", kind: "wall", minX: -10, maxX: -0.55, minZ: -5 - T, maxZ: -5, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: 0.55, maxX: 10, minZ: -5 - T, maxZ: -5, color: WALL },
    // Front wall with centered front door gap (x -0.7 .. 0.7)
    { id: "ext-front-a", kind: "wall", minX: -10, maxX: -0.7, minZ: 5, maxZ: 5 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: 0.7, maxX: 10, minZ: 5, maxZ: 5 + T, color: WALL },

    // West wing divider (x = -3.5), two doorways: z -2.6..-1.3 and z 0.4..1.7
    { id: "int-west-a", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -5, maxZ: -2.6, color: WALL },
    { id: "int-west-b", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -1.3, maxZ: 0.4, color: WALL },
    { id: "int-west-c", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: 1.7, maxZ: 5, color: WALL },

    // East wing divider (x = 3.5), two doorways: z -2.6..-1.3 and z 1.5..2.8
    { id: "int-east-a", kind: "wall", minX: 3.5 - T / 2, maxX: 3.5 + T / 2, minZ: -5, maxZ: -2.6, color: WALL },
    { id: "int-east-b", kind: "wall", minX: 3.5 - T / 2, maxX: 3.5 + T / 2, minZ: -1.3, maxZ: 1.5, color: WALL },
    { id: "int-east-c", kind: "wall", minX: 3.5 - T / 2, maxX: 3.5 + T / 2, minZ: 2.8, maxZ: 5, color: WALL },

    // Yard fence
    { id: "fence-west", kind: "fence", minX: -13, maxX: -12.85, minZ: 5, maxZ: 16, color: FENCE },
    { id: "fence-east", kind: "fence", minX: 12.85, maxX: 13, minZ: 5, maxZ: 16, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: -13, maxX: -1.2, minZ: 15.85, maxZ: 16, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: 1.2, maxX: 13, minZ: 15.85, maxZ: 16, color: FENCE },
    { id: "fence-back-w", kind: "fence", minX: -13, maxX: -10 - T, minZ: 5, maxZ: 5.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: 10 + T, maxX: 13, minZ: 5, maxZ: 5.15, color: FENCE },

    // Modern porch railings
    { id: "porch-rail-w", kind: "low", minX: -4.0, maxX: -3.9, minZ: 5.2, maxZ: 6.8, color: 0xd8dce2 },
    { id: "porch-rail-e", kind: "low", minX: 3.9, maxX: 4.0, minZ: 5.2, maxZ: 6.8, color: 0xd8dce2 },
    { id: "porch-rail-fa", kind: "low", minX: -4.0, maxX: -1.2, minZ: 6.7, maxZ: 6.8, color: 0xd8dce2 },
    { id: "porch-rail-fb", kind: "low", minX: 1.2, maxX: 4.0, minZ: 6.7, maxZ: 6.8, color: 0xd8dce2 },
  ],

  doors: [
    { id: "front", name: "Front Door", hinge: { x: -0.7, z: 5.1 }, axis: "+x", width: 1.4, swing: -1, locked: false, color: 0x2c4b6e },
    { id: "west-front", name: "Bedroom Door", hinge: { x: -3.5, z: 0.4 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x5c4636 },
    { id: "west-back", name: "Bedroom Door", hinge: { x: -3.5, z: -2.6 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x5c4636 },
    { id: "east-front", name: "Kitchen Door", hinge: { x: 3.5, z: 1.5 }, axis: "+z", width: 1.3, swing: -1, locked: false, color: 0x5c4636 },
    { id: "east-back", name: "Kitchen Door", hinge: { x: 3.5, z: -2.6 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x5c4636 },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: -0.55, z: -5.1 },
      axis: "+x",
      width: 1.1,
      swing: 1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the Basement Key)",
      color: 0x2f3b48,
    },
  ],

  closets: [
    {
      id: "closet-west",
      name: "Walk-In Closet",
      minX: -9.95, maxX: -8.75, minZ: 2.0, maxZ: 4.0,
      inside: { x: -9.35, z: 3.0 },
      exit: { x: -8.15, z: 3.0 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-east",
      name: "Pantry Closet",
      minX: 8.75, maxX: 9.95, minZ: 2.0, maxZ: 4.0,
      inside: { x: 9.35, z: 3.0 },
      exit: { x: 8.15, z: 3.0 },
      hiddenYaw: Math.PI / 2,
    },
  ],

  furniture: [
    // West Master Wing
    { id: "bed", kind: "bed", minX: -9.7, maxX: -7.5, minZ: -4.4, maxZ: -1.8, color: 0x355c7d },
    { id: "west-dresser", kind: "dresser", minX: -6.4, maxX: -4.4, minZ: 3.9, maxZ: 4.8, color: 0x4a3424 },
    // Great Room
    { id: "great-sofa", kind: "sofa", minX: -2.8, maxX: -1.6, minZ: -0.5, maxZ: 2.2, color: 0x4a5568 },
    { id: "great-tv", kind: "tv", minX: 2.2, maxX: 3.2, minZ: -0.4, maxZ: 1.2, color: 0x22262e },
    // East Chef's Kitchen
    { id: "counter-east", kind: "counter", minX: 9.0, maxX: 9.95, minZ: -4.6, maxZ: 0.4, color: 0xd8dce2 },
    { id: "fridge", kind: "fridge", minX: 9.0, maxX: 9.95, minZ: 0.6, maxZ: 1.6, color: 0xc2ccd4 },
    { id: "dining-table", kind: "table", minX: 5.2, maxX: 7.4, minZ: 2.0, maxZ: 3.4, color: 0x5c4230 },
    // Yard
    { id: "tree-w", kind: "tree", minX: -10.5, maxX: -9.5, minZ: 9.5, maxZ: 10.5, color: 0x4a3524 },
    { id: "tree-e", kind: "tree", minX: 9.5, maxX: 10.5, minZ: 10.0, maxZ: 11.0, color: 0x4a3524 },
    { id: "bush-1", kind: "bush", minX: -6.5, maxX: -5.3, minZ: 5.6, maxZ: 6.6, color: 0x2f4a2a },
    { id: "mailbox", kind: "box", minX: 2.2, maxX: 2.6, minZ: 14.8, maxZ: 15.2, color: 0x2d3b55 },
    // Spooky decor: more lived-in furniture
    { id: "nightstand-bed", kind: "nightstand", minX: -7.35, maxX: -6.85, minZ: -4.4, maxZ: -3.9, color: 0x4a3424 },
    { id: "rug-west", kind: "rug", minX: -7.2, maxX: -4.8, minZ: -1.2, maxZ: 1.6, color: 0x2a3a4a, solid: false },
    { id: "armchair-west", kind: "armchair", minX: -9.7, maxX: -8.8, minZ: 0.6, maxZ: 1.5, color: 0x3a4a5a },
    { id: "shelf-west", kind: "shelf", minX: -9.9, maxX: -9.4, minZ: -1.2, maxZ: -0.2, color: 0x4a3020 },
    { id: "clock-west", kind: "clock", minX: -4.3, maxX: -3.75, minZ: -4.9, maxZ: -4.3, color: 0x3e2818 },
    { id: "coffee-great", kind: "table", minX: -1.2, maxX: 0.2, minZ: 0.2, maxZ: 1.4, color: 0x5c4230 },
    { id: "rug-great", kind: "rug", minX: -1.5, maxX: 1.8, minZ: -1.0, maxZ: 2.4, color: 0x3a2a2a, solid: false },
    { id: "armchair-great", kind: "armchair", minX: -2.8, maxX: -1.9, minZ: 3.0, maxZ: 3.9, color: 0x3a4a5a },
    { id: "floorlamp-great", kind: "floorlamp", minX: 2.7, maxX: 3.1, minZ: 3.9, maxZ: 4.3, color: 0x3a2c20 },
    { id: "clock-great", kind: "clock", minX: -3.3, maxX: -2.75, minZ: -4.9, maxZ: -4.3, color: 0x3e2818 },
    { id: "island-kitchen", kind: "island", minX: 4.6, maxX: 6.6, minZ: -1.2, maxZ: -0.2, color: 0x5a5e66 },
    { id: "chair-dining-1", kind: "chair", minX: 5.6, maxX: 6.2, minZ: 1.3, maxZ: 1.85, color: 0x5c4230 },
    { id: "chair-dining-2", kind: "chair", minX: 6.4, maxX: 7.0, minZ: 3.55, maxZ: 4.1, color: 0x5c4230 },
  ],

  lamps: [
    { x: -6.8, y: 2.5, z: 0.0, color: 0xffbe7a, intensity: 18, distance: 10 },
    { x: 0.0, y: 2.5, z: 0.0, color: 0xffd9a0, intensity: 22, distance: 11 },
    { x: 6.8, y: 2.5, z: 0.0, color: 0xffd9a0, intensity: 20, distance: 11 },
    { x: 0.0, y: 2.6, z: 6.0, color: 0xffc070, intensity: 10, distance: 7 },
  ],

  neighbors: [house5Neighbor],
  items: [{ id: "basement-key", kind: "key", x: 6.3, z: 2.7, y: 0.78, unlocks: "basement" }],
  cabinets: [
    { id: "cabinet-kitchen", name: "Cabinet", minX: 4.4, maxX: 6.0, minZ: -4.9, maxZ: -4.25, face: "+z", color: 0x4a3528 },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: -9.35, z: 3.0, y: 0.1, closetId: "closet-west" },
    { id: "hide-bed", kind: "under-bed", x: -8.6, z: -3.1, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: 5.2, z: -4.57, y: 0.12, cabinetId: "cabinet-kitchen" },
  ],
};

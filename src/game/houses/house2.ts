import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * The Neighbor of House #2: "The Sprinter". Faster on patrol and in a chase,
 * and gives up searching sooner.
 */
export const house2Neighbor: NeighborConfig = {
  id: "sprinter",
  name: "The Sprinter",
  personality: "sprinter",
  outfitColor: 0x3f8f3a, // green jacket
  patrolSpeed: 2.3,
  chaseSpeed: 4.3,
  visionRange: 9.5,
  crouchVisionRange: 5.5,
  visionHalfAngleDeg: 52,
  searchDurationSec: 3.5,
  catchRadius: 1.0,
  spawn: { x: 5.0, z: 2.0, yaw: Math.PI },
  waypointPauseSec: 0.4,
  patrolWaypoints: [
    { x: 5.0, z: 2.0 }, // kitchen
    { x: 5.0, z: -3.0 }, // kitchen, back
    { x: 2.8, z: -4.5 }, // kitchen -> back hall doorway
    { x: 0, z: -4.5 }, // back hall
    { x: -2.8, z: -4.0 }, // back hall -> study doorway
    { x: -4.5, z: -4.0 }, // study
    { x: -5.0, z: -1.0 }, // study -> living doorway
    { x: -4.6, z: 1.6 }, // living room
    { x: -2.8, z: 3.0 }, // living -> entryway doorway
    { x: 0, z: 3.2 }, // entryway
    { x: 0.1, z: 4.3 }, // in front of the front door
    { x: 0, z: 5.8 }, // porch
    { x: 0.1, z: 4.3 }, // back inside through the front door
    { x: 0, z: 3.0 }, // entryway
    { x: 2.8, z: 2.5 }, // entryway -> kitchen doorway
  ],
};

/**
 * House #2: "27 Cedar Court" (Medium).
 * Yard, porch, entryway, living room, study, kitchen, a back hall, two
 * hiding closets, the Basement Key, and a locked basement door.
 *
 *        x=-8            x=-2   x=2              x=8
 *  z=-7   +----------------+------+----------------+
 *         |     STUDY      | BACK |    KITCHEN     |
 *         |                | HALL |                |
 *  z=-2   +----[door]------+      +-----[door]-----+
 *         |  LIVING ROOM   | ENTRY|                |
 *         |  Closet A      | WAY  |                |
 *  z=5    +----------------+[front]+---------------+
 *         |            PORCH / YARD                |
 *  z=16   +----------------------------------------+
 */

const WALL = 0xb9c4b0;
const FENCE = 0x7a6a58;
const T = 0.2;

export const house2: HouseConfig = {
  id: "house2",
  name: "House #2",
  address: "27 Cedar Court",
  difficulty: "Medium",
  stories: 2,
  roofStyle: "hip",
  roofColor: 0x2f3b44,
  tagline: "The Sprinter is fast. Keep moving and hide quickly.",
  bounds: { minX: -12, maxX: 12, minZ: -7, maxZ: 16 },
  spawn: { x: 0, z: 13, yaw: 0 },

  rooms: [
    { id: "yard", name: "Front Yard", minX: -12, maxX: 12, minZ: 5, maxZ: 16, floor: "grass" },
    { id: "porch", name: "Porch", minX: -2.5, maxX: 2.5, minZ: 5, maxZ: 6.8, floor: "porch" },
    { id: "entry", name: "Entryway", minX: -2, maxX: 2, minZ: -2, maxZ: 5, floor: "tile" },
    { id: "hall", name: "Back Hall", minX: -2, maxX: 2, minZ: -7, maxZ: -2, floor: "wood" },
    { id: "living", name: "Living Room", minX: -8, maxX: -2, minZ: -2, maxZ: 5, floor: "wood" },
    { id: "study", name: "Study", minX: -8, maxX: -2, minZ: -7, maxZ: -2, floor: "carpet" },
    { id: "kitchen", name: "Kitchen", minX: 2, maxX: 8, minZ: -7, maxZ: 5, floor: "tile" },
    // 2nd Floor (level 1)
    { id: "up-master", name: "Upstairs Master Bedroom", minX: -8, maxX: -1, minZ: -7, maxZ: 5, floor: "carpet", level: 1 },
    { id: "up-landing", name: "Upper Landing", minX: -1, maxX: 8, minZ: -7, maxZ: 5, floor: "wood", level: 1 },
  ],

  stairs: [
    { id: "stairs-main", minX: 2.15, maxX: 3.55, minZ: -3.2, maxZ: 1.2, ascend: "-z", steps: 12, color: 0x6f4a2a },
  ],

  walls: [
    { id: "ext-west", kind: "wall", minX: -8 - T, maxX: -8, minZ: -7 - T, maxZ: 5 + T, color: WALL },
    { id: "ext-east", kind: "wall", minX: 8, maxX: 8 + T, minZ: -7 - T, maxZ: 5 + T, color: WALL },
    // Back wall with the locked basement door gap (x 0.0 .. 1.1) in the back hall
    { id: "ext-back-a", kind: "wall", minX: -8, maxX: 0.0, minZ: -7 - T, maxZ: -7, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: 1.1, maxX: 8, minZ: -7 - T, maxZ: -7, color: WALL },
    // Front wall with the front door gap (x -0.7 .. 0.7)
    { id: "ext-front-a", kind: "wall", minX: -8, maxX: -0.7, minZ: 5, maxZ: 5 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: 0.7, maxX: 8, minZ: 5, maxZ: 5 + T, color: WALL },

    // West side wall (x = -2): living/study <-> entry/back hall, two doorways
    { id: "int-west-a", kind: "wall", minX: -2 - T / 2, maxX: -2 + T / 2, minZ: -7, maxZ: -4.6, color: WALL },
    { id: "int-west-b", kind: "wall", minX: -2 - T / 2, maxX: -2 + T / 2, minZ: -3.3, maxZ: 2.4, color: WALL },
    { id: "int-west-c", kind: "wall", minX: -2 - T / 2, maxX: -2 + T / 2, minZ: 3.7, maxZ: 5, color: WALL },

    // East side wall (x = 2): kitchen <-> entry/back hall, two doorways
    { id: "int-east-a", kind: "wall", minX: 2 - T / 2, maxX: 2 + T / 2, minZ: -7, maxZ: -5.1, color: WALL },
    { id: "int-east-b", kind: "wall", minX: 2 - T / 2, maxX: 2 + T / 2, minZ: -3.8, maxZ: 1.9, color: WALL },
    { id: "int-east-c", kind: "wall", minX: 2 - T / 2, maxX: 2 + T / 2, minZ: 3.2, maxZ: 5, color: WALL },

    // Living room / study wall (z = -2), doorway x -5.6 .. -4.3
    { id: "int-study-a", kind: "wall", minX: -8, maxX: -5.6, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },
    { id: "int-study-b", kind: "wall", minX: -4.3, maxX: -2, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },

    // Entryway / back hall wall (z = -2), open archway x -0.8 .. 0.8
    { id: "int-hall-a", kind: "wall", minX: -2 + T / 2, maxX: -0.8, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },
    { id: "int-hall-b", kind: "wall", minX: 0.8, maxX: 2 - T / 2, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },

    // Yard fence with a gate gap at the front (x -1.2 .. 1.2)
    { id: "fence-west", kind: "fence", minX: -12, maxX: -11.85, minZ: 5, maxZ: 16, color: FENCE },
    { id: "fence-east", kind: "fence", minX: 11.85, maxX: 12, minZ: 5, maxZ: 16, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: -12, maxX: -1.2, minZ: 15.85, maxZ: 16, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: 1.2, maxX: 12, minZ: 15.85, maxZ: 16, color: FENCE },
    { id: "fence-back-w", kind: "fence", minX: -12, maxX: -8 - T, minZ: 5, maxZ: 5.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: 8 + T, maxX: 12, minZ: 5, maxZ: 5.15, color: FENCE },

    // Porch railings
    { id: "porch-rail-w", kind: "low", minX: -2.5, maxX: -2.4, minZ: 5.2, maxZ: 6.8, color: 0xe8e0d0 },
    { id: "porch-rail-e", kind: "low", minX: 2.4, maxX: 2.5, minZ: 5.2, maxZ: 6.8, color: 0xe8e0d0 },
    { id: "porch-rail-fa", kind: "low", minX: -2.5, maxX: -1.0, minZ: 6.7, maxZ: 6.8, color: 0xe8e0d0 },
    { id: "porch-rail-fb", kind: "low", minX: 1.0, maxX: 2.5, minZ: 6.7, maxZ: 6.8, color: 0xe8e0d0 },
    // Ground-floor stair side & back guard so player enters cleanly from z = 1.2
    { id: "stair-guard-e0", kind: "low", minX: 3.55, maxX: 3.67, minZ: -3.2, maxZ: 1.2, color: 0x6f4a2a },
    { id: "stair-guard-n0", kind: "low", minX: 2.15, maxX: 3.67, minZ: -3.32, maxZ: -3.2, color: 0x6f4a2a },

    // 2nd Floor exterior walls (with real see-through windows)
    { id: "ext2-west", kind: "wall", minX: -8 - T, maxX: -8, minZ: -7 - T, maxZ: 5 + T, color: WALL, level: 1 },
    { id: "ext2-east", kind: "wall", minX: 8, maxX: 8 + T, minZ: -7 - T, maxZ: 5 + T, color: WALL, level: 1 },
    { id: "ext2-back", kind: "wall", minX: -8, maxX: 8, minZ: -7 - T, maxZ: -7, color: WALL, level: 1 },
    { id: "ext2-front", kind: "wall", minX: -8, maxX: 8, minZ: 5, maxZ: 5 + T, color: WALL, level: 1 },
    // 2nd Floor interior wall (x = -1) separating Master Bedroom, doorway z -4.8 .. -3.5
    { id: "int2-bed-a", kind: "wall", minX: -1 - T / 2, maxX: -1 + T / 2, minZ: -7, maxZ: -4.8, color: WALL, level: 1 },
    { id: "int2-bed-b", kind: "wall", minX: -1 - T / 2, maxX: -1 + T / 2, minZ: -3.5, maxZ: 5, color: WALL, level: 1 },
    // 2nd Floor stairwell guard railings (open at north z = -3.2 landing)
    { id: "stair-rail-w1", kind: "low", minX: 2.03, maxX: 2.15, minZ: -3.2, maxZ: 1.2, color: 0x6f4a2a, level: 1 },
    { id: "stair-rail-e1", kind: "low", minX: 3.55, maxX: 3.67, minZ: -3.2, maxZ: 1.2, color: 0x6f4a2a, level: 1 },
    { id: "stair-rail-s1", kind: "low", minX: 2.03, maxX: 3.67, minZ: 1.2, maxZ: 1.32, color: 0x6f4a2a, level: 1 },
  ],

  doors: [
    { id: "front", name: "Front Door", hinge: { x: -0.7, z: 5.1 }, axis: "+x", width: 1.4, swing: -1, locked: false, color: 0x2f4f6e },
    { id: "living-entry", name: "Living Room Door", hinge: { x: -2, z: 2.4 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    { id: "study-hall", name: "Study Door", hinge: { x: -2, z: -4.6 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    { id: "living-study", name: "Study Door", hinge: { x: -5.6, z: -2 }, axis: "+x", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    { id: "kitchen-entry", name: "Kitchen Door", hinge: { x: 2, z: 1.9 }, axis: "+z", width: 1.3, swing: -1, locked: false, color: 0x8b5a34 },
    { id: "kitchen-hall", name: "Kitchen Door", hinge: { x: 2, z: -5.1 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x8b5a34 },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: 0.0, z: -7.1 },
      axis: "+x",
      width: 1.1,
      swing: 1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the key)",
      color: 0x3d4a3a,
    },
    { id: "up-master-door", name: "Master Bedroom Door", hinge: { x: -1, z: -4.8 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x8b5a34, level: 1 },
  ],

  closets: [
    {
      id: "closet-living",
      name: "Closet",
      minX: -7.95, maxX: -6.75, minZ: 0.2, maxZ: 2.2,
      inside: { x: -7.35, z: 1.2 },
      exit: { x: -6.2, z: 1.2 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-kitchen",
      name: "Closet",
      minX: 6.75, maxX: 7.95, minZ: -1.5, maxZ: 0.5,
      inside: { x: 7.35, z: -0.5 },
      exit: { x: 6.2, z: -0.5 },
      hiddenYaw: Math.PI / 2,
    },
    {
      id: "closet-up-master",
      name: "Upstairs Closet",
      minX: -7.95, maxX: -6.75, minZ: 2.0, maxZ: 4.0,
      inside: { x: -7.35, z: 3.0 },
      exit: { x: -6.15, z: 3.0 },
      hiddenYaw: -Math.PI / 2,
      level: 1,
    },
  ],

  furniture: [
    // Living room
    { id: "sofa", kind: "sofa", minX: -6.2, maxX: -3.4, minZ: 4.1, maxZ: 4.9, color: 0x6a5a7a },
    { id: "coffee-table", kind: "table", minX: -5.6, maxX: -4.0, minZ: 2.4, maxZ: 3.4, color: 0x6b4528 },
    { id: "tv-stand", kind: "tv", minX: -3.4, maxX: -2.4, minZ: -1.4, maxZ: 0.6, color: 0x3a2a20 },
    // Study
    { id: "desk", kind: "table", minX: -6.2, maxX: -4.4, minZ: -6.8, maxZ: -5.9, color: 0x5a3a22 },
    { id: "desk-chair", kind: "chair", minX: -5.6, maxX: -5.0, minZ: -5.6, maxZ: -5.0, color: 0x5a3a22 },
    { id: "bookshelf", kind: "shelf", minX: -7.9, maxX: -7.4, minZ: -6.6, maxZ: -4.4, color: 0x4a3020 },
    { id: "study-shelf", kind: "shelf", minX: -3.6, maxX: -2.3, minZ: -6.9, maxZ: -6.4, color: 0x4a3020 },
    // Kitchen
    { id: "counter-east", kind: "counter", minX: 7.1, maxX: 8.0, minZ: -6.6, maxZ: -2.0, color: 0xd8d2c4 },
    { id: "fridge", kind: "fridge", minX: 7.1, maxX: 8.0, minZ: 3.6, maxZ: 4.6, color: 0xc9d3d6 },
    { id: "kitchen-table", kind: "table", minX: 4.0, maxX: 5.6, minZ: -0.2, maxZ: 1.2, color: 0x7a5232 },
    // Back hall
    { id: "hall-shelf", kind: "dresser", minX: -1.9, maxX: -1.3, minZ: -6.6, maxZ: -5.4, color: 0x6b4528 },
    // Yard
    { id: "tree-1", kind: "tree", minX: -9.0, maxX: -8.0, minZ: 9.0, maxZ: 10.0, color: 0x4a3524 },
    { id: "tree-2", kind: "tree", minX: 8.5, maxX: 9.5, minZ: 10.5, maxZ: 11.5, color: 0x4a3524 },
    { id: "bush-1", kind: "bush", minX: -5.0, maxX: -3.8, minZ: 5.4, maxZ: 6.4, color: 0x2f4a2a },
    { id: "mailbox", kind: "box", minX: 1.8, maxX: 2.2, minZ: 14.8, maxZ: 15.2, color: 0x2d3b55 },
    // Guest bed in the study
    { id: "bed", kind: "bed", minX: -7.9, maxX: -6.0, minZ: -1.85, maxZ: 0.05, color: 0x3f6f8a },
    // 2nd Floor furniture
    { id: "up-bed", kind: "bed", minX: -7.8, maxX: -5.6, minZ: -2.6, maxZ: -0.2, color: 0x4b5f8a, level: 1 },
    { id: "up-dresser", kind: "dresser", minX: -3.2, maxX: -1.3, minZ: 3.8, maxZ: 4.8, color: 0x5a3a22, level: 1 },
    { id: "up-desk", kind: "table", minX: 5.5, maxX: 7.4, minZ: -1.2, maxZ: 0.4, color: 0x5a3a22, level: 1 },
    { id: "up-shelf", kind: "shelf", minX: 7.3, maxX: 7.9, minZ: -6.4, maxZ: -4.0, color: 0x4a3020, level: 1 },
    // Spooky decor: more lived-in furniture
    { id: "rug-living", kind: "rug", minX: -6.4, maxX: -3.4, minZ: 1.9, maxZ: 3.9, color: 0x4a2a3a, solid: false },
    { id: "armchair-living", kind: "armchair", minX: -7.8, maxX: -6.9, minZ: 2.6, maxZ: 3.5, color: 0x5a3a4a },
    { id: "floorlamp-living", kind: "floorlamp", minX: -7.8, maxX: -7.4, minZ: 4.45, maxZ: 4.85, color: 0x3a2c20 },
    { id: "clock-entry", kind: "clock", minX: -1.9, maxX: -1.35, minZ: 0.2, maxZ: 0.8, color: 0x3e2818 },
    { id: "rug-entry", kind: "rug", minX: -1.2, maxX: 1.2, minZ: 0.2, maxZ: 2.6, color: 0x3a2a2a, solid: false },
    { id: "chair-kitchen-1", kind: "chair", minX: 3.25, maxX: 3.8, minZ: -6.95, maxZ: -6.35, color: 0x7a5232 },
    { id: "island-kitchen", kind: "island", minX: 4.25, maxX: 5.25, minZ: 3.05, maxZ: 4.45, color: 0x6a5a4a },
    { id: "nightstand-study", kind: "nightstand", minX: -7.95, maxX: -7.45, minZ: -3.75, maxZ: -3.25, color: 0x5a3a22 },
    { id: "up-nightstand", kind: "nightstand", minX: -5.45, maxX: -4.95, minZ: -2.6, maxZ: -2.1, color: 0x5a3a22, level: 1 },
    { id: "up-armchair", kind: "armchair", minX: -7.8, maxX: -6.9, minZ: 0.4, maxZ: 1.3, color: 0x4a3a5a, level: 1 },
    { id: "up-rug", kind: "rug", minX: -6.8, maxX: -3.8, minZ: -0.2, maxZ: 2.4, color: 0x3a2a4a, solid: false, level: 1 },
    { id: "up-clock", kind: "clock", minX: 7.35, maxX: 7.9, minZ: -2.8, maxZ: -2.2, color: 0x3e2818, level: 1 },
    { id: "up-floorlamp", kind: "floorlamp", minX: 0.2, maxX: 0.6, minZ: 4.3, maxZ: 4.7, color: 0x3a2c20, level: 1 },
    { id: "up-chair-desk", kind: "chair", minX: 6.1, maxX: 6.7, minZ: -2.0, maxZ: -1.4, color: 0x5a3a22, level: 1 },
  ],

  lamps: [
    { x: -5.0, y: 2.5, z: 1.5, color: 0xffc98a, intensity: 18, distance: 9 },
    { x: -5.0, y: 2.5, z: -4.5, color: 0xffbe7a, intensity: 16, distance: 9 },
    { x: 0, y: 2.5, z: 1.5, color: 0xffd9a0, intensity: 16, distance: 8 },
    { x: 0, y: 2.5, z: -4.5, color: 0xffbe7a, intensity: 12, distance: 7 },
    { x: 5.0, y: 2.5, z: -1.0, color: 0xffd9a0, intensity: 20, distance: 11 },
    { x: 0, y: 2.6, z: 6.0, color: 0xffc070, intensity: 10, distance: 7 },
    // 2nd Floor lamps
    { x: -4.5, y: 5.5, z: -1.0, color: 0xffd9a0, intensity: 18, distance: 10, level: 1 },
    { x: 4.8, y: 5.5, z: -4.6, color: 0xffbe7a, intensity: 16, distance: 9, level: 1 },
  ],

  neighbors: [house2Neighbor],
  items: [
    // Basement Key on the kitchen counter.
    { id: "basement-key", kind: "key", x: 7.55, z: -4.0, y: 0.96, unlocks: "basement" },
  ],
  // Cartoon portrait on the entryway wall straight ahead of the front door,
  // just right of the archway into the back hall (wall face at z = -1.9).
  wallFrames: [
    {
      id: "portrait-entry",
      x: 1.4,
      y: 1.65,
      z: -1.895,
      rotY: 0,
      width: 0.75,
      height: 1.0,
      imageUrl: "./art/portrait-frame-2.jpg",
      frameColor: 0x5a3418,
    },
  ],
  easterEggs: [
    // Mysterious VHS tape tucked on the study desk.
    { id: "vhs-tape", kind: "vhs", name: "Mysterious VHS Tape", x: -4.75, z: -6.35, y: 0.78 },
  ],

  cabinets: [
    // Cupboard in the entryway.
    { id: "cabinet-entry", name: "Cabinet", minX: -1.8, maxX: -0.4, minZ: 4.3, maxZ: 4.95, face: "-z", color: 0x5a4636 },
    { id: "cabinet-up-hall", name: "Upstairs Cabinet", minX: 5.4, maxX: 7.0, minZ: 4.25, maxZ: 4.9, face: "-z", color: 0x5a3a22, level: 1 },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: 7.35, z: -0.5, y: 0.1, closetId: "closet-kitchen" },
    { id: "hide-bed", kind: "under-bed", x: -6.95, z: -0.9, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: -1.1, z: 4.62, y: 0.12, cabinetId: "cabinet-entry" },
    { id: "hide-up-bed", kind: "under-bed", x: -6.7, z: -1.4, y: 0.07, level: 1 },
    { id: "hide-up-closet", kind: "closet", x: -7.35, z: 3.0, y: 0.1, closetId: "closet-up-master", level: 1 },
    { id: "hide-up-cabinet", kind: "cabinet", x: 6.2, z: 4.57, y: 0.12, cabinetId: "cabinet-up-hall", level: 1 },
  ],
};

import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * House #3 neighbors.
 * "The Watcher" (navy coat) sees very far and patrols the front of the mansion.
 * "The Prowler" (dark crimson coat) patrols the back rooms.
 */
export const house3Watcher: NeighborConfig = {
  id: "watcher",
  name: "The Watcher",
  personality: "watcher",
  outfitColor: 0x1f2f5c, // navy coat
  patrolSpeed: 1.5,
  chaseSpeed: 3.8,
  visionRange: 14,
  crouchVisionRange: 8,
  visionHalfAngleDeg: 55,
  searchDurationSec: 6,
  catchRadius: 1.0,
  spawn: { x: 0, z: 1.0, yaw: Math.PI },
  waypointPauseSec: 1.2,
  patrolWaypoints: [
    { x: 0, z: 1.0 }, // grand hall
    { x: -3.0, z: 2.5 }, // grand hall -> dining doorway
    { x: -7.3, z: 2.6 }, // dining room
    { x: -7.5, z: -2.5 }, // dining room, back
    { x: -4.2, z: -2.0 }, // dining -> grand hall doorway
    { x: 0, z: -2.5 }, // grand hall, back
    { x: 6.5, z: -1.5 }, // grand hall, east side
    { x: 7.0, z: 2.5 }, // grand hall, front east
    { x: 0, z: 3.6 }, // grand hall, by the front door
    { x: 0, z: 6.0 }, // porch
    { x: 0, z: 2.5 }, // back inside
  ],
};

export const house3Prowler: NeighborConfig = {
  id: "prowler",
  name: "The Prowler",
  personality: "prowler",
  outfitColor: 0x6e1423, // dark crimson coat
  patrolSpeed: 2.0,
  chaseSpeed: 4.1,
  visionRange: 9,
  crouchVisionRange: 5,
  visionHalfAngleDeg: 50,
  searchDurationSec: 4.5,
  catchRadius: 1.0,
  spawn: { x: 0, z: -8.0, yaw: 0 },
  waypointPauseSec: 0.6,
  patrolWaypoints: [
    { x: 0, z: -8.0 }, // back study
    { x: -3.0, z: -7.5 }, // back study -> library doorway
    { x: -8.6, z: -8.6 }, // library
    { x: -8.0, z: -5.5 }, // library, front
    { x: -4.4, z: -7.4 }, // library side of the library -> back study doorway
    { x: -2.6, z: -7.4 }, // back study side of that doorway
    { x: 0, z: -9.5 }, // back study, back
    { x: 2.6, z: -7.4 }, // back study side of the back study -> kitchen doorway
    { x: 4.4, z: -7.4 }, // kitchen side of that doorway
    { x: 7.0, z: -8.0 }, // kitchen
    { x: 7.5, z: -5.5 }, // kitchen, front
    { x: 4.4, z: -7.4 }, // kitchen side of the kitchen -> back study doorway
    { x: 2.6, z: -7.4 }, // back study side of that doorway
  ],
};

/**
 * House #3: "88 Shadow Hill" (Hard).
 * Front yard, grand hall, dining room, library, back study, kitchen, three
 * hiding closets, the Basement Key, a locked basement door, and two Neighbors.
 *
 *        x=-11        x=-3.5   x=3.5          x=11
 *  z=-11  +-------------+---------+-------------+
 *         |   LIBRARY   |  BACK   |   KITCHEN   |
 *         |             |  STUDY  |             |
 *  z=-4   +---[door]----+-[door]--+---[door]----+
 *         |   DINING    |  GRAND HALL           |
 *         |   ROOM      |                       |
 *  z=4    +-------------+--[front]--+-----------+
 *         |             PORCH / YARD            |
 *  z=18   +-------------------------------------+
 */

const WALL = 0xa89a9a;
const FENCE = 0x4a4048;
const T = 0.2;

export const house3: HouseConfig = {
  id: "house3",
  name: "House #3",
  address: "88 Shadow Hill",
  difficulty: "Hard",
  stories: 2,
  roofStyle: "mansard",
  roofColor: 0x2a2430,
  tagline: "Two Neighbors: The Watcher sees far, The Prowler roams the back rooms.",
  bounds: { minX: -15, maxX: 15, minZ: -11, maxZ: 18 },
  spawn: { x: 0, z: 15, yaw: 0 },

  rooms: [
    { id: "yard", name: "Front Yard", minX: -15, maxX: 15, minZ: 4, maxZ: 18, floor: "grass" },
    { id: "porch", name: "Porch", minX: -3, maxX: 3, minZ: 4, maxZ: 6.2, floor: "porch" },
    { id: "hall", name: "Grand Hall", minX: -3.5, maxX: 11, minZ: -4, maxZ: 4, floor: "tile" },
    { id: "dining", name: "Dining Room", minX: -11, maxX: -3.5, minZ: -4, maxZ: 4, floor: "wood" },
    { id: "library", name: "Library", minX: -11, maxX: -3.5, minZ: -11, maxZ: -4, floor: "carpet" },
    { id: "study", name: "Back Study", minX: -3.5, maxX: 3.5, minZ: -11, maxZ: -4, floor: "wood" },
    { id: "kitchen", name: "Kitchen", minX: 3.5, maxX: 11, minZ: -11, maxZ: -4, floor: "tile" },
    // 2nd Floor (level 1)
    { id: "up-gallery", name: "Upper Gallery", minX: -3.5, maxX: 11, minZ: -11, maxZ: 4, floor: "wood", level: 1 },
    { id: "up-master", name: "Master Suite", minX: -11, maxX: -3.5, minZ: -4, maxZ: 4, floor: "carpet", level: 1 },
    { id: "up-attic", name: "Attic Archive", minX: -11, maxX: -3.5, minZ: -11, maxZ: -4, floor: "wood", level: 1 },
  ],

  stairs: [
    { id: "stairs-grand", minX: 9.2, maxX: 10.8, minZ: -3.6, maxZ: 1.2, ascend: "-z", steps: 14, color: 0x5c3a24 },
  ],

  walls: [
    { id: "ext-west", kind: "wall", minX: -11 - T, maxX: -11, minZ: -11 - T, maxZ: 4 + T, color: WALL },
    { id: "ext-east", kind: "wall", minX: 11, maxX: 11 + T, minZ: -11 - T, maxZ: 4 + T, color: WALL },
    // Back wall with the locked basement door gap (x -0.55 .. 0.55) in the back study
    { id: "ext-back-a", kind: "wall", minX: -11, maxX: -0.55, minZ: -11 - T, maxZ: -11, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: 0.55, maxX: 11, minZ: -11 - T, maxZ: -11, color: WALL },
    // Front wall with the front door gap (x -0.8 .. 0.8)
    { id: "ext-front-a", kind: "wall", minX: -11, maxX: -0.8, minZ: 4, maxZ: 4 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: 0.8, maxX: 11, minZ: 4, maxZ: 4 + T, color: WALL },

    // Wall between the back rooms and the front rooms (z = -4), three doorways
    { id: "int-mid-a", kind: "wall", minX: -11, maxX: -8.0, minZ: -4 - T / 2, maxZ: -4 + T / 2, color: WALL },
    { id: "int-mid-b", kind: "wall", minX: -6.6, maxX: -0.7, minZ: -4 - T / 2, maxZ: -4 + T / 2, color: WALL },
    { id: "int-mid-c", kind: "wall", minX: 0.7, maxX: 6.6, minZ: -4 - T / 2, maxZ: -4 + T / 2, color: WALL },
    { id: "int-mid-d", kind: "wall", minX: 8.0, maxX: 11, minZ: -4 - T / 2, maxZ: -4 + T / 2, color: WALL },

    // Dining room / grand hall wall (x = -3.5), doorway z -2.6 .. -1.3
    { id: "int-dining-a", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -4, maxZ: -2.6, color: WALL },
    { id: "int-dining-b", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -1.3, maxZ: 4, color: WALL },

    // Library / back study wall (x = -3.5), doorway z -8.2 .. -6.9
    { id: "int-lib-a", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -11, maxZ: -8.2, color: WALL },
    { id: "int-lib-b", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -6.9, maxZ: -4, color: WALL },

    // Back study / kitchen wall (x = 3.5), doorway z -8.2 .. -6.9
    { id: "int-kit-a", kind: "wall", minX: 3.5 - T / 2, maxX: 3.5 + T / 2, minZ: -11, maxZ: -8.2, color: WALL },
    { id: "int-kit-b", kind: "wall", minX: 3.5 - T / 2, maxX: 3.5 + T / 2, minZ: -6.9, maxZ: -4, color: WALL },

    // Yard fence with a gate gap at the front (x -1.4 .. 1.4)
    { id: "fence-west", kind: "fence", minX: -15, maxX: -14.85, minZ: 4, maxZ: 18, color: FENCE },
    { id: "fence-east", kind: "fence", minX: 14.85, maxX: 15, minZ: 4, maxZ: 18, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: -15, maxX: -1.4, minZ: 17.85, maxZ: 18, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: 1.4, maxX: 15, minZ: 17.85, maxZ: 18, color: FENCE },
    { id: "fence-back-w", kind: "fence", minX: -15, maxX: -11 - T, minZ: 4, maxZ: 4.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: 11 + T, maxX: 15, minZ: 4, maxZ: 4.15, color: FENCE },

    // Porch railings
    { id: "porch-rail-w", kind: "low", minX: -3, maxX: -2.9, minZ: 4.2, maxZ: 6.2, color: 0xd8d0c4 },
    { id: "porch-rail-e", kind: "low", minX: 2.9, maxX: 3, minZ: 4.2, maxZ: 6.2, color: 0xd8d0c4 },
    { id: "porch-rail-fa", kind: "low", minX: -3, maxX: -1.1, minZ: 6.1, maxZ: 6.2, color: 0xd8d0c4 },
    { id: "porch-rail-fb", kind: "low", minX: 1.1, maxX: 3, minZ: 6.1, maxZ: 6.2, color: 0xd8d0c4 },
    // Ground-floor stair guard along west & north edges
    { id: "stair-guard-w0", kind: "low", minX: 9.08, maxX: 9.2, minZ: -3.6, maxZ: 1.2, color: 0x5c3a24 },
    { id: "stair-guard-n0", kind: "low", minX: 9.08, maxX: 10.95, minZ: -3.72, maxZ: -3.6, color: 0x5c3a24 },

    // 2nd Floor exterior walls (real see-through windows)
    { id: "ext2-west", kind: "wall", minX: -11 - T, maxX: -11, minZ: -11 - T, maxZ: 4 + T, color: WALL, level: 1 },
    { id: "ext2-east", kind: "wall", minX: 11, maxX: 11 + T, minZ: -11 - T, maxZ: 4 + T, color: WALL, level: 1 },
    { id: "ext2-back", kind: "wall", minX: -11, maxX: 11, minZ: -11 - T, maxZ: -11, color: WALL, level: 1 },
    { id: "ext2-front", kind: "wall", minX: -11, maxX: 11, minZ: 4, maxZ: 4 + T, color: WALL, level: 1 },
    // 2nd Floor interior walls separating Master Suite & Attic Archive from Upper Gallery (x = -3.5)
    { id: "int2-west-a", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -11, maxZ: -8.2, color: WALL, level: 1 },
    { id: "int2-west-b", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -6.9, maxZ: -1.4, color: WALL, level: 1 },
    { id: "int2-west-c", kind: "wall", minX: -3.5 - T / 2, maxX: -3.5 + T / 2, minZ: -0.1, maxZ: 4, color: WALL, level: 1 },
    { id: "int2-mid-w", kind: "wall", minX: -11, maxX: -3.5, minZ: -4 - T / 2, maxZ: -4 + T / 2, color: WALL, level: 1 },
    // 2nd Floor stairwell guard railings (open north at z = -3.6)
    { id: "stair-rail-w1", kind: "low", minX: 9.08, maxX: 9.2, minZ: -3.6, maxZ: 1.2, color: 0x5c3a24, level: 1 },
    { id: "stair-rail-s1", kind: "low", minX: 9.08, maxX: 10.95, minZ: 1.2, maxZ: 1.32, color: 0x5c3a24, level: 1 },
  ],

  doors: [
    { id: "front", name: "Front Door", hinge: { x: -0.8, z: 4.1 }, axis: "+x", width: 1.6, swing: -1, locked: false, color: 0x3a2230 },
    { id: "dining-hall", name: "Dining Room Door", hinge: { x: -3.5, z: -2.6 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x5a3a2a },
    { id: "library-dining", name: "Library Door", hinge: { x: -8.0, z: -4 }, axis: "+x", width: 1.4, swing: -1, locked: false, color: 0x5a3a2a },
    { id: "study-hall", name: "Back Study Door", hinge: { x: -0.7, z: -4 }, axis: "+x", width: 1.4, swing: 1, locked: false, color: 0x5a3a2a },
    { id: "kitchen-hall", name: "Kitchen Door", hinge: { x: 6.6, z: -4 }, axis: "+x", width: 1.4, swing: -1, locked: false, color: 0x5a3a2a },
    { id: "library-study", name: "Library Door", hinge: { x: -3.5, z: -8.2 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x5a3a2a },
    { id: "study-kitchen", name: "Kitchen Door", hinge: { x: 3.5, z: -8.2 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x5a3a2a },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: -0.55, z: -11.1 },
      axis: "+x",
      width: 1.1,
      swing: 1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the key)",
      color: 0x2d3a2d,
    },
      { id: "up-master-door", name: "Master Suite Door", hinge: { x: -3.5, z: -1.4 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x6b4528, level: 1 },
    { id: "up-attic-door", name: "Attic Archive Door", hinge: { x: -3.5, z: -8.2 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x6b4528, level: 1 },
  ],

  closets: [
    {
      id: "closet-dining",
      name: "Closet",
      minX: -10.95, maxX: -9.75, minZ: 1.6, maxZ: 3.6,
      inside: { x: -10.35, z: 2.6 },
      exit: { x: -9.2, z: 2.6 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-library",
      name: "Closet",
      minX: -10.95, maxX: -9.75, minZ: -7.0, maxZ: -5.0,
      inside: { x: -10.35, z: -6.0 },
      exit: { x: -9.2, z: -6.0 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-kitchen",
      name: "Closet",
      minX: 9.75, maxX: 10.95, minZ: -10.6, maxZ: -8.6,
      inside: { x: 10.35, z: -9.6 },
      exit: { x: 9.2, z: -9.6 },
      hiddenYaw: Math.PI / 2,
    },
    {
      id: "closet-up-master",
      name: "Upstairs Closet",
      minX: -10.95, maxX: -9.75, minZ: 1.0, maxZ: 3.0,
      inside: { x: -10.35, z: 2.0 },
      exit: { x: -9.15, z: 2.0 },
      hiddenYaw: -Math.PI / 2,
      level: 1,
    },
  ],

  furniture: [
    // Grand hall
    { id: "hall-table", kind: "table", minX: 2.8, maxX: 4.6, minZ: 1.8, maxZ: 3.0, color: 0x5a3a22 },
    { id: "hall-sofa", kind: "sofa", minX: 2.6, maxX: 4.8, minZ: -3.5, maxZ: -2.7, color: 0x5a2a3a },
    { id: "hall-plant", kind: "bush", minX: -3.2, maxX: -2.5, minZ: 3.0, maxZ: 3.7, color: 0x2f4a2a },
    // Dining room
    { id: "dining-table", kind: "table", minX: -8.4, maxX: -6.2, minZ: -1.2, maxZ: 1.6, color: 0x5a3a22 },
    { id: "dining-chair-1", kind: "chair", minX: -9.1, maxX: -8.6, minZ: -0.6, maxZ: 0.0, color: 0x5a3a22 },
    { id: "dining-chair-2", kind: "chair", minX: -6.0, maxX: -5.5, minZ: -0.6, maxZ: 0.0, color: 0x5a3a22 },
    { id: "dining-cabinet", kind: "dresser", minX: -7.6, maxX: -5.6, minZ: 3.3, maxZ: 3.9, color: 0x4a3020 },
    // Library
    { id: "lib-shelf-1", kind: "shelf", minX: -8.8, maxX: -6.0, minZ: -10.9, maxZ: -10.4, color: 0x3e2818 },
    { id: "lib-shelf-2", kind: "shelf", minX: -3.2, maxX: -2.7, minZ: -10.6, maxZ: -8.6, color: 0x3e2818 },
    { id: "lib-table", kind: "table", minX: -7.6, maxX: -6.0, minZ: -8.2, maxZ: -6.8, color: 0x5a3a22 },
    { id: "lib-chair", kind: "chair", minX: -7.1, maxX: -6.5, minZ: -6.5, maxZ: -5.9, color: 0x5a3a22 },
    // Back study
    { id: "study-desk", kind: "table", minX: -1.0, maxX: 1.0, minZ: -6.6, maxZ: -5.7, color: 0x4a3020 },
    { id: "study-shelf", kind: "shelf", minX: 1.8, maxX: 3.3, minZ: -10.9, maxZ: -10.4, color: 0x3e2818 },
    // Kitchen
    { id: "counter-back", kind: "counter", minX: 4.0, maxX: 8.6, minZ: -10.9, maxZ: -10.1, color: 0xd8d2c4 },
    { id: "fridge", kind: "fridge", minX: 8.8, maxX: 9.7, minZ: -10.9, maxZ: -10.0, color: 0xc9d3d6 },
    { id: "kitchen-table", kind: "table", minX: 5.4, maxX: 7.0, minZ: -7.2, maxZ: -5.8, color: 0x7a5232 },
    // Yard
    { id: "tree-1", kind: "tree", minX: -11.0, maxX: -10.0, minZ: 10.0, maxZ: 11.0, color: 0x3a2a1c },
    { id: "tree-2", kind: "tree", minX: 10.0, maxX: 11.0, minZ: 12.0, maxZ: 13.0, color: 0x3a2a1c },
    { id: "bush-1", kind: "bush", minX: -6.0, maxX: -4.8, minZ: 4.5, maxZ: 5.5, color: 0x243a22 },
    { id: "bush-2", kind: "bush", minX: 4.8, maxX: 6.0, minZ: 4.5, maxZ: 5.5, color: 0x243a22 },
    { id: "mailbox", kind: "box", minX: 2.0, maxX: 2.4, minZ: 16.8, maxZ: 17.2, color: 0x2d3b55 },
    // Guest bed in the library
    { id: "bed", kind: "bed", minX: -6.0, maxX: -3.9, minZ: -10.6, maxZ: -8.0, color: 0x5a2a3a },
    // 2nd Floor furniture
    { id: "up-bed", kind: "bed", minX: -10.6, maxX: -8.2, minZ: -3.4, maxZ: -1.0, color: 0x6a2c44, level: 1 },
    { id: "up-attic-shelf", kind: "shelf", minX: -10.8, maxX: -10.2, minZ: -10.4, maxZ: -6.8, color: 0x3e2818, level: 1 },
    { id: "up-gallery-table", kind: "table", minX: 1.5, maxX: 4.0, minZ: -8.5, maxZ: -7.0, color: 0x5a3a22, level: 1 },
    { id: "up-gallery-sofa", kind: "sofa", minX: -2.2, maxX: 0.4, minZ: 2.8, maxZ: 3.7, color: 0x4b3446, level: 1 },
    // Spooky decor: more lived-in furniture
    { id: "rug-hall", kind: "rug", minX: -1.5, maxX: 2.0, minZ: -1.5, maxZ: 2.5, color: 0x4a1e2a, solid: false },
    { id: "clock-hall", kind: "clock", minX: -3.3, maxX: -2.75, minZ: 0.2, maxZ: 0.8, color: 0x2e1d12 },
    { id: "armchair-dining", kind: "armchair", minX: -10.95, maxX: -10.05, minZ: -1.75, maxZ: -0.85, color: 0x3a2a4a },
    { id: "floorlamp-hall", kind: "floorlamp", minX: 6.6, maxX: 7.0, minZ: 3.4, maxZ: 3.8, color: 0x3a2c20 },
    { id: "dining-chair-3", kind: "chair", minX: -7.6, maxX: -7.0, minZ: -1.95, maxZ: -1.4, color: 0x5a3a22 },
    { id: "rug-dining", kind: "rug", minX: -9.4, maxX: -5.2, minZ: -2.2, maxZ: 2.6, color: 0x3a2230, solid: false },
    { id: "clock-library", kind: "clock", minX: -10.9, maxX: -10.35, minZ: -10.8, maxZ: -10.2, color: 0x2e1d12 },
    { id: "armchair-study", kind: "armchair", minX: -3.2, maxX: -2.3, minZ: -5.6, maxZ: -4.7, color: 0x4a2a3a },
    { id: "chair-kitchen-1", kind: "chair", minX: 4.6, maxX: 5.2, minZ: -6.8, maxZ: -6.2, color: 0x7a5232 },
    { id: "island-kitchen", kind: "island", minX: 8.6, maxX: 9.6, minZ: -7.6, maxZ: -6.2, color: 0x6a5a4a },
    { id: "up-nightstand", kind: "nightstand", minX: -8.05, maxX: -7.55, minZ: -3.4, maxZ: -2.9, color: 0x5a3a22, level: 1 },
    { id: "up-dresser", kind: "dresser", minX: -7.6, maxX: -6.0, minZ: 3.3, maxZ: 3.9, color: 0x4a3020, level: 1 },
    { id: "up-rug-master", kind: "rug", minX: -8.0, maxX: -5.2, minZ: -2.5, maxZ: 1.5, color: 0x3a2230, solid: false, level: 1 },
    { id: "up-armchair-gallery", kind: "armchair", minX: 5.2, maxX: 6.1, minZ: 2.9, maxZ: 3.8, color: 0x3a2a4a, level: 1 },
    { id: "up-clock-gallery", kind: "clock", minX: 10.3, maxX: 10.85, minZ: -10.8, maxZ: -10.2, color: 0x2e1d12, level: 1 },
    { id: "up-floorlamp-attic", kind: "floorlamp", minX: -4.3, maxX: -3.9, minZ: -10.7, maxZ: -10.3, color: 0x3a2c20, level: 1 },
    { id: "up-shelf-gallery", kind: "shelf", minX: 1.0, maxX: 2.8, minZ: -10.9, maxZ: -10.4, color: 0x3e2818, level: 1 },
  ],

  lamps: [
    { x: 0, y: 2.6, z: 0, color: 0xffd9a0, intensity: 26, distance: 13 },
    { x: 7.5, y: 2.5, z: 1.0, color: 0xffc98a, intensity: 16, distance: 9 },
    { x: -7.2, y: 2.5, z: 0, color: 0xffc98a, intensity: 20, distance: 10 },
    { x: -7.2, y: 2.5, z: -7.5, color: 0xffbe7a, intensity: 18, distance: 10 },
    { x: 0, y: 2.5, z: -7.5, color: 0xffbe7a, intensity: 16, distance: 9 },
    { x: 7.2, y: 2.5, z: -7.5, color: 0xffd9a0, intensity: 18, distance: 10 },
    { x: 0, y: 2.6, z: 5.4, color: 0xffc070, intensity: 10, distance: 7 },
    // 2nd Floor lamps
    { x: 4.0, y: 5.5, z: -4.0, color: 0xffd9a0, intensity: 22, distance: 12, level: 1 },
    { x: -7.2, y: 5.5, z: 0.0, color: 0xffbe7a, intensity: 16, distance: 9, level: 1 },
  ],

  neighbors: [house3Watcher, house3Prowler],
  items: [
    // Basement Key on the dining table.
    { id: "basement-key", kind: "key", x: -7.3, z: 0.2, y: 0.78, unlocks: "basement" },
  ],
  // Cartoon portrait on the grand hall's back wall, straight ahead of the front
  // door, just right of the Back Study door (wall face at z = -3.9).
  wallFrames: [
    {
      id: "portrait-hall",
      x: 1.6,
      y: 1.65,
      z: -3.895,
      rotY: 0,
      width: 0.75,
      height: 1.0,
      imageUrl: "./art/portrait-frame-3.jpg",
      frameColor: 0x5a3418,
    },
  ],

  easterEggs: [
    // Framed nod to Gravewatch, hanging in the library.
    { id: "gravewatch-photo", kind: "photo", name: "Gravewatch Photo", x: -7.4, z: -10.3, y: 1.55 },
  ],

  cabinets: [
    // Cupboard in the grand hall.
    { id: "cabinet-hall", name: "Cabinet", minX: 8.8, maxX: 10.4, minZ: 3.25, maxZ: 3.9, face: "-z", color: 0x4a3020 },
    { id: "cabinet-up-gallery", name: "Upstairs Cabinet", minX: 4.8, maxX: 6.4, minZ: -10.85, maxZ: -10.2, face: "+z", color: 0x4a3020, level: 1 },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: -10.35, z: -6.0, y: 0.1, closetId: "closet-library" },
    { id: "hide-bed", kind: "under-bed", x: -4.95, z: -9.3, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: 9.6, z: 3.57, y: 0.12, cabinetId: "cabinet-hall" },
    { id: "hide-up-bed", kind: "under-bed", x: -9.4, z: -2.2, y: 0.07, level: 1 },
    { id: "hide-up-closet", kind: "closet", x: -10.35, z: 2.0, y: 0.1, closetId: "closet-up-master", level: 1 },
    { id: "hide-up-cabinet", kind: "cabinet", x: 5.6, z: -10.52, y: 0.12, cabinetId: "cabinet-up-gallery", level: 1 },
  ],
};

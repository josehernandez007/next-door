import type { HouseConfig } from "./types";
import type { NeighborConfig } from "../neighbors/types";

/**
 * House #6 ground-floor neighbor: Colonel Mustardseed patrols the foyer,
 * drawing room, conservatory, scullery, vault study, and front porch.
 */
export const house6Host: NeighborConfig = {
  id: "host",
  name: "Colonel Mustardseed",
  personality: "host",
  outfitColor: 0xc9a227, // mustard coat
  patrolSpeed: 1.55,
  chaseSpeed: 3.8,
  visionRange: 13.5,
  crouchVisionRange: 7.5,
  visionHalfAngleDeg: 55,
  searchDurationSec: 6,
  catchRadius: 1.0,
  level: 0,
  spawn: { x: -0.5, z: 1.5, yaw: Math.PI },
  waypointPauseSec: 1.1,
  patrolWaypoints: [
    { x: -0.5, z: 1.5 }, // foyer
    { x: -3.0, z: 1.8 }, // foyer -> drawing room
    { x: -6.2, z: 1.8 }, // drawing room
    { x: -6.2, z: -2.0 }, // drawing -> scullery
    { x: -5.8, z: -5.2 }, // scullery
    { x: -2.0, z: -5.2 }, // scullery -> vault study
    { x: 3.0, z: -5.2 }, // vault study
    { x: 5.8, z: -2.0 }, // vault study -> conservatory
    { x: 4.0, z: 3.2 }, // conservatory (clear of the table, chair, and swung-open door)
    { x: 0.0, z: 3.8 }, // foyer front
    { x: 0.0, z: 6.0 }, // porch
    { x: -0.5, z: 3.2 }, // back inside
  ],
};

/**
 * House #6 2nd-floor neighbor: The Butler patrols the upstairs gallery,
 * master suite, and trophy study on floor 1!
 */
export const house6Butler: NeighborConfig = {
  id: "butler",
  name: "The Butler",
  personality: "butler",
  outfitColor: 0x2b2d38, // dark butler suit
  patrolSpeed: 1.8,
  chaseSpeed: 3.85,
  visionRange: 10.5,
  crouchVisionRange: 6,
  visionHalfAngleDeg: 52,
  searchDurationSec: 6,
  catchRadius: 1.0,
  level: 1,
  spawn: { x: -1.0, z: -5.0, yaw: 0 },
  waypointPauseSec: 0.9,
  patrolWaypoints: [
    { x: -1.0, z: -5.0 }, // upstairs gallery north
    { x: -3.0, z: -4.8 }, // gallery -> west suite doorway
    { x: -6.0, z: -4.5 }, // west master suite
    { x: -6.0, z: 1.0 }, // west suite front
    { x: -3.0, z: 1.0 }, // back to gallery
    { x: -1.0, z: 1.0 }, // gallery south
    { x: -1.0, z: -5.0 }, // gallery north
    { x: 3.0, z: -4.8 }, // gallery -> east trophy room doorway
    { x: 6.0, z: -4.5 }, // trophy room north
    { x: 6.0, z: 1.2 }, // trophy room front
    { x: 3.0, z: -4.8 }, // return to gallery
  ],
};

/**
 * House #6: "120 Hollow Oak Drive" (2-story Victorian Twin-Wing Estate, across Maple Street).
 * Completely distinct 19m x 14m footprint with gambrel roof, center foyer staircase,
 * 5 ground-floor rooms, 3 upstairs rooms, and a floor-1 patrolling Butler!
 */
const WALL = 0x9c8882; // dusty taupe-burgundy Victorian plaster
const FENCE = 0x3e3230;
const T = 0.2;

export const house6: HouseConfig = {
  id: "house6",
  name: "House #6",
  address: "120 Hollow Oak Drive",
  difficulty: "Hard",
  tagline: "A 2-story Victorian estate. Colonel Mustardseed guards downstairs; The Butler roams upstairs.",
  side: "south",
  stories: 2,
  roofStyle: "gambrel",
  roofColor: 0x2c1e1c,
  bounds: { minX: -13.5, maxX: 13.5, minZ: -9, maxZ: 17 },
  spawn: { x: 0, z: 14, yaw: 0 },

  rooms: [
    { id: "yard", name: "Front Yard", minX: -13.5, maxX: 13.5, minZ: 5, maxZ: 17, floor: "grass" },
    { id: "porch", name: "Porch", minX: -3.5, maxX: 3.5, minZ: 5, maxZ: 7, floor: "porch" },
    // Ground floor (level 0)
    { id: "foyer", name: "Grand Foyer", minX: -3, maxX: 3, minZ: -2, maxZ: 5, floor: "tile" },
    { id: "drawing", name: "Drawing Room", minX: -9.5, maxX: -3, minZ: -2, maxZ: 5, floor: "wood" },
    { id: "conservatory", name: "Conservatory", minX: 3, maxX: 9.5, minZ: -2, maxZ: 5, floor: "wood" },
    { id: "scullery", name: "Scullery Kitchen", minX: -9.5, maxX: -2, minZ: -9, maxZ: -2, floor: "tile" },
    { id: "vault-study", name: "Vault Study", minX: -2, maxX: 9.5, minZ: -9, maxZ: -2, floor: "carpet" },
    // 2nd Floor (level 1)
    { id: "up-gallery", name: "Upstairs Gallery", minX: -3, maxX: 3, minZ: -9, maxZ: 5, floor: "wood", level: 1 },
    { id: "up-suite", name: "Upstairs Master Suite", minX: -9.5, maxX: -3, minZ: -9, maxZ: 5, floor: "carpet", level: 1 },
    { id: "up-trophy", name: "Trophy Study", minX: 3, maxX: 9.5, minZ: -9, maxZ: 5, floor: "wood", level: 1 },
  ],

  stairs: [
    { id: "stairs-foyer", minX: 1.15, maxX: 2.75, minZ: -1.8, maxZ: 2.8, ascend: "-z", steps: 14, color: 0x5c3624 },
  ],

  walls: [
    // Ground floor exterior walls (19m x 14m: x -9.5..9.5, z -9..5)
    { id: "ext-west", kind: "wall", minX: -9.5 - T, maxX: -9.5, minZ: -9 - T, maxZ: 5 + T, color: WALL },
    { id: "ext-east", kind: "wall", minX: 9.5, maxX: 9.5 + T, minZ: -9 - T, maxZ: 5 + T, color: WALL },
    // Back wall with locked basement door gap (x 3.0 .. 4.1) in the Vault Study
    { id: "ext-back-a", kind: "wall", minX: -9.5, maxX: 3.0, minZ: -9 - T, maxZ: -9, color: WALL },
    { id: "ext-back-b", kind: "wall", minX: 4.1, maxX: 9.5, minZ: -9 - T, maxZ: -9, color: WALL },
    // Front wall with front door gap (x -0.75 .. 0.75)
    { id: "ext-front-a", kind: "wall", minX: -9.5, maxX: -0.75, minZ: 5, maxZ: 5 + T, color: WALL },
    { id: "ext-front-b", kind: "wall", minX: 0.75, maxX: 9.5, minZ: 5, maxZ: 5 + T, color: WALL },

    // Mid-house east-west wall (z = -2): doorways at x -6.9..-5.6 and x 5.1..6.4
    { id: "int-mid-a", kind: "wall", minX: -9.5, maxX: -6.9, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },
    { id: "int-mid-b", kind: "wall", minX: -5.6, maxX: 5.1, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },
    { id: "int-mid-c", kind: "wall", minX: 6.4, maxX: 9.5, minZ: -2 - T / 2, maxZ: -2 + T / 2, color: WALL },

    // Foyer west wall (x = -3), doorway z 1.1..2.4
    { id: "int-fw-a", kind: "wall", minX: -3 - T / 2, maxX: -3 + T / 2, minZ: -2, maxZ: 1.1, color: WALL },
    { id: "int-fw-b", kind: "wall", minX: -3 - T / 2, maxX: -3 + T / 2, minZ: 2.4, maxZ: 5, color: WALL },

    // Foyer east wall (x = 3), doorway z 3.2..4.5 (front of stairs!)
    { id: "int-fe-a", kind: "wall", minX: 3 - T / 2, maxX: 3 + T / 2, minZ: -2, maxZ: 3.2, color: WALL },
    { id: "int-fe-b", kind: "wall", minX: 3 - T / 2, maxX: 3 + T / 2, minZ: 4.5, maxZ: 5, color: WALL },

    // Back rooms divider (x = -2), doorway z -5.9..-4.6
    { id: "int-back-a", kind: "wall", minX: -2 - T / 2, maxX: -2 + T / 2, minZ: -9, maxZ: -5.9, color: WALL },
    { id: "int-back-b", kind: "wall", minX: -2 - T / 2, maxX: -2 + T / 2, minZ: -4.6, maxZ: -2, color: WALL },

    // Ground-floor stair west guard rail (east side is int-fe-a, north is int-mid-b)
    { id: "stair-guard-w0", kind: "low", minX: 1.03, maxX: 1.15, minZ: -1.8, maxZ: 2.8, color: 0x5c3624 },

    // 2nd Floor exterior walls (real see-through windows!)
    { id: "ext2-west", kind: "wall", minX: -9.5 - T, maxX: -9.5, minZ: -9 - T, maxZ: 5 + T, color: WALL, level: 1 },
    { id: "ext2-east", kind: "wall", minX: 9.5, maxX: 9.5 + T, minZ: -9 - T, maxZ: 5 + T, color: WALL, level: 1 },
    { id: "ext2-back", kind: "wall", minX: -9.5, maxX: 9.5, minZ: -9 - T, maxZ: -9, color: WALL, level: 1 },
    { id: "ext2-front", kind: "wall", minX: -9.5, maxX: 9.5, minZ: 5, maxZ: 5 + T, color: WALL, level: 1 },

    // 2nd Floor gallery west wall (x = -3), two doorways: z -5.5..-4.2 and z 0.3..1.6
    { id: "int2-w-a", kind: "wall", minX: -3 - T / 2, maxX: -3 + T / 2, minZ: -9, maxZ: -5.5, color: WALL, level: 1 },
    { id: "int2-w-b", kind: "wall", minX: -3 - T / 2, maxX: -3 + T / 2, minZ: -4.2, maxZ: 0.3, color: WALL, level: 1 },
    { id: "int2-w-c", kind: "wall", minX: -3 - T / 2, maxX: -3 + T / 2, minZ: 1.6, maxZ: 5, color: WALL, level: 1 },

    // 2nd Floor gallery east wall (x = 3), doorway z -5.5..-4.2
    { id: "int2-e-a", kind: "wall", minX: 3 - T / 2, maxX: 3 + T / 2, minZ: -9, maxZ: -5.5, color: WALL, level: 1 },
    { id: "int2-e-b", kind: "wall", minX: 3 - T / 2, maxX: 3 + T / 2, minZ: -4.2, maxZ: 5, color: WALL, level: 1 },

    // 2nd Floor stairwell guard railings (open north at z = -1.8)
    { id: "stair-rail-w1", kind: "low", minX: 1.03, maxX: 1.15, minZ: -1.8, maxZ: 2.8, color: 0x5c3624, level: 1 },
    { id: "stair-rail-s1", kind: "low", minX: 1.03, maxX: 2.88, minZ: 2.8, maxZ: 2.92, color: 0x5c3624, level: 1 },

    // Yard fence
    { id: "fence-west", kind: "fence", minX: -13.5, maxX: -13.35, minZ: 5, maxZ: 17, color: FENCE },
    { id: "fence-east", kind: "fence", minX: 13.35, maxX: 13.5, minZ: 5, maxZ: 17, color: FENCE },
    { id: "fence-front-a", kind: "fence", minX: -13.5, maxX: -1.2, minZ: 16.85, maxZ: 17, color: FENCE },
    { id: "fence-front-b", kind: "fence", minX: 1.2, maxX: 13.5, minZ: 16.85, maxZ: 17, color: FENCE },
    { id: "fence-back-w", kind: "fence", minX: -13.5, maxX: -9.5 - T, minZ: 5, maxZ: 5.15, color: FENCE },
    { id: "fence-back-e", kind: "fence", minX: 9.5 + T, maxX: 13.5, minZ: 5, maxZ: 5.15, color: FENCE },

    // Porch railings
    { id: "porch-rail-w", kind: "low", minX: -3.5, maxX: -3.4, minZ: 5.2, maxZ: 7.0, color: 0xc2b6ae },
    { id: "porch-rail-e", kind: "low", minX: 3.4, maxX: 3.5, minZ: 5.2, maxZ: 7.0, color: 0xc2b6ae },
    { id: "porch-rail-fa", kind: "low", minX: -3.5, maxX: -1.1, minZ: 6.9, maxZ: 7.0, color: 0xc2b6ae },
    { id: "porch-rail-fb", kind: "low", minX: 1.1, maxX: 3.5, minZ: 6.9, maxZ: 7.0, color: 0xc2b6ae },
  ],

  doors: [
    // Ground floor doors
    { id: "front", name: "Front Door", hinge: { x: -0.75, z: 5.1 }, axis: "+x", width: 1.5, swing: -1, locked: false, color: 0x3b2420 },
    { id: "foyer-drawing", name: "Drawing Room Door", hinge: { x: -3, z: 1.1 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x6b4528 },
    { id: "foyer-cons", name: "Conservatory Door", hinge: { x: 3, z: 3.2 }, axis: "+z", width: 1.3, swing: -1, locked: false, color: 0x6b4528 },
    { id: "draw-scull", name: "Scullery Door", hinge: { x: -6.9, z: -2 }, axis: "+x", width: 1.3, swing: 1, locked: false, color: 0x6b4528 },
    { id: "cons-vault", name: "Vault Study Door", hinge: { x: 5.1, z: -2 }, axis: "+x", width: 1.3, swing: 1, locked: false, color: 0x6b4528 },
    { id: "scull-vault", name: "Study Door", hinge: { x: -2, z: -5.9 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x6b4528 },
    {
      id: "basement",
      name: "Basement Door",
      hinge: { x: 3.0, z: -9.1 },
      axis: "+x",
      width: 1.1,
      swing: 1,
      locked: true,
      lockedPrompt: "Basement Door — Locked (Find the Basement Key)",
      color: 0x2e2228,
    },
    // 2nd floor doors
    { id: "up-suite-n", name: "Master Suite Door", hinge: { x: -3, z: -5.5 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x6b4528, level: 1 },
    { id: "up-suite-s", name: "Master Suite Door", hinge: { x: -3, z: 0.3 }, axis: "+z", width: 1.3, swing: 1, locked: false, color: 0x6b4528, level: 1 },
    { id: "up-trophy-door", name: "Trophy Study Door", hinge: { x: 3, z: -5.5 }, axis: "+z", width: 1.3, swing: -1, locked: false, color: 0x6b4528, level: 1 },
  ],

  closets: [
    {
      id: "closet-drawing",
      name: "Drawing Closet",
      minX: -9.45, maxX: -8.25, minZ: 1.5, maxZ: 3.5,
      inside: { x: -8.85, z: 2.5 },
      exit: { x: -7.65, z: 2.5 },
      hiddenYaw: -Math.PI / 2,
    },
    {
      id: "closet-up-suite",
      name: "Upstairs Wardrobe",
      minX: -9.45, maxX: -8.25, minZ: 2.2, maxZ: 4.2,
      inside: { x: -8.85, z: 3.2 },
      exit: { x: -7.65, z: 3.2 },
      hiddenYaw: -Math.PI / 2,
      level: 1,
    },
  ],

  furniture: [
    // Ground floor
    { id: "draw-sofa", kind: "sofa", minX: -7.5, maxX: -4.4, minZ: 3.9, maxZ: 4.8, color: 0x5c2e38 },
    { id: "draw-shelf", kind: "shelf", minX: -9.4, maxX: -8.8, minZ: -1.6, maxZ: 0.6, color: 0x3e2818 },
    { id: "cons-table", kind: "table", minX: 4.4, maxX: 7.4, minZ: 0.0, maxZ: 1.4, color: 0x5a3a22 },
    { id: "cons-chair", kind: "chair", minX: 5.5, maxX: 6.2, minZ: 1.8, maxZ: 2.4, color: 0x5a3a22 },
    { id: "scull-counter", kind: "counter", minX: -9.4, maxX: -5.0, minZ: -8.9, maxZ: -8.0, color: 0xd8d2c4 },
    { id: "scull-fridge", kind: "fridge", minX: -4.8, maxX: -3.8, minZ: -8.9, maxZ: -7.9, color: 0xc9d3d6 },
    { id: "vault-desk", kind: "table", minX: 0.0, maxX: 2.0, minZ: -8.6, maxZ: -7.6, color: 0x4a3020 },
    { id: "bed", kind: "bed", minX: 6.6, maxX: 9.0, minZ: -8.6, maxZ: -6.0, color: 0x6b2f3e },
    // 2nd floor
    { id: "up-bed", kind: "bed", minX: -9.2, maxX: -6.8, minZ: -8.4, maxZ: -5.8, color: 0x5c2a42, level: 1 },
    { id: "up-dresser", kind: "dresser", minX: -5.2, maxX: -3.5, minZ: 3.9, maxZ: 4.8, color: 0x4a3020, level: 1 },
    { id: "up-trophy-table", kind: "table", minX: 5.2, maxX: 7.6, minZ: -1.8, maxZ: -0.4, color: 0x5a3a22, level: 1 },
    { id: "up-trophy-shelf", kind: "shelf", minX: 8.8, maxX: 9.4, minZ: -8.4, maxZ: -5.2, color: 0x3e2818, level: 1 },
    // Yard
    { id: "tree-w", kind: "tree", minX: -11.0, maxX: -10.0, minZ: 10.5, maxZ: 11.5, color: 0x3a2a1c },
    { id: "tree-e", kind: "tree", minX: 10.0, maxX: 11.0, minZ: 11.5, maxZ: 12.5, color: 0x3a2a1c },
    { id: "bush-1", kind: "bush", minX: -6.0, maxX: -4.8, minZ: 5.6, maxZ: 6.6, color: 0x243a22 },
    { id: "mailbox", kind: "box", minX: 2.2, maxX: 2.6, minZ: 15.8, maxZ: 16.2, color: 0x3e3230 },
    // Spooky decor: more lived-in furniture
    { id: "rug-foyer", kind: "rug", minX: -2.4, maxX: 0.8, minZ: 0.2, maxZ: 3.6, color: 0x4a1e2a, solid: false },
    { id: "clock-foyer", kind: "clock", minX: -2.9, maxX: -2.35, minZ: -1.9, maxZ: -1.3, color: 0x2e1d12 },
    { id: "armchair-drawing", kind: "armchair", minX: -9.3, maxX: -8.4, minZ: 3.9, maxZ: 4.8, color: 0x4a2a3a },
    { id: "draw-table", kind: "table", minX: -6.25, maxX: -5.05, minZ: 2.45, maxZ: 3.45, color: 0x5a3a22 },
    { id: "rug-drawing", kind: "rug", minX: -7.4, maxX: -4.4, minZ: -0.2, maxZ: 2.4, color: 0x3a2230, solid: false },
    { id: "floorlamp-drawing", kind: "floorlamp", minX: -3.8, maxX: -3.4, minZ: 4.3, maxZ: 4.7, color: 0x3a2c20 },
    { id: "rug-conservatory", kind: "rug", minX: 4.2, maxX: 7.6, minZ: -1.6, maxZ: 0.0, color: 0x2a3a2a, solid: false },
    { id: "plant-conservatory", kind: "bush", minX: 8.7, maxX: 9.3, minZ: -1.8, maxZ: -1.2, color: 0x2f4a2a },
    { id: "armchair-conservatory", kind: "armchair", minX: 8.4, maxX: 9.3, minZ: 2.2, maxZ: 3.1, color: 0x3a4a3a },
    { id: "scull-table", kind: "table", minX: -8.8, maxX: -7.4, minZ: -6.4, maxZ: -5.2, color: 0x6a5a4a },
    { id: "nightstand-vault", kind: "nightstand", minX: 5.95, maxX: 6.45, minZ: -8.6, maxZ: -8.1, color: 0x4a3020 },
    { id: "clock-vault", kind: "clock", minX: -1.8, maxX: -1.25, minZ: -8.9, maxZ: -8.3, color: 0x2e1d12 },
    { id: "up-nightstand", kind: "nightstand", minX: -6.65, maxX: -6.15, minZ: -8.4, maxZ: -7.9, color: 0x4a3020, level: 1 },
    { id: "up-armchair-suite", kind: "armchair", minX: -9.3, maxX: -8.4, minZ: -3.6, maxZ: -2.7, color: 0x4a2a3a, level: 1 },
    { id: "up-rug-suite", kind: "rug", minX: -7.6, maxX: -4.6, minZ: -4.0, maxZ: -0.6, color: 0x3a2230, solid: false, level: 1 },
    { id: "up-clock-gallery", kind: "clock", minX: -2.9, maxX: -2.35, minZ: -8.9, maxZ: -8.3, color: 0x2e1d12, level: 1 },
    { id: "up-floorlamp-gallery", kind: "floorlamp", minX: 2.3, maxX: 2.7, minZ: 4.3, maxZ: 4.7, color: 0x3a2c20, level: 1 },
    { id: "up-armchair-trophy", kind: "armchair", minX: 8.4, maxX: 9.3, minZ: 1.6, maxZ: 2.5, color: 0x3a3a4a, level: 1 },
    { id: "up-rug-trophy", kind: "rug", minX: 4.6, maxX: 8.0, minZ: -4.6, maxZ: -2.2, color: 0x2a2a3a, solid: false, level: 1 },
  ],

  lamps: [
    { x: 0.0, y: 2.6, z: 1.5, color: 0xffd9a0, intensity: 22, distance: 12 },
    { x: -6.2, y: 2.5, z: 1.5, color: 0xffc98a, intensity: 18, distance: 10 },
    { x: 6.2, y: 2.5, z: 1.5, color: 0xffc98a, intensity: 18, distance: 10 },
    { x: -5.8, y: 2.5, z: -5.5, color: 0xffbe7a, intensity: 16, distance: 9 },
    { x: 3.5, y: 2.5, z: -5.5, color: 0xffbe7a, intensity: 18, distance: 10 },
    { x: 0.0, y: 2.6, z: 6.0, color: 0xffc070, intensity: 10, distance: 7 },
    // 2nd Floor lamps
    { x: 6.2, y: 5.5, z: -2.0, color: 0xffd9a0, intensity: 20, distance: 11, level: 1 },
    { x: -6.2, y: 5.5, z: -2.0, color: 0xffbe7a, intensity: 16, distance: 9, level: 1 },
  ],

  neighbors: [house6Host, house6Butler],
  items: [{ id: "basement-key", kind: "key", x: 5.9, z: 0.7, y: 0.78, unlocks: "basement" }],
  cabinets: [
    { id: "cabinet-cons", name: "Cabinet", minX: 7.4, maxX: 9.0, minZ: 4.25, maxZ: 4.9, face: "-z", color: 0x4a3020 },
    { id: "cabinet-up-trophy", name: "Upstairs Cabinet", minX: 7.2, maxX: 8.8, minZ: 4.25, maxZ: 4.9, face: "-z", color: 0x4a3020, level: 1 },
  ],
  hideSpots: [
    { id: "hide-closet", kind: "closet", x: -8.85, z: 2.5, y: 0.1, closetId: "closet-drawing" },
    { id: "hide-bed", kind: "under-bed", x: 7.8, z: -7.3, y: 0.07 },
    { id: "hide-cabinet", kind: "cabinet", x: 8.2, z: 4.57, y: 0.12, cabinetId: "cabinet-cons" },
    { id: "hide-up-bed", kind: "under-bed", x: -8.0, z: -7.1, y: 0.07, level: 1 },
    { id: "hide-up-closet", kind: "closet", x: -8.85, z: 3.2, y: 0.1, closetId: "closet-up-suite", level: 1 },
    { id: "hide-up-cabinet", kind: "cabinet", x: 8.0, z: 4.57, y: 0.12, cabinetId: "cabinet-up-trophy", level: 1 },
  ],
};

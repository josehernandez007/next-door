import * as THREE from "three";
import { AXIS_DIR } from "./game/collision";
import type { DoorState, CabinetState } from "./game/player";
import {
  FLOOR_HEIGHT,
  type Cabinet,
  type Closet,
  type Door,
  type Furniture,
  type HouseConfig,
  type ItemSpawn,
  type Lamp,
  type Rect,
  type RoofStyle,
  type Staircase,
  type WallFrameConfig,
} from "./game/houses/types";
import { computeWallWindows, groupWindowsByWall, type WindowOpening } from "./game/houses/windows";
import { DOLL_CUTOUT, dollPlacement, hauntedRoomLamp } from "./game/hauntedDoll";

export const WALL_HEIGHT = 2.8;

/** Gap under every bed (m), enough to tuck the key and see it while crouching. */
export const BED_CLEARANCE = 0.34;

const FLOOR_COLORS: Record<string, number> = {
  wood: 0x8a5e3a,
  tile: 0xb9b3a4,
  carpet: 0x5d4f6e,
  grass: 0x2f4428,
  porch: 0x7a5a3c,
};

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  opts: { emissive?: number; rough?: number } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.85,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissive ? 0.9 : 0,
    }),
  );
  m.position.set(x, y, z);
  return m;
}

function rectBox(r: Rect, h: number, y0: number, color: number): THREE.Mesh {
  return box(r.maxX - r.minX, h, r.maxZ - r.minZ, color, (r.minX + r.maxX) / 2, y0 + h / 2, (r.minZ + r.maxZ) / 2);
}

/** Subtract hole rectangle b from rectangle a, returning up to 4 non-overlapping rects. */
function subtractRect(a: Rect, b: Rect): Rect[] {
  const ix0 = Math.max(a.minX, b.minX);
  const ix1 = Math.min(a.maxX, b.maxX);
  const iz0 = Math.max(a.minZ, b.minZ);
  const iz1 = Math.min(a.maxZ, b.maxZ);
  if (ix0 >= ix1 || iz0 >= iz1) return [a];
  const out: Rect[] = [];
  if (ix0 > a.minX + 1e-4) out.push({ minX: a.minX, maxX: ix0, minZ: a.minZ, maxZ: a.maxZ });
  if (ix1 < a.maxX - 1e-4) out.push({ minX: ix1, maxX: a.maxX, minZ: a.minZ, maxZ: a.maxZ });
  if (iz0 > a.minZ + 1e-4) out.push({ minX: ix0, maxX: ix1, minZ: a.minZ, maxZ: iz0 });
  if (iz1 < a.maxZ - 1e-4) out.push({ minX: ix0, maxX: ix1, minZ: iz1, maxZ: a.maxZ });
  return out;
}

export interface DoorView {
  state: DoorState;
  pivot: THREE.Group;
}

export interface World {
  scene: THREE.Scene;
  doors: DoorView[];
  /** Move the run's key (it hides in a different spot every run). */
  setKey(item: ItemSpawn | null): void;
  /** Haunted doll bedroom (9 Willow Bend): its ceiling light + fixture, if present. */
  hauntedLight: THREE.PointLight | null;
  hauntedFixture: THREE.Mesh | null;
  /** The creepy toy doll sitting in the bedroom corner. */
  doll: THREE.Group | null;
  update(doors: DoorState[], time?: number, hiddenIds?: Set<string>, cabinets?: CabinetState[]): void;
}

interface Prop {
  id: string;
  group: THREE.Group;
  baseY: number;
  spin: boolean;
}

function glow(color: number, emissive: number, intensity = 0.8): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.35, metalness: 0.4 });
}

/** Floating brass Basement Key. */
function keyProp(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshBasicMaterial({ color: 0xffd766 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16), brass);
  ring.position.x = -0.13;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.035), brass);
  shaft.position.x = 0.04;
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.03), brass);
  tooth1.position.set(0.12, -0.045, 0);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), brass);
  tooth2.position.set(0.06, -0.035, 0);
  g.add(ring, shaft, tooth1, tooth2);
  return g;
}

function eggProp(kind: string | undefined): THREE.Group {
  const g = new THREE.Group();
  if (kind === "vhs") {
    g.add(box(0.3, 0.05, 0.18, 0x15151a, 0, 0, 0));
    g.add(box(0.2, 0.052, 0.1, 0xd8d0f0, 0, 0.002, 0.01, { emissive: 0x6a4fd0 }));
  } else if (kind === "photo") {
    g.add(box(0.7, 0.55, 0.05, 0x3a2a1a, 0, 0, 0));
    g.add(box(0.6, 0.45, 0.02, 0x1c2340, 0, 0, 0.03, { emissive: 0x141a33 }));
    g.add(box(0.6, 0.14, 0.022, 0x243d22, 0, -0.15, 0.035));
    for (const [x, h] of [[-0.18, 0.14], [0.0, 0.18], [0.17, 0.12]] as const) {
      g.add(box(0.09, h, 0.024, 0x9a9aa8, x, -0.2 + h / 2, 0.04));
    }
    g.add(box(0.08, 0.08, 0.024, 0xe8e4c8, 0.2, 0.14, 0.04, { emissive: 0xaaa888 }));
  } else {
    const gold = glow(0xffd23a, 0xc8900a, 0.6);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), gold);
    body.scale.set(1.2, 0.85, 1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), gold);
    head.position.set(0.1, 0.13, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 8), glow(0xff8c1a, 0xaa5500, 0.4));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.2, 0.12, 0);
    g.add(body, head, beak);
  }
  return g;
}

function addFurniture(scene: THREE.Scene, f: Furniture): void {
  const y0 = (f.level ?? 0) * FLOOR_HEIGHT;
  const w = f.maxX - f.minX;
  const d = f.maxZ - f.minZ;
  const cx = (f.minX + f.maxX) / 2;
  const cz = (f.minZ + f.maxZ) / 2;
  const c = f.color ?? 0x777777;
  switch (f.kind) {
    case "sofa": {
      scene.add(rectBox(f, 0.45, y0, c));
      const back = d < w ? box(w, 0.5, 0.2, c, cx, y0 + 0.7, f.maxZ - 0.1) : box(0.2, 0.5, d, c, f.maxX - 0.1, y0 + 0.7, cz);
      scene.add(back);
      scene.add(box(w, 0.12, d * 0.8, 0x8a9bb5, cx, y0 + 0.5, cz - 0.05));
      break;
    }
    case "table":
      scene.add(box(w, 0.08, d, c, cx, y0 + 0.74, cz));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        scene.add(box(0.08, 0.72, 0.08, c, cx + sx * (w / 2 - 0.08), y0 + 0.36, cz + sz * (d / 2 - 0.08)));
      break;
    case "chair":
      scene.add(box(w, 0.08, d, c, cx, y0 + 0.45, cz));
      scene.add(box(w, 0.5, 0.07, c, cx, y0 + 0.72, f.minZ + 0.04));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        scene.add(box(0.06, 0.44, 0.06, c, cx + sx * (w / 2 - 0.05), y0 + 0.22, cz + sz * (d / 2 - 0.05)));
      break;
    case "bed":
      scene.add(rectBox(f, 0.2, y0 + BED_CLEARANCE, 0x4a3424));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        scene.add(box(0.1, BED_CLEARANCE, 0.1, 0x3a2818, cx + sx * (w / 2 - 0.08), y0 + BED_CLEARANCE / 2, cz + sz * (d / 2 - 0.08)));
      scene.add(box(w - 0.1, 0.2, d - 0.1, 0xe8e2d6, cx, y0 + 0.45, cz));
      scene.add(box(w - 0.1, 0.12, d * 0.6, c, cx, y0 + 0.6, cz + d * 0.18));
      scene.add(box(w * 0.7, 0.12, 0.4, 0xf4f0e8, cx, y0 + 0.6, f.minZ + 0.35));
      scene.add(box(w, 0.9, 0.08, 0x4a3424, cx, y0 + 0.45, f.minZ + 0.04));
      break;
    case "counter":
      scene.add(rectBox(f, 0.9, y0, c));
      scene.add(box(w + 0.05, 0.06, d + 0.05, 0x4b4b50, cx, y0 + 0.93, cz));
      break;
    case "fridge":
      scene.add(rectBox(f, 1.9, y0, c));
      scene.add(box(0.05, 0.6, 0.05, 0x555555, f.minX - 0.02, y0 + 1.2, cz - 0.2));
      break;
    case "dresser":
      scene.add(rectBox(f, 1.0, y0, c));
      scene.add(box(w * 0.8, 0.04, 0.03, 0xd9c27a, cx, y0 + 0.5, f.maxZ + 0.01));
      scene.add(box(w * 0.8, 0.04, 0.03, 0xd9c27a, cx, y0 + 0.8, f.maxZ + 0.01));
      break;
    case "tv":
      scene.add(rectBox(f, 0.5, y0, c));
      scene.add(box(w * 0.85, 0.7, 0.08, 0x111318, cx, y0 + 0.9, cz));
      scene.add(box(w * 0.78, 0.6, 0.02, 0x1d2a44, cx, y0 + 0.9, cz + 0.05, { emissive: 0x223355 }));
      break;
    case "shelf":
      scene.add(rectBox(f, 1.8, y0, c));
      for (const y of [0.5, 1.0, 1.5]) scene.add(box(w * 0.9, 0.18, 0.1, 0x9a6b3a, cx, y0 + y, f.maxZ + 0.02));
      break;
    case "rug": {
      // Flat rug (non-solid) with a lighter border and center medallion.
      scene.add(rectBox(f, 0.02, y0 + 0.005, c));
      scene.add(box(Math.max(0.1, w - 0.3), 0.022, Math.max(0.1, d - 0.3), 0x8a6a4a, cx, y0 + 0.012, cz));
      scene.add(box(Math.max(0.1, w - 0.6), 0.024, Math.max(0.1, d - 0.6), c, cx, y0 + 0.014, cz));
      break;
    }
    case "armchair": {
      scene.add(box(w, 0.42, d, c, cx, y0 + 0.21, cz));
      const along = d >= w; // back on the side away from the room
      if (along) {
        scene.add(box(0.18, 0.55, d, c, f.minX + 0.09, y0 + 0.68, cz));
        scene.add(box(w, 0.22, 0.16, c, cx, y0 + 0.53, f.minZ + 0.08));
        scene.add(box(w, 0.22, 0.16, c, cx, y0 + 0.53, f.maxZ - 0.08));
      } else {
        scene.add(box(w, 0.55, 0.18, c, cx, y0 + 0.68, f.minZ + 0.09));
        scene.add(box(0.16, 0.22, d, c, f.minX + 0.08, y0 + 0.53, cz));
        scene.add(box(0.16, 0.22, d, c, f.maxX - 0.08, y0 + 0.53, cz));
      }
      scene.add(box(w * 0.7, 0.1, d * 0.7, 0x9a8a7a, cx, y0 + 0.46, cz));
      break;
    }
    case "nightstand":
      scene.add(rectBox(f, 0.62, y0, c));
      scene.add(box(w * 0.4, 0.04, 0.03, 0xd9c27a, cx, y0 + 0.4, f.maxZ + 0.01));
      scene.add(box(0.16, 0.26, 0.16, 0xe8d8a8, cx, y0 + 0.76, cz, { emissive: 0x6a5420 }));
      break;
    case "clock": {
      scene.add(rectBox(f, 2.1, y0, c));
      scene.add(box(w + 0.08, 0.22, d + 0.08, 0x2e1d12, cx, y0 + 2.2, cz));
      const faceZ = d <= w;
      const face = new THREE.Mesh(new THREE.CircleGeometry(Math.min(w, d) * 0.36, 14), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, emissive: 0x3a3422, roughness: 0.6 }));
      if (faceZ) face.position.set(cx, y0 + 1.78, f.maxZ + 0.012);
      else {
        face.rotation.y = Math.PI / 2;
        face.position.set(f.maxX + 0.012, y0 + 1.78, cz);
      }
      scene.add(face);
      scene.add(box(w * 0.5, 0.9, 0.02, 0x1a120c, faceZ ? cx : f.maxX + 0.006, y0 + 1.0, faceZ ? f.maxZ + 0.006 : cz));
      break;
    }
    case "floorlamp": {
      scene.add(box(0.32, 0.04, 0.32, 0x2a2018, cx, y0 + 0.02, cz));
      scene.add(box(0.05, 1.5, 0.05, 0x3a2c20, cx, y0 + 0.77, cz));
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.32, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8b878, emissive: 0x6a4a1a, roughness: 0.8, side: THREE.DoubleSide }));
      shade.position.set(cx, y0 + 1.62, cz);
      scene.add(shade);
      break;
    }
    case "island":
      scene.add(rectBox(f, 0.88, y0, c));
      scene.add(box(w + 0.08, 0.06, d + 0.08, 0x3e3a36, cx, y0 + 0.91, cz));
      break;
    case "tree": {
      scene.add(box(0.35, 2.2, 0.35, c, cx, y0 + 1.1, cz));
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.6, 0),
        new THREE.MeshStandardMaterial({ color: 0x243d22, roughness: 1, flatShading: true }),
      );
      crown.position.set(cx, y0 + 3.0, cz);
      scene.add(crown);
      break;
    }
    case "bush": {
      const b = new THREE.Mesh(
        new THREE.IcosahedronGeometry(Math.max(w, d) * 0.6, 0),
        new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }),
      );
      b.position.set(cx, y0 + 0.5, cz);
      scene.add(b);
      break;
    }
    default:
      scene.add(rectBox(f, f.height ?? 1.1, y0, c));
      scene.add(box(0.08, 0.6, 0.08, 0x555555, cx, y0 + 0.3, cz));
  }
}

function addCloset(scene: THREE.Scene, c: Closet): void {
  const y0 = (c.level ?? 0) * FLOOR_HEIGHT;
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const cx = (c.minX + c.maxX) / 2;
  const cz = (c.minZ + c.maxZ) / 2;
  const facesPlusX = c.exit.x > cx;
  const wood = 0x5a3a22;
  const t = 0.06;
  const H = 2.3;
  const backX = facesPlusX ? c.minX + t / 2 : c.maxX - t / 2;
  scene.add(box(t, H, d, wood, backX, y0 + H / 2, cz));
  scene.add(box(w, H, t, wood, cx, y0 + H / 2, c.minZ + t / 2));
  scene.add(box(w, H, t, wood, cx, y0 + H / 2, c.maxZ - t / 2));
  scene.add(box(w, t, d, wood, cx, y0 + H - t / 2, cz));
  scene.add(box(w, 0.04, d, 0x3a2414, cx, y0 + 0.02, cz));
  scene.add(box(0.01, H - 0.1, d - 0.12, 0x1c120a, backX + (facesPlusX ? t / 2 + 0.006 : -t / 2 - 0.006), y0 + H / 2, cz));
  const fx = facesPlusX ? c.maxX : c.minX;
  const door = new THREE.Group();
  door.position.set(fx, y0, c.minZ);
  const sign = facesPlusX ? 1 : -1;
  door.rotation.y = sign * 1.05;
  const panel = new THREE.Group();
  const n = 6;
  panel.add(box(0.03, 2.05, d - 0.04, 0x4a2e1a, 0, 1.1, d / 2));
  for (let i = 0; i < n; i++) {
    const z = 0.12 + ((d - 0.24) * i) / (n - 1);
    panel.add(box(0.045, 0.05, 0.0, 0x2a1a0e, sign * 0.005, 1.1, z));
  }
  panel.add(box(0.05, 0.05, 0.12, 0xd9c27a, sign * 0.03, 1.1, d - 0.15));
  door.add(panel);
  scene.add(door);
}

interface CabinetView {
  state: CabinetState;
  pivot: THREE.Group;
  baseRot: number;
  sign: number;
}

/** Cabinet: hollow wooden cupboard with a swinging door (starts closed). */
function addCabinet(scene: THREE.Scene, st: CabinetState): CabinetView {
  const c: Cabinet = st.cabinet;
  const y0 = (c.level ?? 0) * FLOOR_HEIGHT;
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const cx = (c.minX + c.maxX) / 2;
  const cz = (c.minZ + c.maxZ) / 2;
  const col = c.color ?? 0x6b4528;
  const H = 1.05;
  const t = 0.04;
  const alongX = c.face === "+z" || c.face === "-z";
  scene.add(box(w, t, d, col, cx, y0 + t / 2, cz));
  scene.add(box(w, t, d, col, cx, y0 + H - t / 2, cz));
  if (alongX) {
    scene.add(box(t, H, d, col, c.minX + t / 2, y0 + H / 2, cz));
    scene.add(box(t, H, d, col, c.maxX - t / 2, y0 + H / 2, cz));
    const bz = c.face === "-z" ? c.maxZ - t / 2 : c.minZ + t / 2;
    scene.add(box(w, H, t, 0x241a12, cx, y0 + H / 2, bz));
    scene.add(box(w - 2 * t, 0.025, d - 2 * t, col, cx, y0 + H * 0.55, cz));
  } else {
    scene.add(box(w, H, t, col, cx, y0 + H / 2, c.minZ + t / 2));
    scene.add(box(w, H, t, col, cx, y0 + H / 2, c.maxZ - t / 2));
    const bx = c.face === "-x" ? c.maxX - t / 2 : c.minX + t / 2;
    scene.add(box(t, H, d, 0x241a12, bx, y0 + H / 2, cz));
    scene.add(box(w - 2 * t, 0.025, d - 2 * t, col, cx, y0 + H * 0.55, cz));
  }
  const pivot = new THREE.Group();
  const dt = 0.035;
  let baseRot: number;
  let sign: number;
  if (alongX) {
    const fz = c.face === "-z" ? c.minZ - dt / 2 : c.maxZ + dt / 2;
    pivot.position.set(c.minX, y0, fz);
    const doorW = w;
    pivot.add(box(doorW, H - 0.04, dt, col, doorW / 2, H / 2, 0));
    pivot.add(box(doorW - 0.16, H - 0.24, 0.01, 0x000000, doorW / 2, H / 2, c.face === "-z" ? -dt / 2 - 0.004 : dt / 2 + 0.004));
    (pivot.children[1] as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
    pivot.add(box(0.04, 0.12, 0.04, 0xd9c27a, doorW - 0.12, H / 2, c.face === "-z" ? -dt : dt));
    baseRot = 0;
    sign = c.face === "-z" ? -1 : 1;
  } else {
    const fx = c.face === "-x" ? c.minX - dt / 2 : c.maxX + dt / 2;
    pivot.position.set(fx, y0, c.minZ);
    pivot.rotation.y = Math.PI / 2;
    baseRot = Math.PI / 2;
    const doorW = d;
    pivot.add(box(doorW, H - 0.04, dt, col, doorW / 2, H / 2, 0));
    pivot.add(box(0.04, 0.12, 0.04, 0xd9c27a, doorW - 0.12, H / 2, c.face === "-x" ? -dt : dt));
    sign = c.face === "-x" ? 1 : -1;
  }
  pivot.name = "cabinet:" + c.id;
  scene.add(pivot);
  return { state: st, pivot, baseRot, sign };
}

/** Wooden staircase with solid risers/treads and side handrails. */
function addStaircase(scene: THREE.Scene, s: Staircase): void {
  const n = s.steps ?? 12;
  const w = s.maxX - s.minX;
  const d = s.maxZ - s.minZ;
  const cx = (s.minX + s.maxX) / 2;
  const cz = (s.minZ + s.maxZ) / 2;
  const alongX = s.ascend === "+x" || s.ascend === "-x";
  const run = alongX ? w : d;
  const width = alongX ? d : w;
  const stepRun = run / n;
  const stepRise = FLOOR_HEIGHT / n;
  const woodColor = s.color ?? 0x754c2c;
  const treadColor = 0x8f623d;
  const railColor = 0x52341d;

  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const h = (i + 1) * stepRise;
    let sx = cx;
    let sz = cz;
    if (s.ascend === "+x") sx = s.minX + t * run;
    else if (s.ascend === "-x") sx = s.maxX - t * run;
    else if (s.ascend === "+z") sz = s.minZ + t * run;
    else sz = s.maxZ - t * run;
    // Solid step block (riser support) + lighter wood tread cap
    scene.add(box(alongX ? stepRun : width - 0.08, h - 0.04, alongX ? width - 0.08 : stepRun, woodColor, sx, (h - 0.04) / 2, sz));
    scene.add(box(alongX ? stepRun + 0.03 : width, 0.05, alongX ? width : stepRun + 0.03, treadColor, sx, h - 0.025, sz));
  }

  // Side handrails sloping along both edges of the staircase
  const slopeLen = Math.hypot(run, FLOOR_HEIGHT);
  const angle = Math.atan2(FLOOR_HEIGHT, run);
  const sign = s.ascend === "+x" || s.ascend === "+z" ? 1 : -1;
  const railMat = new THREE.MeshStandardMaterial({ color: railColor, roughness: 0.75 });
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? slopeLen : 0.07, 0.07, alongX ? 0.07 : slopeLen),
      railMat,
    );
    if (alongX) {
      rail.position.set(cx, FLOOR_HEIGHT / 2 + 0.9, cz + side * (width / 2 - 0.04));
      rail.rotation.z = sign * angle;
    } else {
      rail.position.set(cx + side * (width / 2 - 0.04), FLOOR_HEIGHT / 2 + 0.9, cz);
      rail.rotation.x = -sign * angle;
    }
    scene.add(rail);
  }
}

function doorPivot(door: Door): THREE.Group {
  const y0 = (door.level ?? 0) * FLOOR_HEIGHT;
  const pivot = new THREE.Group();
  pivot.position.set(door.hinge.x, y0, door.hinge.z);
  const dir = AXIS_DIR[door.axis];
  const t = door.thickness ?? 0.08;
  const alongX = Math.abs(dir.x) > 0.5;
  const panel = box(
    alongX ? door.width : t,
    2.15,
    alongX ? t : door.width,
    door.color ?? 0x8b5a34,
    (dir.x * door.width) / 2,
    2.15 / 2,
    (dir.z * door.width) / 2,
  );
  pivot.add(panel);
  const hx = dir.x * (door.width - 0.15);
  const hz = dir.z * (door.width - 0.15);
  pivot.add(box(0.06, 0.06, 0.06, 0xd9c27a, hx, 1.05, hz, { emissive: 0x3a3010 }));
  if (door.locked) {
    pivot.add(box(alongX ? 0.18 : t + 0.04, 0.22, alongX ? t + 0.04 : 0.18, 0xc9a23a, hx, 1.3, hz));
  }
  return pivot;
}

const frameTextureLoader = new THREE.TextureLoader();

function wallFrame(f: WallFrameConfig): THREE.Group {
  const g = new THREE.Group();
  const border = 0.07;
  const depth = 0.05;
  const outerW = f.width + border * 2;
  const outerH = f.height + border * 2;
  const wood = new THREE.MeshStandardMaterial({ color: f.frameColor ?? 0x5a3418, roughness: 0.55 });

  const backing = new THREE.Mesh(new THREE.BoxGeometry(outerW, outerH, 0.02), wood);
  backing.position.z = 0.004 + 0.01;
  g.add(backing);

  const barZ = 0.004 + depth / 2;
  for (const sy of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(outerW, border, depth), wood);
    bar.position.set(0, sy * (f.height / 2 + border / 2), barZ);
    g.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(border, f.height, depth), wood);
    bar.position.set(sx * (f.width / 2 + border / 2), 0, barZ);
    g.add(bar);
  }

  const texture = frameTextureLoader.load(f.imageUrl);
  texture.colorSpace = THREE.SRGBColorSpace;
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(f.width, f.height),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  art.position.z = 0.03;
  g.add(art);

  g.position.set(f.x, f.y, f.z);
  g.rotation.y = f.rotY;
  g.name = "wall-frame:" + f.id;
  return g;
}

/**
 * Which house lights are switched on. Each house gets a moody mix: some porch
 * lights on, some off, and some interior rooms (ground & 2nd floor) lit while
 * others are dark.
 */
export const HOUSE_LIGHTS: Record<string, boolean[]> = {
  // 14 Maple Lane (1-story): porch on, living room + kitchen on, bedroom dark.
  house1: [true, true, false, true],
  // 27 Cedar Court (2-story): porch off, mix of lit/dark downstairs & upstairs.
  house2: [true, false, false, true, false, false, true, false],
  // 88 Shadow Hill (2-story): porch on, grand hall + upstairs gallery lit, side rooms dark.
  house3: [true, false, true, false, false, true, true, true, false],
  // 9 Willow Bend (1-story): porch off, parlor + bedroom lit, kitchen + sunroom dark.
  house4: [true, false, true, false, false],
  // 52 Birch Lane (1-story): porch on, great room + kitchen lit, bedroom wing dark.
  house5: [false, true, true, true],
  // 120 Hollow Oak Drive (2-story): porch off, moody dim interior with upstairs study lit.
  house6: [false, true, false, false, false, false, true, false],
};

/** Legacy window pattern table (retained for compatibility with lights tests). */
export const HOUSE_WINDOWS: Record<string, boolean[]> = {
  house1: [true, false, true],
  house2: [false, true, false, false],
  house3: [true, false, false, true],
  house4: [false, false, true],
  house5: [true, true, false],
  house6: [false, true, false],
};

export function windowLit(houseId: string, index: number): boolean {
  const pattern = HOUSE_WINDOWS[houseId];
  if (!pattern || !pattern.length) return true;
  return pattern[index % pattern.length];
}

/** Porch lights are the dim, warm lamps hung over each porch (intensity 10). */
export function isPorchLamp(l: Lamp): boolean {
  return l.intensity <= 10;
}

/** Map every lamp to on/off using HOUSE_LIGHTS (unknown houses: all on). */
export function houseLampStates(house: HouseConfig): Map<Lamp, boolean> {
  const out = new Map<Lamp, boolean>();
  const groups = new Map<string, Lamp[]>();
  for (const l of house.lamps) {
    const lot = house.lots?.find((x) => l.x >= x.lot.minX && l.x <= x.lot.maxX && l.z >= x.lot.minZ && l.z <= x.lot.maxZ);
    const id = lot?.houseId ?? house.id;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(l);
  }
  for (const [id, lamps] of groups) {
    const pattern = HOUSE_LIGHTS[id];
    lamps.forEach((l, i) => out.set(l, pattern ? (pattern[i] ?? true) : true));
  }
  return out;
}

/** Build a real see-through window frame, sill, mullions, and translucent glass pane. */
function addWindowAssembly(
  scene: THREE.Scene,
  o: WindowOpening,
  wallThick: number,
  glassMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
): void {
  const y0 = o.level * FLOOR_HEIGHT;
  const h = o.topY - o.sillY;
  const midY = y0 + (o.sillY + o.topY) / 2;
  const w = o.width;
  const frameT = 0.065;
  const depth = wallThick + 0.05;

  const mkTrim = (bw: number, bh: number, bd: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), trimMat);
    m.position.set(x, y, z);
    scene.add(m);
  };

  if (o.alongX) {
    // Protruding sill + head trim
    mkTrim(w + 0.16, frameT, depth + 0.06, o.x, y0 + o.sillY + frameT / 2, o.z);
    mkTrim(w + 0.12, frameT, depth, o.x, y0 + o.topY - frameT / 2, o.z);
    // Left & right jambs
    mkTrim(frameT, h, depth, o.x - w / 2 + frameT / 2, midY, o.z);
    mkTrim(frameT, h, depth, o.x + w / 2 - frameT / 2, midY, o.z);
    // Cross mullions
    mkTrim(0.035, h - frameT, 0.04, o.x, midY, o.z);
    mkTrim(w - frameT, 0.035, 0.04, o.x, midY + 0.05, o.z);
    // Translucent glass pane
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - frameT, h - frameT), glassMat);
    glass.position.set(o.x, midY, o.z);
    scene.add(glass);
  } else {
    mkTrim(depth + 0.06, frameT, w + 0.16, o.x, y0 + o.sillY + frameT / 2, o.z);
    mkTrim(depth, frameT, w + 0.12, o.x, y0 + o.topY - frameT / 2, o.z);
    mkTrim(depth, h, frameT, o.x, midY, o.z - w / 2 + frameT / 2);
    mkTrim(depth, h, frameT, o.x, midY, o.z + w / 2 - frameT / 2);
    mkTrim(0.04, h - frameT, 0.035, o.x, midY, o.z);
    mkTrim(0.04, 0.035, w - frameT, o.x, midY + 0.05, o.z);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - frameT, h - frameT), glassMat);
    glass.rotation.y = Math.PI / 2;
    glass.position.set(o.x, midY, o.z);
    scene.add(glass);
  }
}

/** Render one of 6 distinct roof silhouettes above a house footprint. */
function addRoof(
  scene: THREE.Scene,
  hx0: number,
  hx1: number,
  hz0: number,
  hz1: number,
  baseY: number,
  style: RoofStyle,
  roofColor: number,
  wallColor: number,
): void {
  const rw = hx1 - hx0 + 0.8;
  const rd = hz1 - hz0 + 0.8;
  const rcx = (hx0 + hx1) / 2;
  const rcz = (hz0 + hz1) / 2;
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3a2d2a, roughness: 0.85 });

  // Ceiling / cornice slab at the top of the highest story
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.28, rd), trimMat);
  cornice.position.set(rcx, baseY + 0.14, rcz);
  scene.add(cornice);

  if (style === "flat-modern") {
    // Sleek modern flat roof with wide overhanging fascia + glowing skylight bar
    scene.add(box(rw + 1.0, 0.26, rd + 1.0, roofColor, rcx, baseY + 0.38, rcz));
    scene.add(box(rw + 1.06, 0.09, rd + 1.06, 0xd8dce2, rcx, baseY + 0.25, rcz));
    scene.add(box(rw * 0.42, 0.28, rd * 0.32, 0x384454, rcx, baseY + 0.62, rcz));
    return;
  }

  if (style === "hip") {
    // 4-sided sloped hip roof (stepped tapered frustum) + chimney
    const rise = Math.min(2.6, Math.min(rw, rd) * 0.22);
    const layers = 6;
    for (let i = 0; i < layers; i++) {
      const f0 = i / layers;
      const f1 = (i + 1) / layers;
      const inset = f0 * Math.min(rw, rd) * 0.34;
      const ly = baseY + 0.28 + ((f0 + f1) / 2) * rise;
      scene.add(box(rw - inset * 2, rise / layers + 0.04, rd - inset * 2, roofColor, rcx, ly, rcz));
    }
    scene.add(box(0.8, 1.5, 0.8, 0x5c3d32, rcx + rw * 0.24, baseY + rise * 0.7 + 0.6, rcz - rd * 0.18));
    return;
  }

  if (style === "mansard") {
    // Steep dark French mansard roof with flat crown & twin gothic chimneys
    const rise = 2.1;
    const layers = 5;
    for (let i = 0; i < layers; i++) {
      const f = i / layers;
      const inset = f * 1.1;
      scene.add(box(rw - inset * 2, rise / layers + 0.04, rd - inset * 2, roofColor, rcx, baseY + 0.28 + (i + 0.5) * (rise / layers), rcz));
    }
    // Crown railing trim
    scene.add(box(rw - 2.1, 0.14, rd - 2.1, 0x1b1720, rcx, baseY + 0.28 + rise + 0.07, rcz));
    for (const sx of [-1, 1]) {
      scene.add(box(0.85, 2.0, 0.85, 0x4a383c, rcx + sx * (rw * 0.28), baseY + rise + 0.6, rcz - rd * 0.15));
    }
    return;
  }

  if (style === "gambrel") {
    // Two-slope barn/Victorian gambrel roof (steep lower slope, gentler upper slope)
    const halfD = rd / 2;
    const lowerRise = 1.35;
    const upperRise = 1.05;
    const kneeD = halfD * 0.52;
    for (const side of [-1, 1]) {
      // Steep lower skirt
      const lowerRun = halfD - kneeD;
      const lLen = Math.hypot(lowerRun, lowerRise) + 0.15;
      const lSlope = Math.atan2(lowerRise, lowerRun);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.18, lLen), roofMat);
      lower.rotation.x = side * lSlope;
      lower.position.set(rcx, baseY + 0.28 + lowerRise / 2, rcz + side * (kneeD + lowerRun / 2));
      scene.add(lower);
      // Gentler upper slope
      const uLen = Math.hypot(kneeD, upperRise) + 0.18;
      const uSlope = Math.atan2(upperRise, kneeD);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.18, uLen), roofMat);
      upper.rotation.x = side * uSlope;
      upper.position.set(rcx, baseY + 0.28 + lowerRise + upperRise / 2, rcz + side * (kneeD / 2));
      scene.add(upper);
    }
    const gShape = new THREE.Shape();
    gShape.moveTo(-halfD + 0.2, 0);
    gShape.lineTo(-kneeD, lowerRise);
    gShape.lineTo(0, lowerRise + upperRise - 0.05);
    gShape.lineTo(kneeD, lowerRise);
    gShape.lineTo(halfD - 0.2, 0);
    gShape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.2, bevelEnabled: false });
    const gMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9 });
    for (const x of [hx0 - 0.2, hx1]) {
      const m = new THREE.Mesh(gGeo, gMat);
      m.rotation.y = Math.PI / 2;
      m.position.set(x + 0.2, baseY + 0.28, rcz);
      scene.add(m);
    }
    scene.add(box(0.85, 1.8, 0.85, 0x5c362e, rcx - rw * 0.24, baseY + lowerRise + upperRise + 0.4, rcz - rd * 0.1));
    return;
  }

  if (style === "saltbox") {
    // Asymmetric saltbox roof: peak shifted off-center for a cozy cottage profile
    const halfD = rd / 2;
    const peakOffset = -halfD * 0.25;
    const rise = 2.2;
    const runA = halfD + peakOffset;
    const runB = halfD - peakOffset;
    const lenA = Math.hypot(runA, rise) + 0.2;
    const lenB = Math.hypot(runB, rise) + 0.2;
    const slabA = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.18, lenA), roofMat);
    slabA.rotation.x = -Math.atan2(rise, runA);
    slabA.position.set(rcx, baseY + 0.28 + rise / 2, rcz - halfD + runA / 2);
    scene.add(slabA);
    const slabB = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.18, lenB), roofMat);
    slabB.rotation.x = Math.atan2(rise, runB);
    slabB.position.set(rcx, baseY + 0.28 + rise / 2, rcz + peakOffset + runB / 2);
    scene.add(slabB);

    const sShape = new THREE.Shape();
    sShape.moveTo(-halfD + 0.2, 0);
    sShape.lineTo(halfD - 0.2, 0);
    sShape.lineTo(-peakOffset, rise - 0.05);
    sShape.closePath();
    const sGeo = new THREE.ExtrudeGeometry(sShape, { depth: 0.2, bevelEnabled: false });
    const sMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9 });
    for (const x of [hx0 - 0.2, hx1]) {
      const m = new THREE.Mesh(sGeo, sMat);
      m.rotation.y = Math.PI / 2;
      m.position.set(x + 0.2, baseY + 0.28, rcz);
      scene.add(m);
    }
    scene.add(box(0.8, 1.5, 0.8, 0x6e4132, rcx + rw * 0.22, baseY + rise * 0.65 + 0.6, rcz + peakOffset));
    return;
  }

  // Default: classic gable roof
  const halfD = rd / 2;
  const rise = Math.min(2.4, halfD * 0.34);
  const slope = Math.atan2(rise, halfD);
  const slabLen = Math.hypot(halfD, rise) + 0.2;
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.18, slabLen), roofMat);
    slab.rotation.x = side * slope;
    slab.position.set(rcx, baseY + 0.28 + rise / 2, rcz + side * (halfD / 2));
    scene.add(slab);
  }
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfD + 0.2, 0);
  gableShape.lineTo(halfD - 0.2, 0);
  gableShape.lineTo(0, rise - 0.05);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false });
  const gableMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9 });
  for (const x of [hx0 - 0.2, hx1]) {
    const m = new THREE.Mesh(gableGeo, gableMat);
    m.rotation.y = Math.PI / 2;
    m.position.set(x + 0.2, baseY + 0.28, rcz);
    scene.add(m);
  }
  scene.add(box(0.8, 1.6, 0.8, 0x5a3a30, rcx + rw * 0.28, baseY + rise * 0.6 + 0.6, rcz - rd * 0.22));
}

const dollTextureLoader = new THREE.TextureLoader();

/**
 * Creepy porcelain toy doll sitting on the floor in the back-east corner of the
 * Master Bedroom at 9 Willow Bend, turned 45 degrees to face the Bedroom Door.
 */
function addCreepyDoll(scene: THREE.Scene, house: HouseConfig): THREE.Group | null {
  const place = dollPlacement(house);
  if (!place) return null;
  const g = new THREE.Group();
  g.name = "creepy-doll";

  const texture = dollTextureLoader.load(DOLL_CUTOUT);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.45,
    roughness: 0.55,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(place.width, place.height), mat);
  panel.position.y = place.height / 2 + 0.005;
  panel.name = "creepy-doll-panel";
  g.add(panel);

  // Soft contact shadow so she sits naturally on the carpet.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.15, 0.7, 1);
  shadow.position.y = 0.012;
  g.add(shadow);

  g.position.set(place.x, 0, place.z);
  g.rotation.y = place.rotY;
  scene.add(g);
  return g;
}

export function buildWorld(house: HouseConfig, doors: DoorState[], cabinets: CabinetState[] = []): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1d36);
  scene.fog = house.lots ? new THREE.Fog(0x1f2138, 40, 150) : new THREE.Fog(0x1f2138, 22, 60);

  // Night light: cool moonlit sky, low ambient, plus warm lamps inside.
  scene.add(new THREE.HemisphereLight(0x6f7fb8, 0x2a241c, house.lots ? 0.36 : 0.75));
  const moon = new THREE.DirectionalLight(0x9fb0e6, house.lots ? 0.28 : 0.55);
  moon.position.set(-12, 18, 20);
  scene.add(moon);

  const lampStates = houseLampStates(house);
  const hauntedLamp = hauntedRoomLamp<Lamp>(house);
  let hauntedLight: THREE.PointLight | null = null;
  let hauntedFixture: THREE.Mesh | null = null;
  // Keep real PointLights lean (max 2 per house) to stay smooth on iPhone Safari.
  const litLamps = new Set<Lamp>();
  if (house.lots) {
    for (const lot of house.lots) {
      const inside = house.lamps.filter(
        (l) => l.x >= lot.lot.minX && l.x <= lot.lot.maxX && l.z >= lot.lot.minZ && l.z <= lot.lot.maxZ && lampStates.get(l) !== false,
      );
      const interior0 = inside.filter((l) => !isPorchLamp(l) && (l.level ?? 0) === 0).sort((a, b) => b.intensity - a.intensity)[0];
      const interior1 = inside.filter((l) => !isPorchLamp(l) && (l.level ?? 0) === 1).sort((a, b) => b.intensity - a.intensity)[0];
      const porch = inside.find((l) => isPorchLamp(l));
      if (interior0) litLamps.add(interior0);
      if (interior1) litLamps.add(interior1);
      else if (porch) litLamps.add(porch);
      // If a 2-story house has both interior0 & interior1 lit, keep those 2 (porch still glows via emissive shade);
      // if only one interior is lit, also light the porch.
      if (!interior0 && porch) litLamps.add(porch);
    }
  } else {
    for (const l of house.lamps) litLamps.add(l);
  }
  for (const l of house.lamps) {
    const on = lampStates.get(l) !== false;
    if (on && litLamps.has(l)) {
      const porch = isPorchLamp(l);
      const p = new THREE.PointLight(l.color, porch ? l.intensity * 1.4 : l.intensity, house.lots ? Math.max(l.distance, porch ? 9 : 15) : l.distance, 1.6);
      p.position.set(l.x, l.y, l.z);
      scene.add(p);
    }
    const fixture = on
      ? box(0.35, 0.18, 0.35, 0xffe2b0, l.x, l.y + 0.15, l.z, { emissive: 0xffc070 })
      : box(0.35, 0.18, 0.35, 0x4a443c, l.x, l.y + 0.15, l.z);
    scene.add(fixture);
    if (hauntedLamp && l === hauntedLamp && on) {
      hauntedFixture = fixture;
      fixture.name = "haunted-bedroom-fixture";
      // Give the haunted bedroom its own warm ceiling light so it is clearly lit
      // when the player approaches, and can snap off when they walk in.
      if (!litLamps.has(l)) {
        const p = new THREE.PointLight(l.color, l.intensity, house.lots ? Math.max(l.distance, 15) : l.distance, 1.6);
        p.position.set(l.x, l.y, l.z);
        scene.add(p);
        hauntedLight = p;
      } else {
        hauntedLight = scene.children.find(
          (o) => (o as THREE.PointLight).isPointLight && o.position.x === l.x && o.position.z === l.z,
        ) as THREE.PointLight;
      }
      if (hauntedLight) hauntedLight.name = "haunted-bedroom-light";
    }
  }

  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshStandardMaterial({ color: 0x1d2a1c, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  // Floors (ground floor & 2nd floor with stairwell cutouts)
  const allStairs = house.stairs ?? [];
  for (const r of house.rooms) {
    const lv = r.level ?? 0;
    if (lv === 0) {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(r.maxX - r.minX, r.maxZ - r.minZ),
        new THREE.MeshStandardMaterial({ color: FLOOR_COLORS[r.floor], roughness: 0.9 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set((r.minX + r.maxX) / 2, r.floor === "porch" ? 0.06 : 0.01, (r.minZ + r.maxZ) / 2);
      scene.add(floor);
    } else {
      // Subtract any staircase footprints from this 2nd-floor room slab.
      let pieces: Rect[] = [{ minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ }];
      for (const s of allStairs) {
        pieces = pieces.flatMap((p) => subtractRect(p, s));
      }
      for (const p of pieces) {
        // Structural ceiling/floor slab (y = WALL_HEIGHT .. FLOOR_HEIGHT)
        scene.add(rectBox(p, FLOOR_HEIGHT - WALL_HEIGHT - 0.02, WALL_HEIGHT, 0xdfd8cc));
        // Upstairs floor finish on top
        scene.add(rectBox(p, 0.02, FLOOR_HEIGHT - 0.02, FLOOR_COLORS[r.floor]));
      }
    }
  }

  // Group rooms & doors per house lot
  const groups: {
    rooms: typeof house.rooms;
    doors: Door[];
    frontZ: number;
    houseId: string;
    south: boolean;
    stories: 1 | 2;
    roofStyle: RoofStyle;
    roofColor?: number;
  }[] = house.lots
    ? house.lots.map((lot) => ({
        rooms: house.rooms.filter((r) => {
          const cx = (r.minX + r.maxX) / 2;
          const cz = (r.minZ + r.maxZ) / 2;
          return cx >= lot.lot.minX && cx <= lot.lot.maxX && cz >= lot.lot.minZ - 0.5 && cz <= lot.lot.maxZ + 0.5;
        }),
        doors: house.doors.filter(
          (d) =>
            d.hinge.x >= lot.lot.minX - 1 &&
            d.hinge.x <= lot.lot.maxX + 1 &&
            d.hinge.z >= lot.lot.minZ - 1 &&
            d.hinge.z <= lot.lot.maxZ + 1,
        ),
        frontZ: lot.lot.maxZ,
        houseId: lot.houseId,
        south: lot.side === "south",
        stories: lot.stories,
        roofStyle: lot.roofStyle,
        roofColor: lot.roofColor,
      }))
    : [
        {
          rooms: house.rooms,
          doors: house.doors,
          frontZ: house.bounds.maxZ,
          houseId: house.id,
          south: false,
          stories: house.stories ?? 1,
          roofStyle: house.roofStyle ?? "gable",
          roofColor: house.roofColor,
        },
      ];

  for (const g of groups) {
    const porch = g.rooms.find((r) => r.floor === "porch");
    const frontDoor = g.doors.find((d) => d.id === "front" || d.id.endsWith(":front"));
    const pathX = frontDoor ? frontDoor.hinge.x + frontDoor.width / 2 : 0;
    if (g.south) {
      const porchFront = porch ? porch.minZ : house.street!.southFrontZ;
      const endZ = house.street!.farSidewalkEndZ;
      scene.add(box(1.6, 0.03, Math.max(1, porchFront - endZ - 0.3), 0x8d8a80, pathX, 0.015, (porchFront + endZ) / 2));
      scene.add(box(2.0, 0.06, 0.4, 0x6a4c32, pathX, 0.03, porchFront - 0.2));
    } else {
      const porchFront = porch ? porch.maxZ : g.frontZ;
      const endZ = house.street ? house.street.sidewalkEndZ : g.frontZ;
      scene.add(box(1.6, 0.03, Math.max(1, endZ - porchFront - 0.3), 0x8d8a80, pathX, 0.015, (porchFront + endZ) / 2));
      scene.add(box(2.0, 0.06, 0.4, 0x6a4c32, pathX, 0.03, porchFront + 0.2));
    }
  }

  // Real see-through window cutouts on exterior walls (ground & 2nd floor)
  const windowOpenings = computeWallWindows(house);
  const windowsByWall = groupWindowsByWall(windowOpenings);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xaad0f5,
    transparent: true,
    opacity: 0.22,
    roughness: 0.15,
    metalness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.75 });

  // Walls, fences, railings, and see-through window cutouts
  for (const w of house.walls) {
    const y0 = (w.level ?? 0) * FLOOR_HEIGHT;
    if (w.kind === "fence") {
      const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
      const len = alongX ? w.maxX - w.minX : w.maxZ - w.minZ;
      const cx = (w.minX + w.maxX) / 2;
      const cz = (w.minZ + w.maxZ) / 2;
      const color = w.color ?? 0x8a6a48;
      scene.add(box(alongX ? len : 0.06, 0.12, alongX ? 0.06 : len, color, cx, y0 + 0.95, cz));
      scene.add(box(alongX ? len : 0.06, 0.12, alongX ? 0.06 : len, color, cx, y0 + 0.5, cz));
      const n = Math.max(1, Math.round(len / 0.35));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = alongX ? w.minX + t * len : cx;
        const z = alongX ? cz : w.minZ + t * len;
        scene.add(box(0.12, 1.2, 0.12, color, x, y0 + 0.6, z));
      }
    } else if (w.kind === "low") {
      const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
      const len = alongX ? w.maxX - w.minX : w.maxZ - w.minZ;
      const cx = (w.minX + w.maxX) / 2;
      const cz = (w.minZ + w.maxZ) / 2;
      const color = w.color ?? 0xe8e0d0;
      scene.add(box(alongX ? len : 0.1, 0.08, alongX ? 0.1 : len, color, cx, y0 + 0.95, cz));
      const n = Math.max(1, Math.round(len / 0.4));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        scene.add(box(0.07, 0.9, 0.07, color, alongX ? w.minX + t * len : cx, y0 + 0.5, alongX ? cz : w.minZ + t * len));
      }
    } else if (w.id.startsWith("boundary-")) {
      // Invisible neighborhood edge: collision only.
    } else {
      const col = w.color ?? 0xcdbfa6;
      const wins = windowsByWall.get(w.id);
      if (!wins || wins.length === 0) {
        scene.add(rectBox(w, WALL_HEIGHT, y0, col));
        const b = rectBox(w, 0.12, y0, 0x5a4636);
        b.scale.set(1.02, 1, 1.02);
        scene.add(b);
      } else {
        // Slice exterior wall around each real window opening.
        const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
        const wallThick = alongX ? w.maxZ - w.minZ : w.maxX - w.minX;
        let cursor = alongX ? w.minX : w.minZ;
        const wallEnd = alongX ? w.maxX : w.maxZ;
        for (const o of wins) {
          const wStart = o.center - o.width / 2;
          const wEnd = o.center + o.width / 2;
          // Solid pillar before window
          if (wStart > cursor + 0.01) {
            const seg: Rect = alongX
              ? { minX: cursor, maxX: wStart, minZ: w.minZ, maxZ: w.maxZ }
              : { minX: w.minX, maxX: w.maxX, minZ: cursor, maxZ: wStart };
            scene.add(rectBox(seg, WALL_HEIGHT, y0, col));
          }
          // Sill wall below window + header wall above window
          const winSeg: Rect = alongX
            ? { minX: wStart, maxX: wEnd, minZ: w.minZ, maxZ: w.maxZ }
            : { minX: w.minX, maxX: w.maxX, minZ: wStart, maxZ: wEnd };
          scene.add(rectBox(winSeg, o.sillY, y0, col));
          scene.add(rectBox(winSeg, WALL_HEIGHT - o.topY, y0 + o.topY, col));
          // Window frame, mullions, and translucent glass
          addWindowAssembly(scene, o, wallThick, glassMat, trimMat);
          cursor = wEnd;
        }
        // Solid pillar after last window
        if (wallEnd > cursor + 0.01) {
          const seg: Rect = alongX
            ? { minX: cursor, maxX: wallEnd, minZ: w.minZ, maxZ: w.maxZ }
            : { minX: w.minX, maxX: w.maxX, minZ: cursor, maxZ: wallEnd };
          scene.add(rectBox(seg, WALL_HEIGHT, y0, col));
        }
        // Baseboard along full length
        const b = rectBox(w, 0.12, y0, 0x5a4636);
        b.scale.set(1.02, 1, 1.02);
        scene.add(b);
      }
    }
  }

  // Door frames (lintels above each doorway)
  for (const d of house.doors) {
    const y0 = (d.level ?? 0) * FLOOR_HEIGHT;
    const dir = AXIS_DIR[d.axis];
    const alongX = Math.abs(dir.x) > 0.5;
    const cx = d.hinge.x + (dir.x * d.width) / 2;
    const cz = d.hinge.z + (dir.z * d.width) / 2;
    scene.add(
      box(alongX ? d.width + 0.2 : 0.26, WALL_HEIGHT - 2.15, alongX ? 0.26 : d.width + 0.2, 0xcdbfa6, cx, y0 + 2.15 + (WALL_HEIGHT - 2.15) / 2, cz),
    );
  }

  // Staircases
  for (const s of allStairs) addStaircase(scene, s);

  // Roofs, 2nd-story trim bands, and porch roofs sized to each house's footprint
  const DEFAULT_ROOF_COLORS: Record<string, number> = {
    house1: 0x3b2c2a,
    house2: 0x2f3b44,
    house3: 0x2a2430,
    house4: 0x5a3826,
    house5: 0x262d36,
    house6: 0x2c1e1c,
  };
  for (const g of groups) {
    const indoors = g.rooms.filter((r) => r.floor !== "grass" && r.floor !== "porch" && (r.level ?? 0) === 0);
    const hx0 = Math.min(...indoors.map((r) => r.minX));
    const hx1 = Math.max(...indoors.map((r) => r.maxX));
    const hz0 = Math.min(...indoors.map((r) => r.minZ));
    const hz1 = Math.max(...indoors.map((r) => r.maxZ));
    const porch = g.rooms.find((r) => r.floor === "porch");
    const sampleWall = house.walls.find((w) => w.id.startsWith(g.houseId + ":ext-") || w.id.startsWith("ext-"));
    const wallColor = sampleWall?.color ?? 0xbdae96;
    const roofColor = g.roofColor ?? DEFAULT_ROOF_COLORS[g.houseId] ?? 0x3b2c2a;
    const baseY = g.stories === 2 ? FLOOR_HEIGHT + WALL_HEIGHT : WALL_HEIGHT;

    if (g.stories === 2) {
      // Decorative exterior belt course: 4 perimeter trim strips so interior stairwells stay completely open!
      const bw = hx1 - hx0 + 0.65;
      const bd = hz1 - hz0 + 0.65;
      const bcx = (hx0 + hx1) / 2;
      const bcz = (hz0 + hz1) / 2;
      const by = WALL_HEIGHT + 0.1;
      const bt = 0.16;
      scene.add(box(bw, 0.24, bt, 0xe8e0d0, bcx, by, hz0 - 0.26));
      scene.add(box(bw, 0.24, bt, 0xe8e0d0, bcx, by, hz1 + 0.26));
      scene.add(box(bt, 0.24, bd, 0xe8e0d0, hx0 - 0.26, by, bcz));
      scene.add(box(bt, 0.24, bd, 0xe8e0d0, hx1 + 0.26, by, bcz));
    }

    addRoof(scene, hx0, hx1, hz0, hz1, baseY, g.roofStyle, roofColor, wallColor);

    if (porch) {
      const pw = porch.maxX - porch.minX + 0.4;
      const pcx = (porch.minX + porch.maxX) / 2;
      scene.add(box(pw, 0.18, porch.maxZ - porch.minZ + 0.3, 0x3a2d2a, pcx, 2.6, (porch.minZ + porch.maxZ) / 2));
      const postZ = g.south ? porch.minZ + 0.1 : porch.maxZ - 0.1;
      for (const x of [porch.minX + 0.1, porch.maxX - 0.1]) scene.add(box(0.16, 2.55, 0.16, 0xe8e0d0, x, 1.3, postZ));
    }
  }

  for (const c of house.closets) addCloset(scene, c);
  for (const f of house.furniture) addFurniture(scene, f);

  const views: DoorView[] = doors.map((state) => {
    const pivot = doorPivot(state.door);
    scene.add(pivot);
    return { state, pivot };
  });

  if (house.street) addStreet(scene, house);

  for (const f of house.wallFrames ?? []) scene.add(wallFrame(f));
  const doll = addCreepyDoll(scene, house);
  const cabinetViews = cabinets.map((c) => addCabinet(scene, c));

  const props: Prop[] = [];
  let runKeyProp: Prop | null = null;
  if (house.lots && (house.hideSpots ?? []).length) {
    const group = keyProp();
    group.visible = false;
    scene.add(group);
    runKeyProp = { id: "run-key", group, baseY: 0.2, spin: true };
    props.push(runKeyProp);
  }
  for (const item of house.items ?? []) {
    const group = keyProp();
    const baseY = (item.level ?? 0) * FLOOR_HEIGHT + (item.y ?? 0.8) + 0.22;
    group.position.set(item.x, baseY, item.z);
    scene.add(group);
    props.push({ id: item.id, group, baseY, spin: true });
  }
  for (const egg of house.easterEggs ?? []) {
    const group = eggProp(egg.kind);
    const baseY = (egg.level ?? 0) * FLOOR_HEIGHT + (egg.y ?? 0.8) + (egg.kind === "photo" ? 0 : 0.14);
    group.position.set(egg.x, baseY, egg.z);
    scene.add(group);
    props.push({ id: egg.id, group, baseY, spin: egg.kind !== "photo" });
  }

  return {
    scene,
    doors: views,
    hauntedLight,
    hauntedFixture,
    doll,
    setKey(item) {
      if (!runKeyProp) return;
      if (!item) {
        runKeyProp.group.visible = false;
        runKeyProp.id = "run-key-none";
        return;
      }
      runKeyProp.id = item.id;
      runKeyProp.baseY = (item.level ?? 0) * FLOOR_HEIGHT + (item.y ?? 0.1) + 0.07;
      runKeyProp.group.position.set(item.x, runKeyProp.baseY, item.z);
    },
    update(states, time = 0, hiddenIds, cabinetStates) {
      for (const v of cabinetViews) {
        const s = cabinetStates?.find((x) => x.cabinet.id === v.state.cabinet.id) ?? v.state;
        v.pivot.rotation.y = v.baseRot + v.sign * s.open * (Math.PI * 0.62);
      }
      for (const v of views) {
        const s = states.find((x) => x.door.id === v.state.door.id) ?? v.state;
        v.pivot.rotation.y = -s.door.swing * s.open * (Math.PI / 2);
      }
      for (const p of props) {
        p.group.visible = !hiddenIds?.has(p.id);
        p.group.position.y = p.baseY + Math.sin(time * 2.2 + p.baseY) * 0.05;
        if (p.spin) p.group.rotation.y = time * 0.9;
      }
    },
  };
}

/** Sidewalks, curbs, asphalt road with dashed center line, streetlamps, and yard signs. */
function addStreet(scene: THREE.Scene, house: HouseConfig): void {
  const st = house.street!;
  const w = st.maxX - st.minX;
  const cx = (st.minX + st.maxX) / 2;
  const plane = (z0: number, z1: number, color: number, y: number, x0 = st.minX, x1 = st.maxX) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    scene.add(m);
  };
  plane(st.frontZ, st.sidewalkEndZ, 0x9a978e, 0.02);
  plane(st.roadEndZ + 0.25, st.farSidewalkEndZ, 0x9a978e, 0.02);
  scene.add(box(w, 0.14, 0.25, 0xb5b1a6, cx, 0.07, st.sidewalkEndZ + 0.125));
  scene.add(box(w, 0.14, 0.25, 0xb5b1a6, cx, 0.07, st.roadEndZ + 0.125));
  plane(st.roadStartZ, st.roadEndZ, 0x2b2c31, 0.005);
  const mid = (st.roadStartZ + st.roadEndZ) / 2;
  for (let x = st.minX + 2; x < st.maxX - 2; x += 6) scene.add(box(3, 0.02, 0.18, 0xd8c36a, x + 1.5, 0.012, mid));
  if (!(house.lots ?? []).some((l) => l.side === "south")) plane(st.farSidewalkEndZ, st.farSidewalkEndZ + 3.2, 0x24361f, 0.0);

  const lampZ = st.sidewalkEndZ - 0.35;
  const xs: number[] = [];
  for (let x = st.minX + 5; x < st.maxX - 3; x += 16) xs.push(x);
  const lit = new Set([xs[Math.floor(xs.length / 3)], xs[Math.floor((2 * xs.length) / 3)]]);
  for (const x of xs) {
    scene.add(box(0.16, 4.2, 0.16, 0x1d1f24, x, 2.1, lampZ));
    scene.add(box(0.7, 0.1, 0.1, 0x1d1f24, x + 0.3, 4.15, lampZ));
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffc878, emissiveIntensity: 1.6 }),
    );
    globe.position.set(x + 0.6, 4.0, lampZ);
    scene.add(globe);
    if (lit.has(x)) {
      const p = new THREE.PointLight(0xffc888, 30, 22, 1.6);
      p.position.set(x + 0.6, 3.9, lampZ);
      scene.add(p);
    }
  }

  for (const lot of house.lots ?? []) {
    const fd = house.doors.find((d) => d.id === lot.houseId + ":front");
    const px = fd ? fd.hinge.x + fd.width / 2 : lot.frontDoor.x;
    const sx = px + 4.2;
    const south = lot.side === "south";
    const sz = south ? lot.lot.minZ + 0.6 : lot.lot.maxZ - 0.6;
    scene.add(box(0.1, 1.5, 0.1, 0x4a3424, sx, 0.75, south ? sz + 0.09 : sz - 0.09));
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#f1e6cc";
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = "#5a3418";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = "#2a1c10";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lot.address, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.06), [
      new THREE.MeshStandardMaterial({ color: 0x5a3418 }),
      new THREE.MeshStandardMaterial({ color: 0x5a3418 }),
      new THREE.MeshStandardMaterial({ color: 0x5a3418 }),
      new THREE.MeshStandardMaterial({ color: 0x5a3418 }),
      new THREE.MeshBasicMaterial({ map: tex }),
      new THREE.MeshBasicMaterial({ map: tex }),
    ]);
    sign.position.set(sx, 1.35, sz);
    scene.add(sign);
  }
}

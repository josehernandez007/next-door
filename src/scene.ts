import * as THREE from "three";
import { AXIS_DIR } from "./game/collision";
import type { DoorState } from "./game/player";
import type { Cabinet, Closet, Door, Furniture, HouseConfig, ItemSpawn, Lamp, Rect, WallFrameConfig } from "./game/houses/types";
import type { CabinetState } from "./game/player";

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

export interface DoorView {
  state: DoorState;
  pivot: THREE.Group;
}

export interface World {
  scene: THREE.Scene;
  doors: DoorView[];
  /** Move the run's key (it hides in a different spot every run). */
  setKey(item: ItemSpawn | null): void;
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
  // Unlit brass so the key still glints in dark hiding spots (under beds, inside closets).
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
    // Framed picture: a little graveyard at night, a nod to Gravewatch.
    g.add(box(0.7, 0.55, 0.05, 0x3a2a1a, 0, 0, 0));
    g.add(box(0.6, 0.45, 0.02, 0x1c2340, 0, 0, 0.03, { emissive: 0x141a33 }));
    g.add(box(0.6, 0.14, 0.022, 0x243d22, 0, -0.15, 0.035));
    for (const [x, h] of [[-0.18, 0.14], [0.0, 0.18], [0.17, 0.12]] as const) {
      g.add(box(0.09, h, 0.024, 0x9a9aa8, x, -0.2 + h / 2, 0.04));
    }
    g.add(box(0.08, 0.08, 0.024, 0xe8e4c8, 0.2, 0.14, 0.04, { emissive: 0xaaa888 }));
  } else {
    // Golden rubber duck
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
  const w = f.maxX - f.minX;
  const d = f.maxZ - f.minZ;
  const cx = (f.minX + f.maxX) / 2;
  const cz = (f.minZ + f.maxZ) / 2;
  const c = f.color ?? 0x777777;
  switch (f.kind) {
    case "sofa": {
      scene.add(rectBox(f, 0.45, 0, c));
      const back = d < w ? box(w, 0.5, 0.2, c, cx, 0.7, f.maxZ - 0.1) : box(0.2, 0.5, d, c, f.maxX - 0.1, 0.7, cz);
      scene.add(back);
      scene.add(box(w, 0.12, d * 0.8, 0x8a9bb5, cx, 0.5, cz - 0.05));
      break;
    }
    case "table":
      scene.add(box(w, 0.08, d, c, cx, 0.74, cz));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        scene.add(box(0.08, 0.72, 0.08, c, cx + sx * (w / 2 - 0.08), 0.36, cz + sz * (d / 2 - 0.08)));
      break;
    case "chair":
      scene.add(box(w, 0.08, d, c, cx, 0.45, cz));
      scene.add(box(w, 0.5, 0.07, c, cx, 0.72, f.minZ + 0.04));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        scene.add(box(0.06, 0.44, 0.06, c, cx + sx * (w / 2 - 0.05), 0.22, cz + sz * (d / 2 - 0.05)));
      break;
    case "bed":
      // Raised on legs so there is real clearance underneath (a key can hide there).
      scene.add(rectBox(f, 0.2, BED_CLEARANCE, 0x4a3424));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        scene.add(box(0.1, BED_CLEARANCE, 0.1, 0x3a2818, cx + sx * (w / 2 - 0.08), BED_CLEARANCE / 2, cz + sz * (d / 2 - 0.08)));
      scene.add(box(w - 0.1, 0.2, d - 0.1, 0xe8e2d6, cx, 0.45, cz));
      scene.add(box(w - 0.1, 0.12, d * 0.6, c, cx, 0.6, cz + d * 0.18));
      scene.add(box(w * 0.7, 0.12, 0.4, 0xf4f0e8, cx, 0.6, f.minZ + 0.35));
      scene.add(box(w, 0.9, 0.08, 0x4a3424, cx, 0.45, f.minZ + 0.04));
      break;
    case "counter":
      scene.add(rectBox(f, 0.9, 0, c));
      scene.add(box(w + 0.05, 0.06, d + 0.05, 0x4b4b50, cx, 0.93, cz));
      break;
    case "fridge":
      scene.add(rectBox(f, 1.9, 0, c));
      scene.add(box(0.05, 0.6, 0.05, 0x555555, f.minX - 0.02, 1.2, cz - 0.2));
      break;
    case "dresser":
      scene.add(rectBox(f, 1.0, 0, c));
      scene.add(box(w * 0.8, 0.04, 0.03, 0xd9c27a, cx, 0.5, f.maxZ + 0.01));
      scene.add(box(w * 0.8, 0.04, 0.03, 0xd9c27a, cx, 0.8, f.maxZ + 0.01));
      break;
    case "tv":
      scene.add(rectBox(f, 0.5, 0, c));
      scene.add(box(w * 0.85, 0.7, 0.08, 0x111318, cx, 0.9, cz));
      scene.add(box(w * 0.78, 0.6, 0.02, 0x1d2a44, cx, 0.9, cz + 0.05, { emissive: 0x223355 }));
      break;
    case "shelf":
      scene.add(rectBox(f, 1.8, 0, c));
      for (const y of [0.5, 1.0, 1.5]) scene.add(box(w * 0.9, 0.18, 0.1, 0x9a6b3a, cx, y, f.maxZ + 0.02));
      break;
    case "tree": {
      scene.add(box(0.35, 2.2, 0.35, c, cx, 1.1, cz));
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.6, 0),
        new THREE.MeshStandardMaterial({ color: 0x243d22, roughness: 1, flatShading: true }),
      );
      crown.position.set(cx, 3.0, cz);
      scene.add(crown);
      break;
    }
    case "bush": {
      const b = new THREE.Mesh(
        new THREE.IcosahedronGeometry(Math.max(w, d) * 0.6, 0),
        new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }),
      );
      b.position.set(cx, 0.5, cz);
      scene.add(b);
      break;
    }
    default:
      scene.add(rectBox(f, f.height ?? 1.1, 0, c));
      scene.add(box(0.08, 0.6, 0.08, 0x555555, cx, 0.3, cz));
  }
}

function addCloset(scene: THREE.Scene, c: Closet): void {
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const cx = (c.minX + c.maxX) / 2;
  const cz = (c.minZ + c.maxZ) / 2;
  const facesPlusX = c.exit.x > cx;
  const wood = 0x5a3a22;
  const t = 0.06;
  const H = 2.3;
  // Back, sides, top, bottom: hollow interior.
  const backX = facesPlusX ? c.minX + t / 2 : c.maxX - t / 2;
  scene.add(box(t, H, d, wood, backX, H / 2, cz));
  scene.add(box(w, H, t, wood, cx, H / 2, c.minZ + t / 2));
  scene.add(box(w, H, t, wood, cx, H / 2, c.maxZ - t / 2));
  scene.add(box(w, t, d, wood, cx, H - t / 2, cz));
  scene.add(box(w, 0.04, d, 0x3a2414, cx, 0.02, cz));
  // Dark inside back so the interior reads as a hiding place.
  scene.add(box(0.01, H - 0.1, d - 0.12, 0x1c120a, backX + (facesPlusX ? t / 2 + 0.006 : -t / 2 - 0.006), H / 2, cz));
  // Louvered door, hinged at one side and left ajar (swung ~60 degrees open).
  const fx = facesPlusX ? c.maxX : c.minX;
  const door = new THREE.Group();
  door.position.set(fx, 0, c.minZ);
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
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const cx = (c.minX + c.maxX) / 2;
  const cz = (c.minZ + c.maxZ) / 2;
  const col = c.color ?? 0x6b4528;
  const H = 1.05;
  const t = 0.04;
  const alongX = c.face === "+z" || c.face === "-z"; // door spans x
  // Body panels leaving the front open.
  scene.add(box(w, t, d, col, cx, t / 2, cz));
  scene.add(box(w, t, d, col, cx, H - t / 2, cz));
  if (alongX) {
    scene.add(box(t, H, d, col, c.minX + t / 2, H / 2, cz));
    scene.add(box(t, H, d, col, c.maxX - t / 2, H / 2, cz));
    const bz = c.face === "-z" ? c.maxZ - t / 2 : c.minZ + t / 2;
    scene.add(box(w, H, t, 0x241a12, cx, H / 2, bz));
    // middle shelf
    scene.add(box(w - 2 * t, 0.025, d - 2 * t, col, cx, H * 0.55, cz));
  } else {
    scene.add(box(w, H, t, col, cx, H / 2, c.minZ + t / 2));
    scene.add(box(w, H, t, col, cx, H / 2, c.maxZ - t / 2));
    const bx = c.face === "-x" ? c.maxX - t / 2 : c.minX + t / 2;
    scene.add(box(t, H, d, 0x241a12, bx, H / 2, cz));
    scene.add(box(w - 2 * t, 0.025, d - 2 * t, col, cx, H * 0.55, cz));
  }
  // Door hinged on one edge of the front face.
  const pivot = new THREE.Group();
  const dt = 0.035;
  let baseRot: number;
  let sign: number;
  if (alongX) {
    const fz = c.face === "-z" ? c.minZ - dt / 2 : c.maxZ + dt / 2;
    pivot.position.set(c.minX, 0, fz);
    const doorW = w;
    pivot.add(box(doorW, H - 0.04, dt, col, doorW / 2, H / 2, 0));
    pivot.add(box(doorW - 0.16, H - 0.24, 0.01, 0x000000, doorW / 2, H / 2, c.face === "-z" ? -dt / 2 - 0.004 : dt / 2 + 0.004));
    (pivot.children[1] as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
    pivot.add(box(0.04, 0.12, 0.04, 0xd9c27a, doorW - 0.12, H / 2, c.face === "-z" ? -dt : dt));
    baseRot = 0;
    sign = c.face === "-z" ? -1 : 1;
  } else {
    const fx = c.face === "-x" ? c.minX - dt / 2 : c.maxX + dt / 2;
    pivot.position.set(fx, 0, c.minZ);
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

function doorPivot(door: Door): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(door.hinge.x, 0, door.hinge.z);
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
  // Handle
  const hx = dir.x * (door.width - 0.15);
  const hz = dir.z * (door.width - 0.15);
  pivot.add(box(0.06, 0.06, 0.06, 0xd9c27a, hx, 1.05, hz, { emissive: 0x3a3010 }));
  if (door.locked) {
    // Small padlock plate so the basement door reads as locked.
    pivot.add(box(alongX ? 0.18 : t + 0.04, 0.22, alongX ? t + 0.04 : 0.18, 0xc9a23a, hx, 1.3, hz));
  }
  return pivot;
}

const frameTextureLoader = new THREE.TextureLoader();

/**
 * A 3D wooden picture frame: backing, 4 border bars, and the artwork plane
 * set slightly in front of the backing so nothing z-fights. Built facing +z,
 * then turned by `rotY` so the picture faces into the room.
 */
function wallFrame(f: WallFrameConfig): THREE.Group {
  const g = new THREE.Group();
  const border = 0.07;
  const depth = 0.05;
  const outerW = f.width + border * 2;
  const outerH = f.height + border * 2;
  const wood = new THREE.MeshStandardMaterial({ color: f.frameColor ?? 0x5a3418, roughness: 0.55 });

  // Backing: starts a few mm off the wall.
  const backing = new THREE.Mesh(new THREE.BoxGeometry(outerW, outerH, 0.02), wood);
  backing.position.z = 0.004 + 0.01;
  g.add(backing);

  // Four border bars, standing proud of the backing.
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

  // Artwork, just in front of the backing (backing front face is at z = 0.024).
  const texture = frameTextureLoader.load(f.imageUrl);
  texture.colorSpace = THREE.SRGBColorSpace;
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(f.width, f.height),
    // Unlit so the cartoon portrait stays bright and readable in the dim evening light.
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
 * lights on, some off, and some interior rooms lit while others are dark.
 * Values are listed in the order of that house's lamps (porch lamp last).
 */
export const HOUSE_LIGHTS: Record<string, boolean[]> = {
  // 14 Maple Lane: porch on, living room + kitchen on, bedroom dark.
  house1: [true, true, false, true],
  // 27 Cedar Court: porch off, a couple of rooms lit, the rest dark.
  house2: [true, false, false, true, false, false],
  // 88 Shadow Hill: porch on, grand hall lit, most side rooms dark.
  house3: [true, false, true, false, false, true, true],
  // 9 Willow Bend: porch off, living room lit, kitchen + bedroom dark.
  house4: [true, false, false, false],
  // 52 Birch Lane: porch on, mostly lit but one dark room.
  house5: [false, true, true, false, true, true],
  // 120 Hollow Oak Drive: porch off and almost everything dark (creepy).
  house6: [false, false, true, false, false, false, false],
};

/** Which exterior windows glow, per house (cycled if a house has more windows). */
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

export function buildWorld(house: HouseConfig, doors: DoorState[], cabinets: CabinetState[] = []): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1d36);
  scene.fog = house.lots ? new THREE.Fog(0x1f2138, 40, 150) : new THREE.Fog(0x1f2138, 22, 60);

  // Night light: cool moonlit sky, low ambient, plus warm lamps inside.
  // Kept dim so rooms with their lights off are genuinely dark (use the flashlight!).
  scene.add(new THREE.HemisphereLight(0x6f7fb8, 0x2a241c, house.lots ? 0.34 : 0.75));
  const moon = new THREE.DirectionalLight(0x9fb0e6, house.lots ? 0.26 : 0.55);
  moon.position.set(-12, 18, 20);
  scene.add(moon);
  const lampStates = houseLampStates(house);
  // Neighborhood: at most two real PointLights per house (one interior + the porch
  // light) to stay within iPhone WebGL light limits; every other lamp is an
  // emissive shade. Lamps that are switched off are dark shades with no light.
  const litLamps = new Set<Lamp>();
  if (house.lots) {
    for (const lot of house.lots) {
      const inside = house.lamps.filter(
        (l) => l.x >= lot.lot.minX && l.x <= lot.lot.maxX && l.z >= lot.lot.minZ && l.z <= lot.lot.maxZ && lampStates.get(l) !== false,
      );
      const interior = inside.filter((l) => !isPorchLamp(l)).sort((a, b) => b.intensity - a.intensity)[0];
      if (interior) litLamps.add(interior);
      const porch = inside.find((l) => isPorchLamp(l));
      if (porch) litLamps.add(porch);
    }
  } else {
    for (const l of house.lamps) litLamps.add(l);
  }
  for (const l of house.lamps) {
    const on = lampStates.get(l) !== false;
    if (on && litLamps.has(l)) {
      const porch = isPorchLamp(l);
      const p = new THREE.PointLight(l.color, porch ? l.intensity * 1.4 : l.intensity, house.lots ? Math.max(l.distance, porch ? 9 : 14) : l.distance, 1.6);
      p.position.set(l.x, l.y, l.z);
      scene.add(p);
    }
    // Lamp shade (glowing when on, dull and dark when switched off)
    if (on) scene.add(box(0.35, 0.18, 0.35, 0xffe2b0, l.x, l.y + 0.15, l.z, { emissive: 0xffc070 }));
    else scene.add(box(0.35, 0.18, 0.35, 0x4a443c, l.x, l.y + 0.15, l.z));
  }

  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshStandardMaterial({ color: 0x1d2a1c, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  // Floors
  for (const r of house.rooms) {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(r.maxX - r.minX, r.maxZ - r.minZ),
      new THREE.MeshStandardMaterial({ color: FLOOR_COLORS[r.floor], roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((r.minX + r.maxX) / 2, r.floor === "porch" ? 0.06 : 0.01, (r.minZ + r.maxZ) / 2);
    scene.add(floor);
  }
  // Walkway from the gate to the porch
  // Each house (lot) gets its own walkway, steps, and roof.
  const groups: { rooms: typeof house.rooms; doors: Door[]; frontZ: number; houseId: string; south: boolean }[] = house.lots
    ? house.lots.map((lot) => ({
        rooms: house.rooms.filter((r) => {
          const cx = (r.minX + r.maxX) / 2;
          const cz = (r.minZ + r.maxZ) / 2;
          // Lots on opposite sides of the street share x ranges, so also match z.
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
      }))
    : [{ rooms: house.rooms, doors: house.doors, frontZ: house.bounds.maxZ, houseId: house.id, south: false }];
  for (const g of groups) {
    const porch = g.rooms.find((r) => r.floor === "porch");
    const frontDoor = g.doors.find((d) => d.id === "front" || d.id.endsWith(":front"));
    const pathX = frontDoor ? frontDoor.hinge.x + frontDoor.width / 2 : 0;
    if (g.south) {
      // Across the street: the porch faces -z, toward the south sidewalk.
      const porchFront = porch ? porch.minZ : house.street!.southFrontZ;
      const endZ = house.street!.farSidewalkEndZ;
      scene.add(box(1.6, 0.03, Math.max(1, porchFront - endZ - 0.3), 0x8d8a80, pathX, 0.015, (porchFront + endZ) / 2));
      scene.add(box(2.0, 0.06, 0.4, 0x6a4c32, pathX, 0.03, porchFront - 0.2));
    } else {
      const porchFront = porch ? porch.maxZ : g.frontZ;
      const endZ = house.street ? house.street.sidewalkEndZ : g.frontZ;
      scene.add(box(1.6, 0.03, Math.max(1, endZ - porchFront - 0.3), 0x8d8a80, pathX, 0.015, (porchFront + endZ) / 2));
      // Porch steps
      scene.add(box(2.0, 0.06, 0.4, 0x6a4c32, pathX, 0.03, porchFront + 0.2));
    }
  }

  // Walls and fences
  for (const w of house.walls) {
    if (w.kind === "fence") {
      const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
      const len = alongX ? w.maxX - w.minX : w.maxZ - w.minZ;
      const cx = (w.minX + w.maxX) / 2;
      const cz = (w.minZ + w.maxZ) / 2;
      const color = w.color ?? 0x8a6a48;
      scene.add(box(alongX ? len : 0.06, 0.12, alongX ? 0.06 : len, color, cx, 0.95, cz));
      scene.add(box(alongX ? len : 0.06, 0.12, alongX ? 0.06 : len, color, cx, 0.5, cz));
      const n = Math.max(1, Math.round(len / 0.35));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = alongX ? w.minX + t * len : cx;
        const z = alongX ? cz : w.minZ + t * len;
        scene.add(box(0.12, 1.2, 0.12, color, x, 0.6, z));
      }
    } else if (w.kind === "low") {
      // Porch railing: thin top rail on small posts.
      const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
      const len = alongX ? w.maxX - w.minX : w.maxZ - w.minZ;
      const cx = (w.minX + w.maxX) / 2;
      const cz = (w.minZ + w.maxZ) / 2;
      const color = w.color ?? 0xe8e0d0;
      scene.add(box(alongX ? len : 0.1, 0.08, alongX ? 0.1 : len, color, cx, 0.95, cz));
      const n = Math.max(1, Math.round(len / 0.4));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        scene.add(box(0.07, 0.9, 0.07, color, alongX ? w.minX + t * len : cx, 0.5, alongX ? cz : w.minZ + t * len));
      }
    } else if (w.id.startsWith("boundary-")) {
      // Invisible neighborhood edge: collision only.
    } else {
      scene.add(rectBox(w, WALL_HEIGHT, 0, w.color ?? 0xcdbfa6));
      // Baseboard
      const b = rectBox(w, 0.12, 0, 0x5a4636);
      b.scale.set(1.02, 1, 1.02);
      scene.add(b);
    }
  }

  // Door frames (lintels above each doorway)
  for (const d of house.doors) {
    const dir = AXIS_DIR[d.axis];
    const alongX = Math.abs(dir.x) > 0.5;
    const cx = d.hinge.x + (dir.x * d.width) / 2;
    const cz = d.hinge.z + (dir.z * d.width) / 2;
    scene.add(
      box(alongX ? d.width + 0.2 : 0.26, WALL_HEIGHT - 2.15, alongX ? 0.26 : d.width + 0.2, 0xcdbfa6, cx, 2.15 + (WALL_HEIGHT - 2.15) / 2, cz),
    );
  }

  // Roof sized to each house's footprint
  for (const g of groups) {
  const indoors = g.rooms.filter((r) => r.floor !== "grass" && r.floor !== "porch");
  const hx0 = Math.min(...indoors.map((r) => r.minX));
  const hx1 = Math.max(...indoors.map((r) => r.maxX));
  const hz0 = Math.min(...indoors.map((r) => r.minZ));
  const hz1 = Math.max(...indoors.map((r) => r.maxZ));
  const porch = g.rooms.find((r) => r.floor === "porch");
    const rw = hx1 - hx0 + 0.8;
    const rd = hz1 - hz0 + 0.8;
    const rcx = (hx0 + hx1) / 2;
    const rcz = (hz0 + hz1) / 2;
    scene.add(box(rw, 0.3, rd, 0x3a2d2a, rcx, WALL_HEIGHT + 0.15, rcz));
    const ROOF_COLORS: Record<string, number> = { house3: 0x2a2430, house4: 0x4a3a2a, house5: 0x2c3440, house6: 0x3a2420 };
    const roofMat = new THREE.MeshStandardMaterial({ color: ROOF_COLORS[g.houseId] ?? 0x3b2c2a, roughness: 0.9 });
    const halfD = rd / 2;
    const rise = Math.min(2.4, halfD * 0.34);
    const slope = Math.atan2(rise, halfD);
    const slabLen = Math.hypot(halfD, rise) + 0.2;
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.18, slabLen), roofMat);
      slab.rotation.x = side * slope;
      slab.position.set(rcx, WALL_HEIGHT + 0.3 + rise / 2, rcz + side * (halfD / 2));
      scene.add(slab);
    }
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfD + 0.2, 0);
    gableShape.lineTo(halfD - 0.2, 0);
    gableShape.lineTo(0, rise - 0.05);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false });
    for (const x of [hx0 - 0.2, hx1]) {
      const g = new THREE.Mesh(gableGeo, new THREE.MeshStandardMaterial({ color: 0xbdae96, roughness: 0.9 }));
      g.rotation.y = Math.PI / 2;
      g.position.set(x + 0.2, WALL_HEIGHT + 0.3, rcz);
      scene.add(g);
    }
    scene.add(box(0.8, 1.6, 0.8, 0x5a3a30, rcx + rw * 0.28, WALL_HEIGHT + rise * 0.6 + 0.6, rcz - rd * 0.22));
    // Porch roof and posts
    if (porch) {
      const pw = porch.maxX - porch.minX + 0.4;
      const pcx = (porch.minX + porch.maxX) / 2;
      scene.add(box(pw, 0.18, porch.maxZ - porch.minZ + 0.3, 0x3a2d2a, pcx, 2.6, (porch.minZ + porch.maxZ) / 2));
      for (const x of [porch.minX + 0.1, porch.maxX - 0.1]) scene.add(box(0.16, 2.55, 0.16, 0xe8e0d0, x, 1.3, porch.maxZ - 0.1));
    }

  }

  // Windows: warm glow on the outside faces of the exterior walls
  let winIndex = 0;
  const win = (x: number, y: number, z: number, w: number, h: number, alongX: boolean, lit = true) => {
    scene.add(box(alongX ? w + 0.16 : 0.08, h + 0.16, alongX ? 0.08 : w + 0.16, 0xe8e0d0, x, y, z));
    if (lit) scene.add(box(alongX ? w : 0.1, h, alongX ? 0.1 : w, 0xffc878, x, y, z, { emissive: 0xffa94d }));
    else {
      // Dark window: the room behind it has its lights off.
      scene.add(box(alongX ? w : 0.1, h, alongX ? 0.1 : w, 0x141a2c, x, y, z, { emissive: 0x0a0e1c }));
      // Mullions so dark windows still read as windows.
      scene.add(box(alongX ? 0.06 : 0.12, h, alongX ? 0.12 : 0.06, 0xe8e0d0, x, y, z));
      scene.add(box(alongX ? w : 0.12, 0.06, alongX ? 0.12 : w, 0xe8e0d0, x, y, z));
    }
  };
  const indoors = house.rooms.filter((r) => r.floor !== "grass" && r.floor !== "porch");
  const rcx = 0;
  const rcz = 0;
  const doorGaps = house.doors.map((d) => {
    const dir = AXIS_DIR[d.axis];
    return { x: d.hinge.x + (dir.x * d.width) / 2, z: d.hinge.z + (dir.z * d.width) / 2 };
  });
  for (const w of house.walls) {
    if (w.kind !== "wall" || !/(^|:)ext-/.test(w.id)) continue;
    const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
    const len = alongX ? w.maxX - w.minX : w.maxZ - w.minZ;
    if (len < 3) continue;
    const n = Math.max(1, Math.floor(len / 4.5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = alongX ? w.minX + t * len : (w.minX + w.maxX) / 2;
      const z = alongX ? (w.minZ + w.maxZ) / 2 : w.minZ + t * len;
      if (doorGaps.some((g) => Math.hypot(g.x - x, g.z - z) < 1.8)) continue;
      // Push slightly outward from the house center.
      const lot = house.lots?.find((l) => x >= l.lot.minX - 1 && x <= l.lot.maxX + 1);
      const ccx = lot ? (lot.lot.minX + lot.lot.maxX) / 2 : rcx;
      const lotRooms = lot ? house.rooms.filter((r) => (r.minX + r.maxX) / 2 >= lot.lot.minX && (r.minX + r.maxX) / 2 <= lot.lot.maxX && r.floor !== "grass" && r.floor !== "porch") : indoors;
      const ccz = lotRooms.length ? (Math.min(...lotRooms.map((r) => r.minZ)) + Math.max(...lotRooms.map((r) => r.maxZ))) / 2 : rcz;
      const ox = alongX ? 0 : x < ccx ? -0.02 : 0.02;
      const oz = alongX ? (z < ccz ? -0.02 : 0.02) : 0;
      const hid = lot?.houseId ?? house.id;
      win(x + ox, 1.6, z + oz, 1.5, 1.15, alongX, windowLit(hid, winIndex++));
    }
  }

  // Closets: tall wooden wardrobes, hollow inside, with louvered doors left ajar
  // so you can peek in (and see a key hidden on the closet floor).
  for (const c of house.closets) addCloset(scene, c);

  for (const f of house.furniture) addFurniture(scene, f);

  // Doors
  const views: DoorView[] = doors.map((state) => {
    const pivot = doorPivot(state.door);
    scene.add(pivot);
    return { state, pivot };
  });

  if (house.street) addStreet(scene, house);

  // Neighboring houses in the distance (future houses will go here)
  for (const [x, z] of house.lots ? [] : [[-22, 4], [22, 2], [-20, 24], [20, 26]] as const) {
    scene.add(box(9, 5, 8, 0x23263a, x, 2.5, z));
    const r = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 9.4, 3), new THREE.MeshStandardMaterial({ color: 0x1a1a26, flatShading: true }));
    r.rotation.z = Math.PI / 2;
    r.rotation.y = Math.PI / 2; // point up
    r.scale.set(1, 1, 0.6);
    r.position.set(x, 6.2, z);
    scene.add(r);
    scene.add(box(1.2, 1.0, 0.1, 0xffc878, x + 1.5, 2.2, z + (z > 17 ? -4.05 : 4.05), { emissive: 0xcc7a2a }));
  }

  // Framed pictures on the walls
  for (const f of house.wallFrames ?? []) scene.add(wallFrame(f));

  const cabinetViews = cabinets.map((c) => addCabinet(scene, c));

  // Keys and Easter eggs: small glowing props that bob gently.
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
    const baseY = (item.y ?? 0.8) + 0.22;
    group.position.set(item.x, baseY, item.z);
    scene.add(group);
    props.push({ id: item.id, group, baseY, spin: true });
  }
  for (const egg of house.easterEggs ?? []) {
    const group = eggProp(egg.kind);
    const baseY = (egg.y ?? 0.8) + (egg.kind === "photo" ? 0 : 0.14);
    group.position.set(egg.x, baseY, egg.z);
    scene.add(group);
    props.push({ id: egg.id, group, baseY, spin: egg.kind !== "photo" });
  }

  return {
    scene,
    doors: views,
    setKey(item) {
      if (!runKeyProp) return;
      if (!item) {
        runKeyProp.group.visible = false;
        runKeyProp.id = "run-key-none";
        return;
      }
      runKeyProp.id = item.id;
      runKeyProp.baseY = (item.y ?? 0.1) + 0.07;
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
  // Grass strips between lots and behind the far sidewalk
  plane(st.frontZ, st.sidewalkEndZ, 0x9a978e, 0.02); // near sidewalk
  plane(st.roadEndZ + 0.25, st.farSidewalkEndZ, 0x9a978e, 0.02); // far sidewalk
  scene.add(box(w, 0.14, 0.25, 0xb5b1a6, cx, 0.07, st.sidewalkEndZ + 0.125)); // near curb
  scene.add(box(w, 0.14, 0.25, 0xb5b1a6, cx, 0.07, st.roadEndZ + 0.125)); // far curb
  plane(st.roadStartZ, st.roadEndZ, 0x2b2c31, 0.005);
  const mid = (st.roadStartZ + st.roadEndZ) / 2;
  for (let x = st.minX + 2; x < st.maxX - 2; x += 6) scene.add(box(3, 0.02, 0.18, 0xd8c36a, x + 1.5, 0.012, mid));
  if (!(house.lots ?? []).some((l) => l.side === "south")) plane(st.farSidewalkEndZ, st.farSidewalkEndZ + 3.2, 0x24361f, 0.0);

  // Streetlamps: emissive globes, plus just two real lights for the whole street.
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

  // Yard signposts with the address, beside each front walkway.
  for (const lot of house.lots ?? []) {
    const fd = house.doors.find((d) => d.id === lot.houseId + ":front");
    const px = fd ? fd.hinge.x + fd.width / 2 : lot.frontDoor.x;
    const sx = px + 4.2;
    const south = lot.side === "south";
    const sz = south ? lot.lot.minZ + 0.6 : lot.lot.maxZ - 0.6;
    // Pole sits just behind the board (away from the street) so it never covers the address.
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

import * as THREE from "three";
import { AXIS_DIR } from "./game/collision";
import type { DoorState } from "./game/player";
import type { Door, Furniture, HouseConfig, Rect } from "./game/houses/types";

export const WALL_HEIGHT = 2.8;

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
  update(doors: DoorState[]): void;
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
      scene.add(rectBox(f, 0.35, 0, 0x4a3424));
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

export function buildWorld(house: HouseConfig, doors: DoorState[]): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1d36);
  scene.fog = new THREE.Fog(0x1f2138, 22, 60);

  // Evening light: cool sky, dim ambient, plus warm lamps inside.
  scene.add(new THREE.HemisphereLight(0x6f7fb8, 0x2a241c, 0.75));
  const moon = new THREE.DirectionalLight(0x9fb0e6, 0.55);
  moon.position.set(-12, 18, 20);
  scene.add(moon);
  for (const l of house.lamps) {
    const p = new THREE.PointLight(l.color, l.intensity, l.distance, 1.6);
    p.position.set(l.x, l.y, l.z);
    scene.add(p);
    // Lamp shade
    scene.add(box(0.35, 0.18, 0.35, 0xffe2b0, l.x, l.y + 0.15, l.z, { emissive: 0xffc070 }));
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
  scene.add(box(1.6, 0.03, 9.8, 0x8d8a80, -2.6, 0.015, 11.9));
  // Porch steps
  scene.add(box(2.0, 0.06, 0.4, 0x6a4c32, -2.6, 0.03, 7.2));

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

  // Roof and porch roof
  scene.add(box(15.0, 0.3, 12.0, 0x3a2d2a, 0, WALL_HEIGHT + 0.15, -0.5));
  // Pitched roof: two slanted slabs meeting at a ridge, plus gable ends.
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b2c2a, roughness: 0.9 });
  const slope = Math.atan2(2.0, 6.0);
  const slabLen = Math.hypot(6.0, 2.0) + 0.2;
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.18, slabLen), roofMat);
    slab.rotation.x = side * slope;
    slab.position.set(0, WALL_HEIGHT + 0.3 + 1.0, -0.5 + side * 3.0);
    scene.add(slab);
  }
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-5.8, 0);
  gableShape.lineTo(5.8, 0);
  gableShape.lineTo(0, 1.95);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false });
  for (const x of [-7.2, 7.0]) {
    const g = new THREE.Mesh(gableGeo, new THREE.MeshStandardMaterial({ color: 0xbdae96, roughness: 0.9 }));
    g.rotation.y = Math.PI / 2;
    g.position.set(x + 0.2, WALL_HEIGHT + 0.3, -0.5);
    scene.add(g);
  }
  scene.add(box(0.8, 1.6, 0.8, 0x5a3a30, 4.5, WALL_HEIGHT + 1.6, -3.5));
  // Porch roof and posts
  scene.add(box(6.4, 0.18, 2.3, 0x3a2d2a, 0, 2.6, 6.1));
  for (const x of [-2.9, 2.9]) scene.add(box(0.16, 2.55, 0.16, 0xe8e0d0, x, 1.3, 6.9));

  // Windows: warm glow on the front, side, and back walls
  const win = (x: number, y: number, z: number, w: number, h: number, alongX: boolean) => {
    scene.add(box(alongX ? w + 0.16 : 0.08, h + 0.16, alongX ? 0.08 : w + 0.16, 0xe8e0d0, x, y, z));
    scene.add(
      box(alongX ? w : 0.1, h, alongX ? 0.1 : w, 0xffc878, x, y, z, { emissive: 0xffa94d }),
    );
  };
  win(-3.8, 1.6, 5.22, 1.6, 1.2, true);
  win(3.8, 1.6, 5.22, 1.6, 1.2, true);
  win(-7.22, 1.6, -3.5, 1.4, 1.1, false);
  win(7.22, 1.6, 2.0, 1.4, 1.1, false);
  win(-2.0, 1.6, -6.22, 1.6, 1.1, true);

  // Closets: tall wooden wardrobes with slatted doors
  for (const c of house.closets) {
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const cx = (c.minX + c.maxX) / 2;
    const cz = (c.minZ + c.maxZ) / 2;
    scene.add(box(w, 2.3, d, 0x5a3a22, cx, 1.15, cz));
    const facesPlusX = c.exit.x > cx;
    const fx = facesPlusX ? c.maxX + 0.01 : c.minX - 0.01;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const z = c.minZ + 0.12 + ((d - 0.24) * i) / (n - 1);
      scene.add(box(0.03, 2.0, 0.06, 0x2a1a0e, fx, 1.15, z));
    }
    scene.add(box(0.05, 0.05, 0.18, 0xd9c27a, fx + (facesPlusX ? 0.02 : -0.02), 1.1, cz));
  }

  for (const f of house.furniture) addFurniture(scene, f);

  // Doors
  const views: DoorView[] = doors.map((state) => {
    const pivot = doorPivot(state.door);
    scene.add(pivot);
    return { state, pivot };
  });

  // Neighboring houses in the distance (future houses will go here)
  for (const [x, z] of [[-22, 4], [22, 2], [-20, 24], [20, 26]] as const) {
    scene.add(box(9, 5, 8, 0x23263a, x, 2.5, z));
    const r = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 9.4, 3), new THREE.MeshStandardMaterial({ color: 0x1a1a26, flatShading: true }));
    r.rotation.z = Math.PI / 2;
    r.rotation.y = Math.PI / 2; // point up
    r.scale.set(1, 1, 0.6);
    r.position.set(x, 6.2, z);
    scene.add(r);
    scene.add(box(1.2, 1.0, 0.1, 0xffc878, x + 1.5, 2.2, z + (z > 17 ? -4.05 : 4.05), { emissive: 0xcc7a2a }));
  }

  return {
    scene,
    doors: views,
    update(states) {
      for (const v of views) {
        const s = states.find((x) => x.door.id === v.state.door.id) ?? v.state;
        v.pivot.rotation.y = -s.door.swing * s.open * (Math.PI / 2);
      }
    },
  };
}

import * as THREE from "three";
import type { NeighborAI } from "./neighborAi";
import { FLOOR_HEIGHT } from "../houses/types";
import type { NeighborConfig } from "./types";

export interface NeighborView {
  group: THREE.Group;
  update(ai: NeighborAI, dt: number, time: number): void;
}

export type NeighborLook =
  | "grump"
  | "sprinter"
  | "watcher"
  | "prowler"
  | "nora"
  | "coach"
  | "colonel"
  | "butler";

/** Which creepy design a neighbor uses (by personality, falling back to name). */
export function neighborLook(config: NeighborConfig): NeighborLook {
  const p = (config.personality ?? "").toLowerCase();
  const n = config.name.toLowerCase();
  if (p === "sprinter" || n.includes("sprinter")) return "sprinter";
  if (p === "watcher" || n.includes("watcher")) return "watcher";
  if (p === "prowler" || n.includes("prowler")) return "prowler";
  if (p === "nosy" || n.includes("nora")) return "nora";
  if (p === "coach" || p === "gardener" || n.includes("coach")) return "coach";
  if (p === "host" || n.includes("mustardseed")) return "colonel";
  if (p === "butler" || n.includes("butler")) return "butler";
  return "grump";
}

interface LookSpec {
  /** Overall scale (height). */
  scale: number;
  /** Body width multiplier. */
  width: number;
  /** Forward hunch (radians). */
  hunch: number;
  skin: number;
  coat: number;
  pants: number;
  eye: number;
  eyeChase: number;
  legLen: number;
  armLen: number;
}

const LOOKS: Record<NeighborLook, LookSpec> = {
  grump: { scale: 0.96, width: 1.35, hunch: 0.05, skin: 0xd9a58a, coat: 0xb9b0a0, pants: 0x3a3028, eye: 0xffb020, eyeChase: 0xff3a10, legLen: 0.8, armLen: 0.66 },
  sprinter: { scale: 1.1, width: 0.78, hunch: 0.38, skin: 0xcfcfc4, coat: 0x1d2228, pants: 0x14181c, eye: 0xf4f0a0, eyeChase: 0xfff27a, legLen: 1.0, armLen: 0.8 },
  watcher: { scale: 1.22, width: 1.0, hunch: 0.0, skin: 0xb8bcc8, coat: 0x23201e, pants: 0x161414, eye: 0xbfe8ff, eyeChase: 0xffffff, legLen: 0.95, armLen: 0.74 },
  prowler: { scale: 0.9, width: 1.05, hunch: 0.62, skin: 0x8f9a86, coat: 0x1a1c1a, pants: 0x121312, eye: 0x3dff6a, eyeChase: 0xa0ff60, legLen: 0.78, armLen: 0.78 },
  nora: { scale: 1.08, width: 0.72, hunch: 0.12, skin: 0xe0cfc4, coat: 0x3a2a44, pants: 0x2a2230, eye: 0xff8ad8, eyeChase: 0xff3a8a, legLen: 0.98, armLen: 0.74 },
  coach: { scale: 1.06, width: 1.55, hunch: 0.1, skin: 0xc99a7a, coat: 0x5a1a1a, pants: 0x2a2a30, eye: 0xff5a1a, eyeChase: 0xff1a00, legLen: 0.86, armLen: 0.7 },
  colonel: { scale: 1.0, width: 1.05, hunch: -0.06, skin: 0xd8b090, coat: 0x3b3a2a, pants: 0x2a2820, eye: 0xffd060, eyeChase: 0xff4020, legLen: 0.86, armLen: 0.68 },
  butler: { scale: 1.16, width: 0.66, hunch: 0.08, skin: 0xd6d6d0, coat: 0x0e0e12, pants: 0x0a0a0e, eye: 0xe8f4ff, eyeChase: 0xffffff, legLen: 1.02, armLen: 0.82 },
};

function part(w: number, h: number, d: number, color: number, rough = 0.8): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true }),
  );
}

function glowEye(color: number, size = 0.055): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(size, size, 0.025),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.3 }),
  );
}

/**
 * Distinct, creepy low-poly neighbors. Each look has its own silhouette,
 * proportions, pale/shadowy face, glowing eyes, mouth, outfit, and accessories.
 * The model faces -z (same as the player's yaw 0).
 */
export function buildNeighbor(config: NeighborConfig): NeighborView {
  const look = neighborLook(config);
  const spec = LOOKS[look];
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.scale.set(spec.width, spec.scale, 1);

  const hipY = spec.legLen + 0.08;
  const torsoH = 0.78;
  const shoulderY = hipY + torsoH - 0.04;
  const headY = shoulderY + 0.26;

  // Legs (pivot at the hip)
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  const legW = look === "butler" ? 0.11 : look === "coach" ? 0.22 : 0.17;
  for (const [leg, x] of [[legL, -0.12], [legR, 0.12]] as const) {
    const m = part(legW, spec.legLen, 0.2, spec.pants);
    m.position.y = -spec.legLen / 2;
    leg.add(m);
    const shoe = part(legW + 0.03, 0.1, 0.3, 0x14110f);
    shoe.position.set(0, -spec.legLen - 0.02, -0.05);
    leg.add(shoe);
    leg.position.set(x * (look === "coach" ? 1.3 : 1), hipY, 0);
    body.add(leg);
  }

  // Upper body group so hunched characters lean forward from the waist.
  const upper = new THREE.Group();
  upper.position.y = hipY;
  upper.rotation.x = -spec.hunch;
  body.add(upper);
  const uy = (y: number) => y - hipY;

  const torsoW = look === "coach" ? 0.66 : look === "grump" ? 0.6 : look === "butler" ? 0.4 : 0.5;
  const torso = part(torsoW, torsoH, 0.3, spec.coat);
  torso.position.y = uy(hipY + torsoH / 2);
  upper.add(torso);

  // Arms (pivot at the shoulder). Right arm holds the flashlight.
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const armW = look === "coach" ? 0.2 : look === "butler" || look === "sprinter" ? 0.1 : 0.14;
  for (const [arm, x] of [[armL, -1], [armR, 1]] as const) {
    const m = part(armW, spec.armLen, 0.15, spec.coat);
    m.position.y = -spec.armLen / 2;
    arm.add(m);
    const hand = part(0.12, 0.13, 0.12, spec.skin);
    hand.position.y = -spec.armLen - 0.05;
    arm.add(hand);
    arm.position.set(x * (torsoW / 2 + armW / 2 + 0.01), uy(shoulderY), 0);
    upper.add(arm);
  }

  // Head and face
  const headW = look === "butler" ? 0.26 : look === "grump" ? 0.34 : 0.3;
  const head = part(headW, 0.34, 0.3, spec.skin);
  head.position.y = uy(headY);
  upper.add(head);
  const faceZ = -0.155;
  const eyes: THREE.Mesh[] = [];
  const eyeY = uy(headY + 0.05);
  const eyeGap = look === "sprinter" ? 0.085 : 0.07;
  const eyeSize = look === "sprinter" || look === "nora" ? 0.07 : look === "butler" ? 0.035 : 0.055;
  if (look === "butler") {
    for (const x of [-eyeGap, eyeGap]) {
      const socket = part(0.09, 0.08, 0.02, 0x050505);
      socket.position.set(x, eyeY, faceZ);
      upper.add(socket);
    }
  }
  for (const x of [-eyeGap, eyeGap]) {
    const eye = glowEye(spec.eye, eyeSize);
    eye.position.set(x, eyeY, faceZ - (look === "butler" ? 0.012 : 0));
    upper.add(eye);
    eyes.push(eye);
  }

  // Mouths: grin, grimace, or thin line
  const mouthY = uy(headY - 0.1);
  if (look === "sprinter" || look === "prowler" || look === "nora") {
    const grin = part(0.2, 0.035, 0.02, 0x1a0505);
    grin.position.set(0, mouthY, faceZ);
    upper.add(grin);
    for (let i = -2; i <= 2; i++) {
      const tooth = part(0.028, 0.04, 0.022, 0xe8e4d0);
      tooth.position.set(i * 0.036, mouthY - 0.005, faceZ - 0.004);
      upper.add(tooth);
    }
  } else if (look === "grump" || look === "coach") {
    const frown = part(0.16, 0.035, 0.02, 0x2a0c0c);
    frown.position.set(0, mouthY - 0.01, faceZ);
    frown.rotation.z = 0;
    upper.add(frown);
    for (const s of [-1, 1]) {
      const corner = part(0.035, 0.05, 0.02, 0x2a0c0c);
      corner.position.set(s * 0.085, mouthY - 0.035, faceZ);
      upper.add(corner);
    }
  } else {
    const line = part(0.14, 0.025, 0.02, 0x2a1414);
    line.position.set(0, mouthY, faceZ);
    upper.add(line);
  }

  // ---- Character details ----
  if (look === "grump") {
    // Stained apron over a dirty shirt, thick angry furrowed brows, stubble jaw
    const apron = part(0.46, 0.7, 0.04, 0xd8d0bc);
    apron.position.set(0, uy(hipY + 0.36), -0.17);
    upper.add(apron);
    for (const [x, y, s] of [[-0.1, 0.3, 0.1], [0.08, 0.18, 0.13], [0.02, 0.5, 0.07]] as const) {
      const stain = part(s, s * 0.8, 0.045, 0x6e1a14);
      stain.position.set(x, uy(hipY + y), -0.175);
      upper.add(stain);
    }
    for (const s of [-1, 1]) {
      const brow = part(0.13, 0.045, 0.03, 0x1e140e);
      brow.position.set(s * 0.075, eyeY + 0.065, faceZ - 0.01);
      brow.rotation.z = s * 0.45; // furrowed: inner ends down
      upper.add(brow);
    }
    const jaw = part(0.3, 0.08, 0.28, 0x6a5648);
    jaw.position.set(0, uy(headY - 0.15), -0.01);
    upper.add(jaw);
    const bald = part(0.3, 0.05, 0.26, 0x3a2a20);
    bald.position.set(0, uy(headY + 0.15), 0.04);
    upper.add(bald);
  } else if (look === "sprinter") {
    // Tattered dark tracksuit with torn strips, sunken cheeks
    const stripe = part(0.06, torsoH, 0.31, 0x8a1e1e);
    stripe.position.set(0, uy(hipY + torsoH / 2), 0);
    upper.add(stripe);
    for (const [x, y] of [[-0.2, 0.1], [0.18, 0.25], [-0.12, -0.02]] as const) {
      const tear = part(0.07, 0.16, 0.02, 0x0a0a0c);
      tear.position.set(x, uy(hipY + y + 0.1), -0.16);
      tear.rotation.z = 0.3;
      upper.add(tear);
    }
    for (const s of [-1, 1]) {
      const cheek = part(0.05, 0.12, 0.02, 0x8a8a80);
      cheek.position.set(s * 0.11, uy(headY - 0.03), faceZ + 0.005);
      upper.add(cheek);
    }
    const hair = part(0.31, 0.08, 0.31, 0x0c0c0e);
    hair.position.set(0, uy(headY + 0.17), 0.01);
    upper.add(hair);
  } else if (look === "watcher") {
    // Long trench coat & wide-brimmed hat; eyes glow under the brim
    const coat = part(0.58, 0.9, 0.38, spec.coat);
    coat.position.y = uy(hipY + 0.05);
    upper.add(coat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.9, flatShading: true }));
    brim.position.y = uy(headY + 0.15);
    upper.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.9, flatShading: true }));
    crown.position.y = uy(headY + 0.28);
    upper.add(crown);
    const shadow = part(0.3, 0.1, 0.02, 0x0a0a0c);
    shadow.position.set(0, eyeY + 0.01, faceZ + 0.004);
    upper.add(shadow);
    for (const e of eyes) e.position.z = faceZ - 0.012;
  } else if (look === "prowler") {
    // Hooded dark cloak
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.25, 7), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95, flatShading: true }));
    cloak.position.y = uy(hipY + 0.25);
    upper.add(cloak);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.5, 7), new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.95, flatShading: true }));
    hood.position.set(0, uy(headY + 0.14), 0.03);
    upper.add(hood);
    const hoodShade = part(0.28, 0.2, 0.02, 0x050506);
    hoodShade.position.set(0, uy(headY + 0.06), faceZ + 0.006);
    upper.add(hoodShade);
    for (const e of eyes) e.position.z = faceZ - 0.012;
  } else if (look === "nora") {
    // Oversized round glasses with glowing lenses, bun hair, long cardigan
    const cardigan = part(0.46, 0.95, 0.34, spec.coat);
    cardigan.position.y = uy(hipY + 0.1);
    upper.add(cardigan);
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(
        new THREE.TorusGeometry(0.075, 0.014, 6, 14),
        new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 }),
      );
      lens.position.set(s * eyeGap, eyeY, faceZ - 0.03);
      upper.add(lens);
      const glass = new THREE.Mesh(
        new THREE.CircleGeometry(0.07, 12),
        new THREE.MeshStandardMaterial({ color: spec.eye, emissive: spec.eye, emissiveIntensity: 0.9, transparent: true, opacity: 0.55 }),
      );
      glass.position.set(s * eyeGap, eyeY, faceZ - 0.028);
      upper.add(glass);
    }
    const bridge = part(0.05, 0.012, 0.012, 0x222222);
    bridge.position.set(0, eyeY, faceZ - 0.03);
    upper.add(bridge);
    const hair = part(0.32, 0.2, 0.32, 0x2a1e1a);
    hair.position.set(0, uy(headY + 0.1), 0.02);
    upper.add(hair);
    const bun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), new THREE.MeshStandardMaterial({ color: 0x2a1e1a, roughness: 0.9, flatShading: true }));
    bun.position.set(0, uy(headY + 0.12), 0.2);
    upper.add(bun);
  } else if (look === "coach") {
    // Broad shoulders, varsity jacket with pale sleeves, baseball cap
    for (const s of [-1, 1]) {
      const shoulder = part(0.26, 0.2, 0.34, 0x4a1414);
      shoulder.position.set(s * 0.42, uy(shoulderY - 0.02), 0);
      upper.add(shoulder);
    }
    const chest = part(0.2, 0.2, 0.02, 0xe0d8c0);
    chest.position.set(0, uy(shoulderY - 0.2), -0.16);
    upper.add(chest);
    const cap = part(0.34, 0.1, 0.34, 0x1c2a4a);
    cap.position.y = uy(headY + 0.19);
    upper.add(cap);
    const brim = part(0.3, 0.025, 0.18, 0x1c2a4a);
    brim.position.set(0, uy(headY + 0.15), -0.24);
    upper.add(brim);
    for (const s of [-1, 1]) {
      const brow = part(0.11, 0.035, 0.03, 0x1e140e);
      brow.position.set(s * 0.075, eyeY + 0.06, faceZ - 0.01);
      brow.rotation.z = s * 0.35;
      upper.add(brow);
    }
  } else if (look === "colonel") {
    // Crooked handlebar mustache, gleaming monocle, dark coat with brass buttons
    for (const s of [-1, 1]) {
      const stache = part(0.13, 0.035, 0.03, 0x2b1d14);
      stache.position.set(s * 0.07, uy(headY - 0.05), faceZ - 0.005);
      stache.rotation.z = s * (s < 0 ? 0.35 : 0.1); // crooked
      upper.add(stache);
      const tip = part(0.03, 0.07, 0.03, 0x2b1d14);
      tip.position.set(s * 0.14, uy(headY - 0.02), faceZ - 0.005);
      upper.add(tip);
    }
    const monocle = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.012, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xe8c860, metalness: 0.8, roughness: 0.25, emissive: 0x6a5420 }),
    );
    monocle.position.set(eyeGap, eyeY, faceZ - 0.03);
    upper.add(monocle);
    for (const y of [0.55, 0.38, 0.21]) {
      const btn = part(0.04, 0.04, 0.02, 0xd8b040);
      btn.position.set(0.08, uy(hipY + y), -0.16);
      upper.add(btn);
    }
    const collar = part(0.3, 0.08, 0.32, 0x5a1a1a);
    collar.position.y = uy(shoulderY + 0.02);
    upper.add(collar);
    const cap = part(0.32, 0.09, 0.32, 0x2a2820);
    cap.position.y = uy(headY + 0.2);
    upper.add(cap);
  } else if (look === "butler") {
    // Black tuxedo with pale bow tie and shirt front
    const shirt = part(0.16, 0.42, 0.02, 0xe8e4dc);
    shirt.position.set(0, uy(shoulderY - 0.24), -0.155);
    upper.add(shirt);
    for (const s of [-1, 1]) {
      const bow = part(0.08, 0.05, 0.03, 0xf0ece4);
      bow.position.set(s * 0.045, uy(shoulderY - 0.02), -0.17);
      upper.add(bow);
    }
    const knot = part(0.03, 0.04, 0.035, 0xd8d4cc);
    knot.position.set(0, uy(shoulderY - 0.02), -0.17);
    upper.add(knot);
    const hair = part(0.27, 0.06, 0.3, 0x0a0a0c);
    hair.position.set(0, uy(headY + 0.17), 0);
    upper.add(hair);
    for (const s of [-1, 1]) {
      const cheek = part(0.04, 0.14, 0.02, 0x9a9a96);
      cheek.position.set(s * 0.1, uy(headY - 0.04), faceZ + 0.004);
      upper.add(cheek);
    }
  }

  // Flashlight in the right hand, pointing forward and slightly down
  const flash = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.045, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: 0x333338, roughness: 0.5 }),
  );
  handle.rotation.x = Math.PI / 2;
  flash.add(handle);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.05, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff4cc, emissive: 0xffe6a0, emissiveIntensity: 2 }),
  );
  lens.rotation.y = Math.PI;
  lens.position.z = -0.135;
  flash.add(lens);
  flash.position.set(0.36, hipY + 0.06, -0.42);
  flash.rotation.x = -0.12;
  upper.add(flash);

  const spot = new THREE.SpotLight(0xffe2a8, 40, 14, 0.42, 0.55, 1.2);
  spot.position.set(0, 0, -0.15);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -0.9, -7);
  flash.add(spot);
  flash.add(spotTarget);
  spot.target = spotTarget;

  const beamLen = 6;
  const beamGeo = new THREE.ConeGeometry(1.5, beamLen, 18, 1, true);
  beamGeo.translate(0, -beamLen / 2, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe2a8,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, 0, -0.15);
  beam.rotation.x = -0.12;
  flash.add(beam);

  // Alert badge ("!") above his head while chasing
  const badge = new THREE.Group();
  const badgeMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.06), badgeMat);
  bar.position.y = 0.1;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.06), badgeMat);
  dot.position.y = -0.14;
  badge.add(bar, dot);
  const badgeY = (headY + 0.65) * spec.scale;
  badge.position.y = badgeY;
  badge.visible = false;
  group.add(badge);

  const calm = new THREE.Color(0xffe2a8);
  const alert = new THREE.Color(0xff4a2a);
  const eyeCalm = new THREE.Color(spec.eye);
  const eyeChase = new THREE.Color(spec.eyeChase);
  const eyeMats = eyes.map((e) => e.material as THREE.MeshStandardMaterial);

  return {
    group,
    update(ai, _dt, time) {
      group.position.set(ai.pos.x, ai.level * FLOOR_HEIGHT, ai.pos.z);
      group.rotation.y = ai.yaw;
      const swing = Math.sin(ai.walkPhase) * 0.6 * ai.walkAmount;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8;
      armR.rotation.x = -0.9 + swing * 0.25;
      body.position.y = Math.abs(Math.sin(ai.walkPhase)) * 0.04 * ai.walkAmount;
      body.rotation.z = Math.sin(ai.walkPhase) * 0.03 * ai.walkAmount;

      const chasing = ai.state === "chase" || ai.state === "caught";
      const searching = ai.state === "search";
      const c = chasing ? alert : searching ? new THREE.Color(0xffa040) : calm;
      spot.color.copy(c);
      beamMat.color.copy(c);
      spot.intensity = chasing ? 60 : 40;
      beamMat.opacity = chasing ? 0.2 : 0.13;
      // Eyes flare brighter and redder when chasing.
      for (const m of eyeMats) {
        m.emissive.copy(chasing ? eyeChase : eyeCalm);
        m.color.copy(chasing ? eyeChase : eyeCalm);
        m.emissiveIntensity = chasing ? 3.2 + Math.sin(time * 14) * 0.6 : 1.6;
      }
      badge.visible = chasing;
      if (chasing) badge.position.y = badgeY + Math.sin(time * 8) * 0.05;
      badge.rotation.y = -ai.yaw;
    },
  };
}

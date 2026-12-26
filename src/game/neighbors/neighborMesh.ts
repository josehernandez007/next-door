import * as THREE from "three";
import type { NeighborAI } from "./neighborAi";
import { FLOOR_HEIGHT } from "../houses/types";
import type { NeighborConfig } from "./types";

export interface NeighborView {
  group: THREE.Group;
  update(ai: NeighborAI, dt: number, time: number): void;
}

function part(w: number, h: number, d: number, color: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }),
  );
}

/**
 * Stylized low-poly Neighbor: tall and thin, orange sweater, brown pants,
 * big mustache and a flat cap, with a handheld flashlight.
 * The model faces -z (same as the player's yaw 0).
 */
export function buildNeighbor(config: NeighborConfig): NeighborView {
  const sweater = config.outfitColor ?? config.colors?.sweater ?? 0xd9782d;
  const pants = config.colors?.pants ?? 0x4a3a2c;
  const hat = config.colors?.hat ?? 0x5a4632;
  const skin = 0xe8b890;
  const group = new THREE.Group();

  const body = new THREE.Group();
  group.add(body);

  // Legs (pivot at the hip)
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  for (const [leg, x] of [[legL, -0.12], [legR, 0.12]] as const) {
    const m = part(0.17, 0.85, 0.2, pants);
    m.position.y = -0.42;
    leg.add(m);
    const shoe = part(0.19, 0.1, 0.3, 0x1e1a18);
    shoe.position.set(0, -0.86, -0.05);
    leg.add(shoe);
    leg.position.set(x, 0.92, 0);
    body.add(leg);
  }

  // Torso: sweater with a lighter collar
  const torso = part(0.52, 0.78, 0.3, sweater);
  torso.position.y = 1.3;
  body.add(torso);
  const belly = part(0.4, 0.2, 0.32, sweater);
  belly.position.y = 1.0;
  body.add(belly);
  const collar = part(0.26, 0.08, 0.32, 0xf1e6cf);
  collar.position.y = 1.68;
  body.add(collar);

  // Arms (pivot at the shoulder). Right arm holds the flashlight.
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  for (const [arm, x] of [[armL, -0.34], [armR, 0.34]] as const) {
    const m = part(0.14, 0.66, 0.16, sweater);
    m.position.y = -0.32;
    arm.add(m);
    const hand = part(0.13, 0.13, 0.13, skin);
    hand.position.y = -0.7;
    arm.add(hand);
    arm.position.set(x, 1.64, 0);
    body.add(arm);
  }

  // Head, nose, mustache, eyes, cap
  const head = part(0.3, 0.34, 0.3, skin);
  head.position.y = 1.9;
  body.add(head);
  const nose = part(0.08, 0.12, 0.1, 0xd9a27c);
  nose.position.set(0, 1.88, -0.19);
  body.add(nose);
  const mustache = part(0.24, 0.06, 0.05, 0x2b1d14);
  mustache.position.set(0, 1.8, -0.17);
  body.add(mustache);
  for (const x of [-0.07, 0.07]) {
    const eye = part(0.05, 0.05, 0.02, 0x111111);
    eye.position.set(x, 1.95, -0.155);
    body.add(eye);
    const brow = part(0.09, 0.025, 0.02, 0x2b1d14);
    brow.position.set(x, 2.0, -0.155);
    body.add(brow);
  }
  const cap = part(0.34, 0.1, 0.34, hat);
  cap.position.y = 2.1;
  body.add(cap);
  const brim = part(0.3, 0.03, 0.16, hat);
  brim.position.set(0, 2.06, -0.24);
  body.add(brim);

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
  // Attached to the body (not the swinging arm) so the beam stays steady and points forward.
  flash.position.set(0.36, 0.98, -0.42);
  flash.rotation.x = -0.12;
  body.add(flash);

  const spot = new THREE.SpotLight(0xffe2a8, 40, 14, 0.42, 0.55, 1.2);
  spot.position.set(0, 0, -0.15);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, -0.9, -7);
  flash.add(spot);
  flash.add(spotTarget);
  spot.target = spotTarget;

  // Visible beam cone
  const beamLen = 6;
  const beamGeo = new THREE.ConeGeometry(1.5, beamLen, 18, 1, true);
  beamGeo.translate(0, -beamLen / 2, 0); // tip at the origin
  beamGeo.rotateX(Math.PI / 2); // tip at origin, base toward -z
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
  badge.position.y = 2.55;
  badge.visible = false;
  group.add(badge);

  const calm = new THREE.Color(0xffe2a8);
  const alert = new THREE.Color(0xff4a2a);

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
      badge.visible = chasing;
      if (chasing) badge.position.y = 2.55 + Math.sin(time * 8) * 0.05;
      badge.rotation.y = -ai.yaw; // face the world consistently
    },
  };
}

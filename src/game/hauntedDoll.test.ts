import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildNeighborhood } from "./houses/neighborhood";
import {
  BLACKOUT_FLICKER_SECONDS,
  DOLL_CUTOUT,
  DOLL_JPG,
  HauntedDollRoom,
  dollPlacement,
  hauntedRoomLamp,
  inHauntedRoom,
} from "./hauntedDoll";
import type { Lamp } from "./houses/types";
import { houseLampStates } from "../scene";

const DT = 1 / 60;

describe("haunted doll room (Master Bedroom, 9 Willow Bend)", () => {
  it("starts lit, turns off when the player enters the room, and resets to lit on a New Game", () => {
    const { world } = buildNeighborhood();
    const room = new HauntedDollRoom();
    expect(room.lightsOn).toBe(true);
    expect(room.phase).toBe("lit");
    expect(room.level()).toBe(1);

    // Walking elsewhere (parlor, just outside the bedroom door) keeps it lit.
    const parlor = world.rooms.find((r) => r.id === "house4:parlor")!;
    const outside = { x: (parlor.minX + parlor.maxX) / 2, z: parlor.maxZ - 0.5 };
    expect(inHauntedRoom(world, outside, 0)).toBe(false);
    for (let i = 0; i < 120; i++) expect(room.update(DT, inHauntedRoom(world, outside, 0))).toBeNull();
    expect(room.lightsOn).toBe(true);

    // Step into the Master Bedroom: blackout starts, flickers, then snaps off.
    const bed = world.rooms.find((r) => r.id === "house4:bedroom")!;
    const inside = { x: (bed.minX + bed.maxX) / 2, z: (bed.minZ + bed.maxZ) / 2 };
    expect(inHauntedRoom(world, inside, 0)).toBe(true);
    expect(room.update(DT, true)).toBe("blackout");
    expect(room.phase).toBe("flicker");
    let t = 0;
    while (t < BLACKOUT_FLICKER_SECONDS + 0.1) {
      expect(room.update(DT, true)).toBeNull(); // sting only once
      t += DT;
    }
    expect(room.phase).toBe("dark");
    expect(room.lightsOn).toBe(false);
    expect(room.level()).toBe(0);

    // Leaving and coming back, or getting caught and continuing, keeps it dark.
    for (let i = 0; i < 60; i++) room.update(DT, false);
    for (let i = 0; i < 60; i++) expect(room.update(DT, true)).toBeNull();
    expect(room.lightsOn).toBe(false);

    // New Game / Restart: lit again and armed for a fresh scare.
    room.reset();
    expect(room.lightsOn).toBe(true);
    expect(room.phase).toBe("lit");
    expect(room.triggered).toBe(false);
    expect(room.update(DT, true)).toBe("blackout");
  });

  it("does not trigger while paused / not playing", () => {
    const room = new HauntedDollRoom();
    room.update(DT, true, false);
    expect(room.triggered).toBe(false);
    expect(room.lightsOn).toBe(true);
  });

  it("the haunted bedroom ceiling light starts switched on", () => {
    const { world } = buildNeighborhood();
    const lamp = hauntedRoomLamp<Lamp>(world);
    expect(lamp).not.toBeNull();
    expect(houseLampStates(world).get(lamp!)).toBe(true);
  });

  it("ships the approved doll art (512px wide jpg) and a cutout", () => {
    expect(existsSync("public/art/creepy-doll.jpg")).toBe(true);
    expect(DOLL_JPG).toBe("./art/creepy-doll.jpg");
    expect(existsSync("public/" + DOLL_CUTOUT.slice(2))).toBe(true);
  });

  it("places the doll in the back-east corner of the house4 Master Bedroom, facing the doorway, clear of furniture, doorways, closets, and waypoints", () => {
    const { world } = buildNeighborhood();
    const p = dollPlacement(world)!;
    expect(p).not.toBeNull();
    const room = p.room;
    expect(room.id).toBe("house4:bedroom");
    // Back-east corner in world space (south-side houses are mirrored along z).
    expect(p.corner).toEqual({ x: room.maxX, z: room.maxZ });
    expect(p.x).toBeGreaterThan(room.minX);
    expect(p.x).toBeLessThan(room.maxX);
    expect(p.z).toBeGreaterThan(room.minZ);
    expect(p.z).toBeLessThan(room.maxZ);
    // 45 degrees, facing out of the corner into the room (-x, -z).
    const nx = Math.sin(p.rotY);
    const nz = Math.cos(p.rotY);
    expect(nx).toBeCloseTo(-Math.SQRT1_2, 5);
    expect(nz).toBeCloseTo(-Math.SQRT1_2, 5);
    // Faces toward the Bedroom Door from the parlor.
    const door = world.doors.find((d) => d.id === "house4:parlor-bed")!;
    const dx = door.hinge.x - p.x;
    const dz = door.hinge.z - p.z;
    expect(nx * dx + nz * dz).toBeGreaterThan(0);

    // Footprint of the diagonal panel.
    const half = p.width / 2;
    const ex = Math.abs(Math.cos(p.rotY)) * half + 0.03;
    const ez = Math.abs(Math.sin(p.rotY)) * half + 0.03;
    const foot = { minX: p.x - ex, maxX: p.x + ex, minZ: p.z - ez, maxZ: p.z + ez };
    // Not clipping into the corner walls (inner wall faces at room.maxX / room.maxZ).
    expect(foot.maxX).toBeLessThan(room.maxX);
    expect(foot.maxZ).toBeLessThan(room.maxZ);

    const hit = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, pad = 0) =>
      foot.minX < r.maxX + pad && foot.maxX > r.minX - pad && foot.minZ < r.maxZ + pad && foot.maxZ > r.minZ - pad;

    for (const f of world.furniture.filter((f) => f.id.startsWith("house4:") && f.solid !== false)) {
      expect(hit(f, 0.1), "doll overlaps furniture " + f.id).toBe(false);
    }
    for (const c of world.closets.filter((c) => c.id.startsWith("house4:"))) {
      expect(hit(c, 0.3), "doll overlaps closet " + c.id).toBe(false);
    }
    for (const c of world.cabinets ?? []) {
      if (c.id.startsWith("house4:")) expect(hit(c, 0.3), "doll overlaps cabinet " + c.id).toBe(false);
    }
    // Doorways: keep the swing area clear.
    for (const d of world.doors.filter((d) => d.id.startsWith("house4:"))) {
      const dist = Math.hypot(d.hinge.x - p.x, d.hinge.z - p.z);
      expect(dist, "doll too close to doorway " + d.id).toBeGreaterThan(d.width + 0.6);
    }
    const nora = world.neighbors!.find((n) => n.id.startsWith("house4:"))!;
    for (const w of nora.patrolWaypoints) {
      expect(Math.hypot(w.x - p.x, w.z - p.z), "doll too close to a Nosy Nora waypoint").toBeGreaterThan(1.2);
    }
    for (const s of world.hideSpots ?? []) {
      if (s.id.startsWith("house4:")) expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(1.0);
    }
  });
});

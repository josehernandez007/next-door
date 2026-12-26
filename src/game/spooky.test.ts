import { describe, expect, it } from "vitest";
import { buildNeighborhood } from "./houses/neighborhood";
import { Game } from "./player";
import { buildCollider, doorObb, overlapsAny, pushOutOfRect } from "./collision";
import { NeighborAI } from "./neighbors/neighborAi";
import { neighborLook } from "./neighbors/neighborMesh";
import { JumpScareDirector, SCARE_MIN_GAP, interiorRoomAt } from "./jumpScares";
import { HOUSES } from "./houses";
import type { FloorLevel, Rect } from "./houses/types";

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("closet glitch: no hiding through walls", () => {
  it("a player just outside an exterior wall cannot hide in the closet behind it, but can from inside", () => {
    const { world } = buildNeighborhood();
    let checked = 0;
    for (const c of world.closets) {
      const lv = (c.level ?? 0) as FloorLevel;
      const col = buildCollider(world, lv);
      const g0 = new Game(world);
      const cx = (c.minX + c.maxX) / 2;
      const cz = (c.minZ + c.maxZ) / 2;
      const hid = c.id.split(":")[0];
      const rooms = world.rooms.filter((r) => r.id.startsWith(hid + ":") && (r.level ?? 0) === lv && r.floor !== "grass" && r.floor !== "porch");
      const indoors = (x: number, z: number) => rooms.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
      // Scan around the closet for reachable spots outside the house that face it.
      for (let x = cx - 3; x <= cx + 3; x += 0.15) {
        for (let z = cz - 3; z <= cz + 3; z += 0.15) {
          if (indoors(x, z)) continue;
          if (overlapsAny({ x, z }, col, g0.doorObbs(lv), 0.3)) continue;
          if (Math.hypot(x - cx, z - cz) > 2.7) continue;
          const g = new Game(world);
          g.pos = { x, z };
          g.elevation = lv * 3;
          g.yaw = Math.atan2(-(cx - x), -(cz - z));
          const t = g.findTarget();
          expect(t && t.type === "closet" && t.closet.id === c.id, `${c.id} reachable from outside (${x.toFixed(2)},${z.toFixed(2)})`).toBeFalsy();
          checked++;
        }
      }
      // Inside, standing at the closet exit and facing it, the player can hide.
      const g = new Game(world);
      g.pos = { ...c.exit };
      g.elevation = lv * 3;
      g.yaw = Math.atan2(-(cx - c.exit.x), -(cz - c.exit.z));
      const t = g.findTarget();
      expect(t && t.type === "closet" && t.closet.id === c.id, c.id + " usable from inside").toBe(true);
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("closets on another floor cannot be used", () => {
    const { world } = buildNeighborhood();
    const up = world.closets.find((c) => (c.level ?? 0) === 1)!;
    const g = new Game(world);
    g.pos = { ...up.exit };
    g.elevation = 0; // downstairs, directly below the upstairs closet exit
    const cx = (up.minX + up.maxX) / 2;
    const cz = (up.minZ + up.maxZ) / 2;
    g.yaw = Math.atan2(-(cx - g.pos.x), -(cz - g.pos.z));
    const t = g.findTarget();
    expect(t && t.type === "closet" && t.closet.id === up.id).toBeFalsy();
  });

  it("cabinets, keys, and eggs cannot be used from outside through a wall", () => {
    const { world } = buildNeighborhood();
    for (const cab of world.cabinets ?? []) {
      const lv = (cab.level ?? 0) as FloorLevel;
      const col = buildCollider(world, lv);
      const g0 = new Game(world);
      const cx = (cab.minX + cab.maxX) / 2;
      const cz = (cab.minZ + cab.maxZ) / 2;
      const hid = cab.id.split(":")[0];
      const rooms = world.rooms.filter((r) => r.id.startsWith(hid + ":") && (r.level ?? 0) === lv && r.floor !== "grass" && r.floor !== "porch");
      for (let x = cx - 2.2; x <= cx + 2.2; x += 0.2) {
        for (let z = cz - 2.2; z <= cz + 2.2; z += 0.2) {
          if (rooms.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)) continue;
          if (overlapsAny({ x, z }, col, g0.doorObbs(lv), 0.3)) continue;
          const g = new Game(world);
          g.pos = { x, z };
          g.elevation = lv * 3;
          g.yaw = Math.atan2(-(cx - x), -(cz - z));
          const t = g.findTarget();
          expect(t && t.type === "cabinet" && t.cabinet.cabinet.id === cab.id, cab.id + " from outside").toBeFalsy();
        }
      }
    }
  });

  it("front doors can still be opened from outside", () => {
    const { world } = buildNeighborhood();
    for (const d of world.doors.filter((d) => d.id.endsWith(":front"))) {
      const horiz = d.axis === "+x" || d.axis === "-x";
      const cx = d.hinge.x + (d.axis === "+x" ? d.width / 2 : d.axis === "-x" ? -d.width / 2 : 0);
      const cz = d.hinge.z + (d.axis === "+z" ? d.width / 2 : d.axis === "-z" ? -d.width / 2 : 0);
      let ok = false;
      for (const s of [1, -1]) {
        const g = new Game(world);
        g.pos = horiz ? { x: cx, z: cz + s * 1.1 } : { x: cx + s * 1.1, z: cz };
        g.yaw = Math.atan2(-(cx - g.pos.x), -(cz - g.pos.z));
        const t = g.findTarget();
        if (t && t.type === "door" && t.door.door.id === d.id) ok = true;
      }
      expect(ok, d.id).toBe(true);
    }
  });
});

describe("neighbors patrol without spinning or getting stuck", () => {
  it("every neighbor in all 6 houses keeps reaching waypoints and never stalls", () => {
    const { world } = buildNeighborhood();
    const game = new Game(world);
    const list = world.neighbors ?? [];
    expect(list.length).toBe(8);
    for (const n of list) {
      const lv = (n.level ?? 0) as FloorLevel;
      const ai = new NeighborAI(n, world, buildCollider(world, lv), game.doors);
      const far = { pos: { x: 9999, z: 9999 }, crouching: false, hidden: true, level: lv };
      const dt = 1 / 60;
      const reached = new Set<number>();
      let prev = (ai as unknown as { waypoint: number }).waypoint;
      let stall = 0;
      let maxStall = 0;
      let anchor = { ...ai.pos };
      let anchorT = 0;
      for (let i = 0; i < 150 * 60; i++) {
        ai.update(dt, far);
        game.update(dt, { forward: 0, strafe: 0 });
        const wp = (ai as unknown as { waypoint: number }).waypoint;
        if (wp !== prev) {
          // The waypoint that was just completed must actually have been reached.
          const target = n.patrolWaypoints[prev % n.patrolWaypoints.length];
          if (Math.hypot(target.x - ai.pos.x, target.z - ai.pos.z) < 1.0) reached.add(prev);
          prev = wp;
        }
        // Net progress: over any 3 s window while not pausing, he must move.
        anchorT += dt;
        if (anchorT >= 3) {
          const moved = Math.hypot(ai.pos.x - anchor.x, ai.pos.z - anchor.z);
          if (moved < 0.5) stall += anchorT;
          else stall = 0;
          maxStall = Math.max(maxStall, stall);
          anchor = { ...ai.pos };
          anchorT = 0;
        }
      }
      expect(reached.size, `${n.name} reached ${reached.size}/${n.patrolWaypoints.length} waypoints`).toBe(n.patrolWaypoints.length);
      expect(maxStall, `${n.name} stalled for ${maxStall}s`).toBeLessThan(6);
    }
  });

  it("neighbors resume their patrol after a chase and search", () => {
    const { world } = buildNeighborhood();
    for (const n of world.neighbors ?? []) {
      const lv = (n.level ?? 0) as FloorLevel;
      const game = new Game(world);
      const ai = new NeighborAI(n, world, buildCollider(world, lv), game.doors);
      const dt = 1 / 60;
      const far = { pos: { x: 9999, z: 9999 }, crouching: false, hidden: true, level: lv };
      for (let i = 0; i < 8 * 60; i++) {
        ai.update(dt, far);
        game.update(dt, { forward: 0, strafe: 0 });
      }
      // Show the player at a patrol point for a moment, then hide.
      const spot = n.patrolWaypoints[2 % n.patrolWaypoints.length];
      for (let i = 0; i < 60; i++) {
        ai.update(dt, { pos: spot, crouching: false, hidden: true, level: lv });
        game.update(dt, { forward: 0, strafe: 0 });
      }
      ai.lastSeenPos = { ...ai.pos };
      const reached = new Set<number>();
      let prev = (ai as unknown as { waypoint: number }).waypoint;
      for (let i = 0; i < 120 * 60; i++) {
        ai.update(dt, far);
        game.update(dt, { forward: 0, strafe: 0 });
        const wp = (ai as unknown as { waypoint: number }).waypoint;
        if (wp !== prev) {
          reached.add(prev);
          prev = wp;
        }
      }
      expect(ai.state).toBe("patrol");
      expect(reached.size, n.name).toBeGreaterThanOrEqual(Math.min(4, n.patrolWaypoints.length));
    }
  });
});

describe("new furniture stays clear of gameplay", () => {
  const NEW = new Set(["rug", "armchair", "nightstand", "clock", "floorlamp", "island"]);
  it("every house got extra furniture, on both floors of 2-story houses", () => {
    for (const h of HOUSES) {
      const extra = h.furniture.filter((f) => /^(rug-|floorlamp|clock-|nightstand|armchair-|island-|.*-(rug|nightstand|armchair|clock|floorlamp|shelf|table|chair)[-\w]*)$/.test(f.id) || NEW.has(f.kind));
      expect(extra.length, h.id).toBeGreaterThanOrEqual(5);
      if ((h.stories ?? 1) === 2) expect(h.furniture.some((f) => (f.level ?? 0) === 1 && NEW.has(f.kind)), h.id + " upstairs decor").toBe(true);
    }
  });

  it("solid decor does not overlap other objects or block waypoints, stairs, closets, cabinets", () => {
    const overlap = (a: Rect, b: Rect) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
    const expand = (r: Rect, m: number): Rect => ({ minX: r.minX - m, maxX: r.maxX + m, minZ: r.minZ - m, maxZ: r.maxZ + m });
    for (const h of HOUSES) {
      for (const f of h.furniture.filter((f) => f.id.includes("rug-") || NEW.has(f.kind) || f.id.startsWith("nightstand") || f.id.includes("nightstand"))) {
        const lv = f.level ?? 0;
        if (f.solid === false) continue;
        for (const o of [...h.furniture, ...h.closets, ...(h.cabinets ?? [])]) {
          if (o === f || (o.level ?? 0) !== lv || (o as { solid?: boolean }).solid === false) continue;
          expect(overlap(f, o), `${h.id} ${f.id} overlaps ${o.id}`).toBe(false);
        }
        for (const n of h.neighbors ?? []) {
          if ((n.level ?? 0) !== lv) continue;
          for (const w of n.patrolWaypoints) {
            const q = { ...w };
            expect(pushOutOfRect(q, 0.45, f), `${h.id} ${f.id} crowds waypoint`).toBe(false);
          }
        }
        for (const s of h.stairs ?? []) expect(overlap(expand(f, 0.6), s), `${h.id} ${f.id} near stairs`).toBe(false);
        for (const c of h.closets.filter((c) => (c.level ?? 0) === lv)) {
          const d = Math.hypot(c.exit.x - (f.minX + f.maxX) / 2, c.exit.z - (f.minZ + f.maxZ) / 2);
          expect(d, `${h.id} ${f.id} near closet exit`).toBeGreaterThan(0.9);
        }
        for (const d of h.doors.filter((d) => (d.level ?? 0) === lv)) {
          for (const amt of [0, 1]) {
            const o = doorObb(d, amt);
            const r = { minX: o.cx - o.halfLen - 0.4, maxX: o.cx + o.halfLen + 0.4, minZ: o.cz - o.halfLen - 0.4, maxZ: o.cz + o.halfLen + 0.4 };
            // Only flag if the furniture is within the doorway swing zone and close to the hinge.
            if (overlap(f, r) && Math.hypot(o.cx - (f.minX + f.maxX) / 2, o.cz - (f.minZ + f.maxZ) / 2) < 1.0)
              expect(false, `${h.id} ${f.id} blocks door ${d.id}`).toBe(true);
          }
        }
      }
    }
  });
});

describe("minor jump scares", () => {
  const { world } = buildNeighborhood();
  const room = world.rooms.find((r) => r.id === "house1:living")!;
  const inside = { x: (room.minX + room.maxX) / 2, z: (room.minZ + room.maxZ) / 2 };
  const kitchen = world.rooms.find((r) => r.id === "house1:kitchen")!;
  const inside2 = { x: (kitchen.minX + kitchen.maxX) / 2, z: (kitchen.minZ + kitchen.maxZ) / 2 };

  it("detects interior rooms", () => {
    expect(interiorRoomAt(world, inside, 0)?.id).toBe("house1:living");
    expect(interiorRoomAt(world, world.spawn, 0)).toBeNull();
  });

  it("triggers on entering rooms, keeps 20-35 s between scares, and freezes while paused", () => {
    const d = new JumpScareDirector(seeded(7));
    const times: number[] = [];
    let t = 0;
    const dt = 1 / 30;
    let flip = false;
    // Walk back and forth between two rooms every 2 seconds for 10 minutes.
    for (let i = 0; i < 600 * 30; i++) {
      if (i % 60 === 0) flip = !flip;
      const ev = d.update(dt, world, { pos: flip ? inside : inside2, level: 0, active: true, hidden: false });
      t += dt;
      if (ev) times.push(t);
    }
    expect(times.length).toBeGreaterThan(5);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(SCARE_MIN_GAP - 0.1);
    expect(new Set(d.history).size).toBeGreaterThanOrEqual(2);

    // Paused: cooldown does not advance and nothing triggers.
    const before = d.cooldown;
    for (let i = 0; i < 300; i++) {
      const ev = d.update(dt, world, { pos: i % 2 ? inside : inside2, level: 0, active: false, hidden: false });
      expect(ev).toBeNull();
    }
    expect(d.cooldown).toBe(before);
  });

  it("does not scare the player out on the street", () => {
    const d = new JumpScareDirector(seeded(3));
    for (let i = 0; i < 120 * 30; i++) {
      const ev = d.update(1 / 30, world, { pos: { x: world.spawn.x + (i % 60) * 0.05, z: world.spawn.z }, level: 0, active: true, hidden: false });
      expect(ev).toBeNull();
    }
  });
});

describe("scary neighbor looks", () => {
  it("every neighbor maps to its own distinct design", () => {
    const { world } = buildNeighborhood();
    const looks = (world.neighbors ?? []).map((n) => neighborLook(n));
    expect(looks.sort()).toEqual(["butler", "coach", "colonel", "grump", "nora", "prowler", "sprinter", "watcher"]);
  });
});

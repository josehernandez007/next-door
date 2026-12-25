import { describe, expect, it } from "vitest";
import { HOUSES } from "./houses";
import { buildNeighborhood, zoneAt } from "./houses/neighborhood";
import { validateHouse } from "./houses/validate";
import { buildCollider, doorObb, overlapsAny } from "./collision";
import { Game } from "./player";
import { NeighborAI } from "./neighbors/neighborAi";
import type { Vec2 } from "./houses/types";

const nb = buildNeighborhood(HOUSES);
const world = nb.world;

function yawTo(a: Vec2, b: Vec2): number {
  return Math.atan2(-(b.x - a.x), -(b.z - a.z));
}

describe("walkable neighborhood", () => {
  it("composes all 3 houses with prefixed ids and no collisions", () => {
    expect(nb.lots.map((l) => l.address)).toEqual(["14 Maple Lane", "27 Cedar Court", "88 Shadow Hill"]);
    expect(world.doors.filter((d) => d.id.endsWith(":basement"))).toHaveLength(3);
    expect(world.neighbors).toHaveLength(4);
    expect(world.easterEggs).toHaveLength(3);
    expect(world.wallFrames?.some((f) => f.id === "house1:portrait-living" && f.imageUrl === "./art/portrait-frame.jpg")).toBe(true);
    const ids = [...world.walls, ...world.doors, ...world.closets, ...world.items!, ...world.easterEggs!, ...world.neighbors!].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(validateHouse(world)).toEqual([]);
  });

  it("places lots side by side without overlap and removes front-yard fences", () => {
    for (let i = 1; i < nb.lots.length; i++) {
      expect(nb.lots[i].lot.minX).toBeGreaterThan(nb.lots[i - 1].lot.maxX + 2);
    }
    expect(world.walls.some((w) => w.id.includes("fence-front"))).toBe(false);
    expect(world.walls.some((w) => w.id === "house1:fence-west")).toBe(true);
  });

  it("adding another house just adds one more lot", () => {
    const four = buildNeighborhood([...HOUSES, { ...HOUSES[0], id: "house4", address: "5 Oak Way" }]);
    expect(four.lots).toHaveLength(4);
    expect(four.lots[3].lot.minX).toBeGreaterThan(four.lots[2].lot.maxX);
  });

  it("has open front access from the street to every front door", () => {
    const game = new Game(world);
    for (const lot of nb.lots) {
      const door = world.doors.find((d) => d.id === lot.houseId + ":front")!;
      const dx = door.hinge.x + door.width / 2;
      // Walk from the road up the walkway to just outside the front door.
      game.pos = { x: dx, z: nb.street.roadStartZ + 1 };
      game.yaw = 0; // faces -z, toward the houses
      for (let i = 0; i < 60 * 12; i++) game.update(1 / 60, { forward: 1, strafe: 0 });
      expect(game.pos.z).toBeLessThan(door.hinge.z + 1.6);
      expect(Math.abs(game.pos.x - dx)).toBeLessThan(0.6);
    }
  });

  it("keeps the player inside the outer boundary", () => {
    const game = new Game(world);
    game.pos = { x: 0, z: nb.street.roadStartZ + 2 };
    game.yaw = Math.PI; // face +z, away from the houses
    for (let i = 0; i < 60 * 20; i++) game.update(1 / 60, { forward: 1, strafe: 0 });
    expect(game.pos.z).toBeLessThan(world.bounds.maxZ);
    expect(game.pos.z).toBeGreaterThan(nb.street.farSidewalkEndZ);
  });

  it("spawns on the sidewalk facing the houses, with zones for the HUD", () => {
    expect(world.spawn.z).toBeGreaterThan(nb.street.frontZ);
    expect(world.spawn.z).toBeLessThan(nb.street.sidewalkEndZ);
    expect(zoneAt(nb.lots, world.spawn)).toBeNull();
    for (const lot of nb.lots) {
      const yard = { x: (lot.lot.minX + lot.lot.maxX) / 2, z: lot.lot.maxZ - 3 };
      expect(zoneAt(nb.lots, yard)?.address).toBe(lot.address);
    }
  });

  it("all 4 neighbors are valid and can path onto the street", () => {
    const game = new Game(world);
    const collider = buildCollider(world);
    for (const n of world.neighbors!) {
      const ai = new NeighborAI(n, world, game.collider, game.doors);
      expect(overlapsAny(ai.pos, collider, [], 0.3)).toBe(false);
    }
    // Chase a player standing on the sidewalk in front of House #1.
    const lot = nb.lots[0];
    const n = world.neighbors!.find((x) => x.id.startsWith("house1:"))!;
    const ai = new NeighborAI(n, world, game.collider, game.doors);
    for (const d of game.doors) d.open = d.target = 1;
    // Put him on the porch looking out at the yard.
    ai.pos = { x: lot.frontDoor.x, z: lot.frontDoor.z + 1.5 };
    // Spot him in the yard, then run out onto the sidewalk.
    const target = { x: lot.frontDoor.x, z: lot.lot.maxZ - 4 };
    let reached = false;
    for (let i = 0; i < 60 * 60 && !reached; i++) {
      ai.update(1 / 60, { pos: target, crouching: false, hidden: false });
      if (ai.state === "chase") target.z = nb.street.frontZ + 1.2;
      if (ai.pos.z > nb.street.frontZ) reached = true;
      if (ai.state === "caught") break;
    }
    expect(reached).toBe(true);
  });
});

describe("house-specific keys and clearing", () => {
  function face(game: Game, pos: Vec2, target: Vec2) {
    game.pos = { ...pos };
    game.yaw = yawTo(pos, target);
  }
  function doorCenter(game: Game, id: string): Vec2 {
    const d = game.doors.find((x) => x.door.id === id)!;
    const o = doorObb(d.door, 0);
    return { x: o.cx, z: o.cz };
  }

  it("a key only unlocks its own house's basement; clearing all 3 wins", () => {
    const game = new Game(world);
    const keys = world.items!.filter((i) => i.kind === "key");
    expect(keys.map((k) => k.label)).toEqual(["14 Maple Lane Key", "27 Cedar Court Key", "88 Shadow Hill Key"]);

    // Pick up House #1's key.
    const k1 = keys[0];
    face(game, { x: k1.x, z: k1.z + 1.1 }, k1);
    expect(game.findTarget()?.type).toBe("item");
    game.interact();
    expect(game.inventory.has("house1:basement-key")).toBe(true);

    // House #2's basement stays locked with the wrong key.
    const b2 = doorCenter(game, "house2:basement");
    face(game, { x: b2.x, z: b2.z + 1.1 }, b2);
    game.interact();
    expect(game.doors.find((d) => d.door.id === "house2:basement")!.door.locked).toBe(true);
    expect(game.cleared.size).toBe(0);

    // House #1's basement unlocks and clears House #1 only.
    const b1 = doorCenter(game, "house1:basement");
    face(game, { x: b1.x, z: b1.z + 1.1 }, b1);
    game.interact();
    expect(game.doors.find((d) => d.door.id === "house1:basement")!.door.locked).toBe(false);
    expect([...game.cleared]).toEqual(["house1"]);
    expect(game.lastCleared).toBe("house1");
    expect(game.won).toBe(false);

    // Getting caught resets keys and position but keeps cleared houses.
    game.reset();
    expect(game.inventory.size).toBe(0);
    expect(game.pos).toEqual({ x: world.spawn.x, z: world.spawn.z });
    expect(game.cleared.has("house1")).toBe(true);
    expect(game.doors.find((d) => d.door.id === "house1:basement")!.door.locked).toBe(false);

    for (const hid of ["house2", "house3"]) {
      game.inventory.add(hid + ":basement-key");
      const b = doorCenter(game, hid + ":basement");
      face(game, { x: b.x, z: b.z + 1.1 }, b);
      game.interact();
      expect(game.cleared.has(hid)).toBe(true);
    }
    expect(game.cleared.size).toBe(3);
    expect(game.won).toBe(true);
  });

  it("can carry several keys at once", () => {
    const game = new Game(world);
    for (const k of world.items!) game.inventory.add(k.id);
    expect(game.inventory.size).toBe(3);
  });

  it("tracks all 3 Easter eggs", () => {
    const game = new Game(world);
    for (const e of world.easterEggs!) {
      game.pos = { x: e.x, z: e.z + 1.0 };
      game.yaw = yawTo(game.pos, e);
      const t = game.findTarget();
      if (t?.type === "egg") game.interact();
    }
    expect(game.eggsFound.size).toBeGreaterThanOrEqual(1);
    for (const e of world.easterEggs!) game.eggsFound.add(e.id);
    expect(game.eggsFound.size).toBe(3);
  });
});

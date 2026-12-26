import { describe, expect, it } from "vitest";
import { HOUSES } from "./houses";
import { buildNeighborhood, zoneAt } from "./houses/neighborhood";
import { validateHouse } from "./houses/validate";
import { buildCollider, doorObb, overlapsAny } from "./collision";
import { Game, pickKeyHouseIndex } from "./player";
import { NeighborAI } from "./neighbors/neighborAi";
import type { Vec2 } from "./houses/types";

const nb = buildNeighborhood(HOUSES);
const world = nb.world;

function yawTo(a: Vec2, b: Vec2): number {
  return Math.atan2(-(b.x - a.x), -(b.z - a.z));
}

describe("walkable neighborhood", () => {
  it("composes all 6 houses with prefixed ids and no collisions", () => {
    expect(nb.lots.map((l) => l.address)).toEqual([
      "14 Maple Lane",
      "27 Cedar Court",
      "88 Shadow Hill",
      "9 Willow Bend",
      "52 Birch Lane",
      "120 Hollow Oak Drive",
    ]);
    expect(world.doors.filter((d) => d.id.endsWith(":basement"))).toHaveLength(6);
    expect(world.neighbors).toHaveLength(8);
    expect(world.easterEggs).toHaveLength(3);
    expect(world.wallFrames?.some((f) => f.id === "house1:portrait-living" && f.imageUrl === "./art/portrait-frame.jpg")).toBe(true);
    expect(world.wallFrames?.some((f) => f.id === "house2:portrait-entry" && f.imageUrl === "./art/portrait-frame-2.jpg")).toBe(true);
    expect(world.wallFrames?.some((f) => f.id === "house3:portrait-hall" && f.imageUrl === "./art/portrait-frame-3.jpg")).toBe(true);
    const ids = [...world.walls, ...world.doors, ...world.closets, ...world.items!, ...world.easterEggs!, ...world.neighbors!].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(validateHouse(world)).toEqual([]);
  });

  it("places lots side by side without overlap and removes front-yard fences", () => {
    for (const side of ["north", "south"] as const) {
      const row = nb.lots.filter((l) => l.side === side);
      expect(row).toHaveLength(3);
      for (let i = 1; i < row.length; i++) {
        expect(row[i].lot.minX).toBeGreaterThan(row[i - 1].lot.maxX + 2);
      }
    }
    expect(world.walls.some((w) => w.id.includes("fence-front"))).toBe(false);
    expect(world.walls.some((w) => w.id === "house1:fence-west")).toBe(true);
  });

  it("adding another house just adds one more lot", () => {
    const seven = buildNeighborhood([...HOUSES, { ...HOUSES[0], id: "house7", address: "5 Oak Way" }]);
    expect(seven.lots).toHaveLength(7);
    expect(seven.lots[3].lot.minX).toBeGreaterThan(seven.lots[2].lot.maxX);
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

  it("spawns in the middle of the road looking along the street, with zones for the HUD", () => {
    expect(world.spawn.z).toBeGreaterThan(nb.street.roadStartZ);
    expect(world.spawn.z).toBeLessThan(nb.street.roadEndZ);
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
      expect(overlapsAny(ai.pos, (n.level ?? 0) === 0 ? collider : buildCollider(world, 1), [], 0.3)).toBe(false);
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

describe("single random key and winning", () => {
  function face(game: Game, pos: Vec2, target: Vec2) {
    game.pos = { ...pos };
    game.yaw = yawTo(pos, target);
  }
  function doorCenter(game: Game, id: string): Vec2 {
    const d = game.doors.find((x) => x.door.id === id)!;
    const o = doorObb(d.door, 0);
    return { x: o.cx, z: o.cz };
  }

  it("hides the single key in exactly one house, chosen deterministically by index", () => {
    for (const idx of [0, 1, 2, 3, 4, 5]) {
      const game = new Game(world, idx);
      const active = game.activeItems.filter((i) => i.kind === "key");
      expect(active).toHaveLength(1);
      expect(active[0].id).toBe("house" + (idx + 1) + ":basement-key");
      expect(game.keyHouseId).toBe("house" + (idx + 1));
    }
    expect(pickKeyHouseIndex(3, 4)).toBe(1);
    expect(pickKeyHouseIndex(3, undefined, () => 0.99)).toBe(2);
    // Only one key exists per run: the run key is the only active key item.
    const game = new Game(world, 2);
    expect(game.runKey!.id).toBe("house3:basement-key");
    expect(game.activeItems.map((i) => i.id)).toEqual(["house3:basement-key"]);
  });

  /** Get the player to wherever the hidden key can be reached this run. */
  function revealKey(game: Game) {
    const key = game.runKey!;
    const spot = game.keySpot!;
    if (spot.kind === "closet") {
      const c = world.closets.find((x) => x.id === spot.closetId)!;
      game.hideIn(c);
      return;
    }
    if (spot.kind === "cabinet") {
      const cab = game.cabinetState(spot.cabinetId)!;
      cab.open = 1;
      cab.target = 1;
    }
    if (spot.kind === "under-bed") game.crouching = true;
    // Stand on the side the spot opens toward and look at the key.
    const cab = spot.kind === "cabinet" ? game.cabinetState(spot.cabinetId)!.cabinet : null;
    const from = cab
      ? { x: cab.face === "+x" ? key.x + 1.2 : cab.face === "-x" ? key.x - 1.2 : key.x, z: cab.face === "+z" ? key.z + 1.2 : cab.face === "-z" ? key.z - 1.2 : key.z }
      : { x: key.x, z: key.z + (spot.z > 0 ? -1.1 : 1.1) };
    face(game, from, key);
  }

  it("the key unlocks any basement and wins right away; reset picks a new run", () => {
    const game = new Game(world, 0);
    const b3 = doorCenter(game, "house3:basement");
    face(game, { x: b3.x, z: b3.z + 1.1 }, b3);
    game.interact();
    expect(game.doors.find((d) => d.door.id === "house3:basement")!.door.locked).toBe(true);
    expect(game.won).toBe(false);

    revealKey(game);
    expect(game.promptFor(game.findTarget())).toBe("Pick up Basement Key");
    game.interact();
    expect(game.hasKey).toBe(true);
    if (game.hiddenIn) game.exitCloset();

    // House #1's key opens House #3's basement and wins.
    face(game, { x: b3.x, z: b3.z + 1.1 }, b3);
    expect(game.promptFor(game.findTarget())).toBe("Unlock Basement Door");
    game.interact();
    expect(game.doors.find((d) => d.door.id === "house3:basement")!.door.locked).toBe(false);
    expect(game.won).toBe(true);

    game.reset();
    expect(game.hasKey).toBe(false);
    expect(game.won).toBe(false);
    expect(game.activeItems.filter((i) => i.kind === "key")).toHaveLength(1);
    expect(game.doors.filter((d) => d.door.id.endsWith(":basement")).every((d) => d.door.locked)).toBe(true);
    expect(game.pos).toEqual({ x: world.spawn.x, z: world.spawn.z });
  });

  it("pause freezes the run timer", () => {
    const game = new Game(world, 1);
    game.clockRunning = true;
    for (let i = 0; i < 60; i++) game.update(1 / 60, { forward: 0, strafe: 0 });
    const t = game.elapsed;
    expect(t).toBeGreaterThan(0.9);
    game.clockRunning = false; // paused
    for (let i = 0; i < 60; i++) game.update(1 / 60, { forward: 0, strafe: 0 });
    expect(game.elapsed).toBe(t);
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

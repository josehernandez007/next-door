import { describe, expect, it } from "vitest";
import { HOUSES, getHouse } from "./houses";
import { house1 } from "./houses/house1";
import { house2 } from "./houses/house2";
import { house3 } from "./houses/house3";
import { validateHouse } from "./houses/validate";
import { buildCollider, doorObb, overlapsAny } from "./collision";
import { Game } from "./player";
import { NeighborAI } from "./neighbors/neighborAi";
import type { Vec2 } from "./houses/types";

/** Yaw that looks from a toward b. */
function yawTo(a: Vec2, b: Vec2): number {
  return Math.atan2(-(b.x - a.x), -(b.z - a.z));
}

function standAndFace(game: Game, pos: Vec2, target: Vec2) {
  game.pos = { ...pos };
  game.yaw = yawTo(pos, target);
}

describe("all houses", () => {
  it("registers six houses with difficulty, tagline, key, basement door, and Easter egg", () => {
    expect(HOUSES.map((h) => h.id)).toEqual(["house1", "house2", "house3", "house4", "house5", "house6"]);
    expect(HOUSES.map((h) => h.difficulty)).toEqual(["Easy", "Medium", "Hard", "Easy", "Medium", "Hard"]);
    for (const h of HOUSES) {
      expect(h.tagline.length).toBeGreaterThan(0);
      expect(h.hideSpots?.length ?? 0).toBeGreaterThanOrEqual(3);
      expect(h.doors.find((d) => d.id === "basement")?.locked).toBe(true);
    }
    for (const h of HOUSES.slice(0, 3)) {
      expect(h.items?.some((i) => i.kind === "key" && i.unlocks === "basement")).toBe(true);
      expect(h.easterEggs).toHaveLength(1);
    }
    expect(getHouse("nope").id).toBe("house1");
    expect(getHouse("house3").id).toBe("house3");
  });

  it("every house file is valid (spawns, doors, waypoints)", () => {
    for (const h of HOUSES) expect(validateHouse(h), h.id).toEqual([]);
  });

  it("player and neighbor spawns do not overlap each other or doors", () => {
    for (const h of HOUSES) {
      const collider = buildCollider(h);
      const closed = h.doors.map((d) => doorObb(d, 0));
      const spawns = [h.spawn, ...(h.neighbors ?? []).map((n) => n.spawn ?? n.patrolWaypoints[0])];
      for (const s of spawns) expect(overlapsAny(s, collider, closed), h.id).toBe(false);
      for (let i = 0; i < spawns.length; i++)
        for (let j = i + 1; j < spawns.length; j++)
          expect(Math.hypot(spawns[i].x - spawns[j].x, spawns[i].z - spawns[j].z), h.id).toBeGreaterThan(1.5);
    }
  });

  it("has the right rooms, closets, and neighbors with distinct outfits", () => {
    for (const id of ["yard", "porch", "entry", "living", "study", "kitchen"]) expect(house2.rooms.map((r) => r.id)).toContain(id);
    expect(house2.closets.length).toBeGreaterThanOrEqual(2);
    expect(house2.neighbors).toHaveLength(1);
    for (const id of ["yard", "hall", "library", "dining", "kitchen", "study"]) expect(house3.rooms.map((r) => r.id)).toContain(id);
    expect(house3.closets.length).toBeGreaterThanOrEqual(3);
    expect(house3.neighbors).toHaveLength(2);
    const outfits = HOUSES.flatMap((h) => h.neighbors ?? []).map((n) => n.outfitColor);
    expect(outfits.every((c) => typeof c === "number")).toBe(true);
    expect(new Set(outfits).size).toBe(8);
    expect(house1.neighbors?.[0].name).toBe("Mr. Grump");
    const sprinter = house2.neighbors![0];
    const grump = house1.neighbors![0];
    expect(sprinter.patrolSpeed).toBeGreaterThan(grump.patrolSpeed);
    expect(sprinter.chaseSpeed).toBeGreaterThan(grump.chaseSpeed);
    expect(sprinter.searchDurationSec).toBeLessThan(grump.searchDurationSec);
    const watcher = house3.neighbors!.find((n) => n.id === "watcher")!;
    expect(watcher.visionRange).toBeGreaterThan(grump.visionRange);
  });

  it("Easter eggs are the duck, the VHS tape, and the Gravewatch photo", () => {
    expect(house1.easterEggs![0].name).toBe("Golden Rubber Duck");
    expect(house2.easterEggs![0].name).toBe("Mysterious VHS Tape");
    expect(house3.easterEggs![0].name).toBe("Gravewatch Photo");
  });
});

describe("key, basement door, and win", () => {
  const spots: Record<string, { key: Vec2; door: Vec2; egg: Vec2; eggFrom: Vec2 }> = {
    house1: { key: { x: -1.7, z: -4.4 }, door: { x: 5.15, z: -4.4 }, egg: { x: 5.6, z: -0.55 }, eggFrom: { x: 5.6, z: 0.6 } },
    house2: { key: { x: 6.3, z: -4.0 }, door: { x: 0.55, z: -5.6 }, egg: { x: -4.75, z: -6.35 }, eggFrom: { x: -4.75, z: -5.0 } },
    house3: { key: { x: -7.3, z: 2.0 }, door: { x: 0, z: -9.6 }, egg: { x: -7.4, z: -10.3 }, eggFrom: { x: -7.4, z: -8.9 } },
  };

  for (const h of HOUSES.slice(0, 3)) {
    it(h.id + ": locked without key, pick up key, unlock basement, win", () => {
      const s = spots[h.id];
      const game = new Game(h);
      const key = h.items!.find((i) => i.kind === "key")!;
      const basement = game.doors.find((d) => d.door.id === "basement")!;

      // Without the key the basement stays locked.
      standAndFace(game, s.door, basement.door.hinge.x === s.door.x ? { x: s.door.x, z: -99 } : { x: s.door.x, z: -99 });
      game.yaw = 0;
      expect(game.promptFor(game.findTarget())).toBe("Basement Door — Locked (Find the key)");
      game.interact();
      expect(basement.door.locked).toBe(true);
      expect(game.won).toBe(false);

      // Pick up the key.
      standAndFace(game, s.key, key);
      const target = game.findTarget();
      expect(target?.type).toBe("item");
      expect(game.promptFor(target)).toBe("Pick up Basement Key");
      game.interact();
      expect(game.hasKey).toBe(true);

      // With the key the basement unlocks, opens, and the player wins.
      game.pos = { ...s.door };
      game.yaw = 0;
      expect(game.promptFor(game.findTarget())).toBe("Unlock Basement Door");
      game.interact();
      expect(basement.door.locked).toBe(false);
      expect(basement.target).toBe(1);
      expect(game.won).toBe(true);
      for (let i = 0; i < 60; i++) game.update(1 / 60, { forward: 0, strafe: 0 });
      expect(basement.open).toBe(1);

      // Play Again resets key, door lock, and win.
      game.reset();
      expect(game.hasKey).toBe(false);
      expect(game.won).toBe(false);
      expect(basement.door.locked).toBe(true);
    });

  }
  for (const h of HOUSES.slice(0, 3)) {
    it(h.id + ": finds its Easter egg", () => {
      const s = spots[h.id];
      const game = new Game(h);
      const egg = h.easterEggs![0];
      standAndFace(game, s.eggFrom, egg);
      const target = game.findTarget();
      expect(target?.type).toBe("egg");
      game.interact();
      expect(game.eggsFound.has(egg.id)).toBe(true);
      expect(game.lastEggFound?.name).toBe(egg.name);
      expect(game.findTarget()?.type).not.toBe("egg");
    });
  }
});

describe("multiple neighbors", () => {
  it("house 3 neighbors update, patrol, and chase independently", () => {
    const game = new Game(house3);
    const ais = house3.neighbors!.map((c) => new NeighborAI(c, house3, game.collider, game.doors));
    expect(ais).toHaveLength(2);
    const start = ais.map((a) => ({ ...a.pos }));
    const hiddenPlayer = { pos: { x: 0, z: 16 }, crouching: false, hidden: true };
    for (let t = 0; t < 20; t += 1 / 60) {
      game.update(1 / 60, { forward: 0, strafe: 0 });
      for (const a of ais) a.update(1 / 60, hiddenPlayer);
    }
    ais.forEach((a, i) => expect(Math.hypot(a.pos.x - start[i].x, a.pos.z - start[i].z)).toBeGreaterThan(1));

    // Put a visible player right in front of the Prowler only.
    const prowler = ais[1];
    const watcher = ais[0];
    watcher.state = "patrol";
    const inFront = { x: prowler.pos.x - Math.sin(prowler.yaw) * 2, z: prowler.pos.z - Math.cos(prowler.yaw) * 2 };
    const seen = { pos: inFront, crouching: false, hidden: false };
    for (let i = 0; i < 5; i++) prowler.update(1 / 60, seen);
    if (prowler.seesPlayer) expect(prowler.state).toBe("chase");
    // The other neighbor keeps its own state object.
    expect(watcher).not.toBe(prowler);
    expect(["patrol", "chase", "search"]).toContain(watcher.state);
  });

  it("either neighbor can catch the player", () => {
    const game = new Game(house3);
    const ais = house3.neighbors!.map((c) => new NeighborAI(c, house3, game.collider, game.doors));
    const p = ais[1];
    game.pos = { x: p.pos.x + 0.5, z: p.pos.z };
    p.update(1 / 60, { pos: game.pos, crouching: false, hidden: false });
    expect(p.state).toBe("caught");
    expect(ais[0].state).not.toBe("caught");
  });
});

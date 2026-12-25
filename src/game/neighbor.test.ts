import { describe, expect, it } from "vitest";
import { buildCollider, overlapsAny } from "./collision";
import { house1, house1Neighbor } from "./houses/house1";
import { NeighborAI } from "./neighbors/neighborAi";
import { Game } from "./player";
import type { NeighborConfig } from "./neighbors/types";

function setup(config: NeighborConfig = house1Neighbor) {
  const game = new Game(house1);
  const ai = new NeighborAI(config, house1, game.collider, game.doors);
  return { game, ai };
}

function step(ai: NeighborAI, game: Game, seconds: number) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    game.update(1 / 60, { forward: 0, strafe: 0 });
    ai.update(1 / 60, { pos: game.pos, crouching: game.crouching, hidden: !!game.hiddenIn });
  }
}

function openAllDoors(game: Game) {
  for (const d of game.doors) if (!d.door.locked) d.open = d.target = 1;
}

describe("neighbor config", () => {
  it("house 1 has a data-driven neighbor with a patrol loop", () => {
    expect(house1.neighbors?.[0]).toBe(house1Neighbor);
    for (const k of ["id", "name", "patrolSpeed", "chaseSpeed", "visionRange", "crouchVisionRange", "visionHalfAngleDeg", "searchDurationSec", "catchRadius"] as const) {
      expect(house1Neighbor[k]).toBeDefined();
    }
    expect(house1Neighbor.patrolWaypoints.length).toBeGreaterThanOrEqual(6);
    expect(house1Neighbor.crouchVisionRange).toBeLessThan(house1Neighbor.visionRange);
  });
});

describe("neighbor patrol", () => {
  it("walks through the house rooms and opens closed doors on the way", () => {
    const { game, ai } = setup();
    const far = { x: -10, z: 15 };
    game.pos = far; // player far away in the yard corner, out of sight
    const visited: { x: number; z: number }[] = [];
    let openedDoor = false;
    for (let t = 0; t < 90; t += 1 / 60) {
      ai.update(1 / 60, { pos: far, crouching: false, hidden: false });
      visited.push({ ...ai.pos });
      if (game.doors.some((d) => !d.door.locked && d.target === 1)) openedDoor = true;
      // Doors swing open over time.
      for (const d of game.doors) if (d.open < d.target) d.open = Math.min(1, d.open + 1 / 60 / 0.45);
      expect(overlapsAny(ai.pos, game.collider, [], 0.2)).toBe(false);
    }
    const rooms = new Set<string>();
    for (const p of visited) {
      for (const r of house1.rooms) {
        if (p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ) rooms.add(r.id);
      }
    }
    for (const id of ["bedroom", "kitchen", "living", "porch"]) expect(rooms).toContain(id);
    expect(openedDoor).toBe(true);
    expect(ai.state).toBe("patrol");
  });
});

describe("neighbor vision", () => {
  it("is blocked by walls and closed doors, and works through open doors", () => {
    const { game, ai } = setup();
    // Neighbor in the bedroom looking toward the kitchen; wall between bedroom and kitchen at z = -1.
    ai.pos = { x: 3.25, z: -2.5 };
    ai.yaw = Math.PI; // face +z
    const inKitchen = { pos: { x: 3.25, z: 0.6 }, crouching: false, hidden: false };
    expect(ai.canSee(inKitchen)).toBe(false); // wall + closed bedroom door
    // Through the doorway with the door open.
    const door = game.doors.find((d) => d.door.id === "kitchen-bedroom")!;
    door.open = door.target = 1;
    expect(ai.canSee(inKitchen)).toBe(true);
    door.open = door.target = 0;
    expect(ai.canSee(inKitchen)).toBe(false);

    // Exterior wall blocks sight from the yard into the kitchen.
    ai.pos = { x: 3.5, z: 8 };
    ai.yaw = 0; // face -z
    expect(ai.canSee({ pos: { x: 3.5, z: 2 }, crouching: false, hidden: false })).toBe(false);
  });

  it("sees a standing player farther than a crouching one", () => {
    const { game, ai } = setup();
    openAllDoors(game);
    ai.pos = { x: -2.6, z: 0.5 };
    ai.yaw = Math.PI; // face +z toward the yard through the open front door
    const dist = (house1Neighbor.visionRange + house1Neighbor.crouchVisionRange) / 2;
    const pos = { x: -2.6, z: 0.5 + dist };
    expect(ai.canSee({ pos, crouching: false, hidden: false })).toBe(true);
    expect(ai.canSee({ pos, crouching: true, hidden: false })).toBe(false);
  });

  it("does not see a player hiding in a closet", () => {
    const { ai } = setup();
    const closet = house1.closets[0];
    ai.pos = { ...closet.exit };
    ai.yaw = Math.PI / 2;
    expect(ai.canSee({ pos: closet.exit, crouching: false, hidden: false })).toBe(true);
    expect(ai.canSee({ pos: closet.inside, crouching: false, hidden: true })).toBe(false);
  });
});

describe("neighbor chase, search, hide, caught", () => {
  it("chases a spotted player, searches when they hide, then returns to patrol", () => {
    const { game, ai } = setup();
    openAllDoors(game);
    ai.pos = { x: -2.6, z: 1.0 };
    ai.yaw = Math.PI;
    game.pos = { x: -2.6, z: 4.0 };
    step(ai, game, 0.1);
    expect(ai.state).toBe("chase");

    // Player hides in the living room closet.
    game.hideIn(house1.closets[0]);
    step(ai, game, 0.2);
    expect(ai.state).toBe("search");
    expect(ai.lastSeenPos).not.toBeNull();

    step(ai, game, house1Neighbor.searchDurationSec + 8);
    expect(ai.state).toBe("patrol");
    expect(game.caught).toBe(false);
  });

  it("catches an unhidden player who gets too close, and Try Again resets everything", () => {
    const { game, ai } = setup();
    ai.pos = { x: -2.6, z: 10 };
    game.pos = { x: -2.6, z: 10.5 };
    const door = game.doors[0];
    door.open = door.target = 1;
    game.crouching = true;
    step(ai, game, 0.1);
    expect(ai.state).toBe("caught");
    game.caught = ai.state === "caught";

    game.reset();
    ai.reset();
    expect(game.caught).toBe(false);
    expect(game.crouching).toBe(false);
    expect(game.hiddenIn).toBeNull();
    expect(game.pos).toEqual({ x: house1.spawn.x, z: house1.spawn.z });
    expect(game.doors.every((d) => d.open === 0 && d.target === 0)).toBe(true);
    expect(ai.state).toBe("patrol");
    expect(ai.pos).toEqual({ x: house1Neighbor.spawn!.x, z: house1Neighbor.spawn!.z });
  });

  it("cannot catch a player hidden in a closet", () => {
    const { game, ai } = setup();
    const closet = house1.closets[0];
    game.hideIn(closet);
    ai.pos = { x: closet.exit.x, z: closet.exit.z };
    step(ai, game, 1);
    expect(ai.state).not.toBe("caught");
  });

  it("does not walk through walls while chasing", () => {
    const { game, ai } = setup();
    ai.pos = { x: 3.5, z: 8 }; // yard, in front of the kitchen wall
    ai.yaw = 0;
    game.pos = { x: 3.5, z: 3 }; // inside kitchen
    // Force a chase toward the player through the wall.
    ai.state = "chase";
    ai.lastSeenPos = { ...game.pos };
    for (let t = 0; t < 6; t += 1 / 60) {
      ai.update(1 / 60, { pos: game.pos, crouching: false, hidden: true });
      expect(overlapsAny(ai.pos, buildCollider(house1), [], 0.2)).toBe(false);
    }
    expect(ai.pos.z).toBeGreaterThan(5); // still outside
  });
});

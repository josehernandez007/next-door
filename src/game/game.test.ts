import { describe, expect, it } from "vitest";
import { buildCollider, doorObb, moveWithCollision, overlapsAny } from "./collision";
import { house1 } from "./houses/house1";
import { validateHouse } from "./houses/validate";
import { CROUCH_SPEED, EYE_CROUCH, EYE_STAND, Game, WALK_SPEED } from "./player";
import type { HouseConfig } from "./houses/types";

const still = { forward: 0, strafe: 0 };

function run(game: Game, seconds: number, input = still) {
  for (let t = 0; t < seconds; t += 1 / 60) game.update(1 / 60, input);
}

describe("house config", () => {
  it("house 1 is valid", () => {
    expect(validateHouse(house1)).toEqual([]);
  });

  it("has the Split 1 rooms, locked basement door, and two closets", () => {
    const rooms = house1.rooms.map((r) => r.id);
    for (const id of ["yard", "porch", "living", "kitchen", "bedroom"]) expect(rooms).toContain(id);
    const basement = house1.doors.find((d) => d.id === "basement");
    expect(basement?.locked).toBe(true);
    expect(basement?.lockedPrompt).toBe("Basement Door — Locked (Key coming in Split 3)");
    expect(house1.closets).toHaveLength(2);
  });

  it("reports mistakes in a broken house file", () => {
    const broken: HouseConfig = {
      ...house1,
      walls: [...house1.walls, { ...house1.walls[0] }],
      doors: house1.doors.map((d) => (d.id === "basement" ? { ...d, lockedPrompt: undefined } : d)),
      spawn: { x: -7.1, z: 0, yaw: 0 },
    };
    const errors = validateHouse(broken);
    expect(errors.some((e) => e.includes("duplicate wall"))).toBe(true);
    expect(errors.some((e) => e.includes("lockedPrompt"))).toBe(true);
    expect(errors.some((e) => e.includes("spawn"))).toBe(true);
  });
});

describe("collision", () => {
  const collider = buildCollider(house1);
  const closed = house1.doors.map((d) => doorObb(d, 0));

  it("walls block the player", () => {
    // Walk west into the living room's west wall from inside.
    const end = moveWithCollision({ x: -5, z: 0.5 }, -5, 0, collider, closed);
    expect(end.x).toBeGreaterThanOrEqual(-7 + 0.3 - 1e-6);
    expect(overlapsAny(end, collider, closed)).toBe(false);
  });

  it("fence blocks the player", () => {
    const end = moveWithCollision({ x: -8, z: 12 }, -6, 0, collider, closed);
    expect(end.x).toBeGreaterThan(-11.85);
  });

  it("furniture blocks the player", () => {
    const end = moveWithCollision({ x: -4.7, z: -3.0 }, 0, -4, collider, closed);
    expect(end.z).toBeGreaterThan(-3.2);
  });

  it("a closed front door blocks the player", () => {
    const end = moveWithCollision({ x: -2.6, z: 6.3 }, 0, -3, collider, closed);
    expect(end.z).toBeGreaterThan(5.1);
  });

  it("an open front door lets the player through", () => {
    const front = house1.doors.find((d) => d.id === "front")!;
    const doors = house1.doors.map((d) => doorObb(d, d.id === "front" ? 1 : 0));
    expect(doorObb(front, 1).cz).not.toBeCloseTo(doorObb(front, 0).cz);
    const end = moveWithCollision({ x: -2.6, z: 6.3 }, 0, -3, collider, doors);
    expect(end.z).toBeLessThan(4.0);
  });

  it("the locked basement door stays closed and blocks", () => {
    const game = new Game(house1);
    game.pos = { x: 5.15, z: -4.4 };
    game.yaw = 0; // face -z, toward the basement door
    expect(game.promptFor(game.findTarget())).toBe("Basement Door — Locked (Key coming in Split 3)");
    game.interact();
    run(game, 1);
    const basement = game.doors.find((d) => d.door.id === "basement")!;
    expect(basement.open).toBe(0);
    expect(game.message).toBe("Basement Door — Locked (Key coming in Split 3)");
    run(game, 2, { forward: 1, strafe: 0 });
    expect(game.pos.z).toBeGreaterThanOrEqual(-6 + 0.3 - 1e-6);
  });
});

describe("doors in game", () => {
  it("opens smoothly and lets the player walk in", () => {
    const game = new Game(house1);
    game.pos = { x: -2.6, z: 6.6 };
    game.yaw = 0;
    expect(game.promptFor(game.findTarget())).toBe("Open Front Door");
    game.interact();
    game.update(0.1, still);
    const front = game.doors.find((d) => d.door.id === "front")!;
    expect(front.open).toBeGreaterThan(0);
    expect(front.open).toBeLessThan(1);
    run(game, 0.6);
    expect(front.open).toBe(1);
    run(game, 1.5, { forward: 1, strafe: 0 });
    expect(game.pos.z).toBeLessThan(4.5);
  });
});

describe("crouch", () => {
  it("lowers the eye height smoothly and slows walking", () => {
    const game = new Game(house1);
    expect(game.eyeHeight).toBe(EYE_STAND);
    game.toggleCrouch();
    expect(game.crouching).toBe(true);
    expect(game.speed).toBe(CROUCH_SPEED);
    expect(CROUCH_SPEED).toBeLessThan(WALK_SPEED);
    game.update(1 / 60, still);
    expect(game.eyeHeight).toBeLessThan(EYE_STAND);
    expect(game.eyeHeight).toBeGreaterThan(EYE_CROUCH);
    run(game, 1);
    expect(game.eyeHeight).toBeCloseTo(EYE_CROUCH, 2);

    const stand = new Game(house1);
    const crouch = new Game(house1);
    crouch.toggleCrouch();
    run(stand, 0.5, { forward: -1, strafe: 0 });
    run(crouch, 0.5, { forward: -1, strafe: 0 });
    const dStand = stand.pos.z - house1.spawn.z;
    const dCrouch = crouch.pos.z - house1.spawn.z;
    expect(dCrouch).toBeGreaterThan(0);
    expect(dCrouch).toBeLessThan(dStand * 0.6);

    crouch.toggleCrouch();
    run(crouch, 1);
    expect(crouch.crouching).toBe(false);
    expect(crouch.eyeHeight).toBeCloseTo(EYE_STAND, 2);
  });
});

describe("closets", () => {
  it("hides the player and lets them exit cleanly", () => {
    const game = new Game(house1);
    const closet = house1.closets[0];
    game.pos = { x: closet.exit.x, z: closet.exit.z };
    game.yaw = Math.PI / 2; // face -x, toward the living room closet
    expect(game.promptFor(game.findTarget())).toBe("Hide in Closet");
    game.interact();
    expect(game.hiddenIn?.id).toBe(closet.id);
    expect(game.pos).toEqual(closet.inside);
    expect(game.promptFor(game.findTarget())).toBe("Leave Closet");

    // Can't walk while hidden.
    run(game, 0.5, { forward: 1, strafe: 0 });
    expect(game.pos).toEqual(closet.inside);

    game.interact();
    expect(game.hiddenIn).toBeNull();
    expect(game.pos).toEqual(closet.exit);
    expect(overlapsAny(game.pos, game.collider, game.doorObbs())).toBe(false);
  });

  it("bedroom closet works too", () => {
    const game = new Game(house1);
    const closet = house1.closets[1];
    game.pos = { x: closet.exit.x, z: closet.exit.z };
    game.yaw = -Math.PI / 2; // face +x
    game.interact();
    expect(game.hiddenIn?.id).toBe(closet.id);
    game.interact();
    expect(game.hiddenIn).toBeNull();
    expect(game.pos).toEqual(closet.exit);
  });
});

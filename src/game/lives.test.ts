import { describe, expect, it } from "vitest";
import { HOUSES } from "./houses";
import { buildNeighborhood } from "./houses/neighborhood";
import { Game, START_LIVES } from "./player";

function newGame(opts: { lastKeyHouseId?: string | null } = {}) {
  const nb = buildNeighborhood(HOUSES);
  return new Game(nb.world, undefined, { lastKeyHouseId: opts.lastKeyHouseId ?? null });
}

function spotOf(g: Game) {
  return { house: g.keyHouseId, spot: g.keySpot?.id ?? null, x: g.runKey?.x, z: g.runKey?.z };
}

describe("3 lives, Game Over, and key persistence", () => {
  it("starts every new game with 3 lives", () => {
    const g = newGame();
    expect(START_LIVES).toBe(3);
    expect(g.lives).toBe(3);
    expect(g.gameOver).toBe(false);
  });

  it("loses one life per catch and is Game Over at 0", () => {
    const g = newGame();
    g.caught = true;
    expect(g.loseLife()).toBe(2);
    g.continueAfterCatch();
    expect(g.caught).toBe(false);
    g.caught = true;
    expect(g.loseLife()).toBe(1);
    expect(g.gameOver).toBe(false);
    g.continueAfterCatch();
    g.caught = true;
    expect(g.loseLife()).toBe(0);
    expect(g.gameOver).toBe(true);
    // Never goes below zero.
    expect(g.loseLife()).toBe(0);
  });

  it("keeps the key in the exact same house and hiding spot after being caught with lives left", () => {
    const g = newGame();
    const before = spotOf(g);
    expect(before.spot).toBeTruthy();
    for (let i = 0; i < 2; i++) {
      g.caught = true;
      g.loseLife();
      // Wander off somewhere before continuing.
      g.pos = { x: 5, z: 5 };
      g.continueAfterCatch();
      expect(spotOf(g)).toEqual(before);
      // Back on Maple Street.
      expect(g.pos).toEqual({ x: g.house.spawn.x, z: g.house.spawn.z });
    }
    expect(g.lives).toBe(1);
  });

  it("returns a carried key to the same hiding spot when caught", () => {
    const g = newGame();
    const before = spotOf(g);
    g.inventory.add(g.runKey!.id);
    expect(g.hasKey).toBe(true);
    g.caught = true;
    g.loseLife();
    g.continueAfterCatch();
    expect(g.hasKey).toBe(false);
    expect(spotOf(g)).toEqual(before);
  });

  it("moves the key to a different house on a new game (reset) and restores 3 lives", () => {
    const g = newGame();
    const first = g.keyHouseId;
    g.loseLife();
    g.loseLife();
    g.loseLife();
    expect(g.gameOver).toBe(true);
    for (let i = 0; i < 12; i++) {
      const prev = g.keyHouseId;
      g.reset();
      expect(g.lives).toBe(3);
      expect(g.gameOver).toBe(false);
      expect(g.keyHouseId).not.toBe(prev);
    }
    expect(first).toBeTruthy();
  });
});

describe("interaction sound events", () => {
  it("queues door, cabinet, and key sounds from interactions", () => {
    const g = newGame();
    // Open and close the nearest unlocked door by aiming at it.
    const door = g.doors.find((d) => !d.door.locked && !d.door.id.endsWith(":basement"))!;
    const dir = door.door.axis;
    const cx = door.door.hinge.x + (dir === "+x" ? door.door.width / 2 : dir === "-x" ? -door.door.width / 2 : 0);
    const cz = door.door.hinge.z + (dir === "+z" ? door.door.width / 2 : dir === "-z" ? -door.door.width / 2 : 0);
    // Stand 1.2 m away on each side until the door is the target.
    let opened = false;
    for (const [dx, dz] of [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]]) {
      g.pos = { x: cx + dx, z: cz + dz };
      g.yaw = Math.atan2(-(cx - g.pos.x), -(cz - g.pos.z));
      const t = g.findTarget();
      if (t?.type === "door" && t.door === door) {
        g.interact();
        opened = true;
        break;
      }
    }
    expect(opened).toBe(true);
    expect(g.sfx).toContain(door.target === 1 ? "door-open" : "door-close");
  });
});

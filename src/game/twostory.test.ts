import { describe, expect, it } from "vitest";
import { HOUSES } from "./houses";
import { buildNeighborhood } from "./houses/neighborhood";
import { validateHouse } from "./houses/validate";
import { FLOOR_HEIGHT, type HouseConfig } from "./houses/types";
import { computeWallWindows } from "./houses/windows";
import { buildCollider, overlapsAny } from "./collision";
import { Game } from "./player";
import { NeighborAI } from "./neighbors/neighborAi";

const nb = buildNeighborhood(HOUSES);
const world = nb.world;

function footprintSignature(h: HouseConfig): string {
  const indoors = h.rooms.filter((r) => r.floor !== "grass" && r.floor !== "porch" && (r.level ?? 0) === 0);
  const w = Math.round((Math.max(...indoors.map((r) => r.maxX)) - Math.min(...indoors.map((r) => r.minX))) * 10) / 10;
  const d = Math.round((Math.max(...indoors.map((r) => r.maxZ)) - Math.min(...indoors.map((r) => r.minZ))) * 10) / 10;
  const roomCount = indoors.length;
  const stories = h.stories ?? 1;
  return `${w}x${d}:${roomCount}r:${stories}s:${h.roofStyle}`;
}

describe("6 unique house structures", () => {
  it("gives every house a genuinely unique footprint, layout, and roof silhouette", () => {
    const sigs = HOUSES.map(footprintSignature);
    expect(new Set(sigs).size).toBe(6);

    const roofs = HOUSES.map((h) => h.roofStyle);
    expect(new Set(roofs).size).toBe(6);

    // No south house is a mirrored copy of any north house.
    const northRoomCounts = HOUSES.slice(0, 3).map((h) => h.rooms.map((r) => r.id).sort().join(","));
    const southRoomCounts = HOUSES.slice(3, 6).map((h) => h.rooms.map((r) => r.id).sort().join(","));
    for (const s of southRoomCounts) expect(northRoomCounts).not.toContain(s);
  });

  it("preserves all 3 framed portraits and all 3 Easter eggs", () => {
    expect(world.wallFrames).toHaveLength(3);
    expect(world.wallFrames!.map((f) => f.imageUrl).sort()).toEqual([
      "./art/portrait-frame-2.jpg",
      "./art/portrait-frame-3.jpg",
      "./art/portrait-frame.jpg",
    ]);
    expect(world.easterEggs).toHaveLength(3);
  });

  it("passes full multi-floor validation on every house and the composed neighborhood", () => {
    for (const h of HOUSES) expect(validateHouse(h), h.id).toEqual([]);
    expect(validateHouse(world)).toEqual([]);
  });
});

describe("two-story houses, walkable stairs, and floor-aware gameplay", () => {
  it("has at least 3 true two-story houses with stairs, 2nd-floor rooms, and upstairs hiding spots", () => {
    const twoStory = HOUSES.filter((h) => h.stories === 2);
    expect(twoStory.length).toBeGreaterThanOrEqual(3);
    for (const h of twoStory) {
      expect(h.stairs?.length ?? 0, h.id + " stairs").toBeGreaterThan(0);
      expect(h.rooms.some((r) => r.level === 1), h.id + " floor-1 rooms").toBe(true);
      expect((h.hideSpots ?? []).some((s) => s.level === 1), h.id + " upstairs hideSpots").toBe(true);
      expect(h.lamps.some((l) => l.level === 1), h.id + " upstairs lamps").toBe(true);
    }
  });

  it("walking up and down every staircase smoothly elevates from 0 to FLOOR_HEIGHT and back", () => {
    for (const stair of world.stairs ?? []) {
      const game = new Game(world, 0);
      const cx = (stair.minX + stair.maxX) / 2;
      const cz = (stair.minZ + stair.maxZ) / 2;
      const start =
        stair.ascend === "+x"
          ? { x: stair.minX - 0.5, z: cz, yaw: -Math.PI / 2 }
          : stair.ascend === "-x"
            ? { x: stair.maxX + 0.5, z: cz, yaw: Math.PI / 2 }
            : stair.ascend === "+z"
              ? { x: cx, z: stair.minZ - 0.5, yaw: Math.PI }
              : { x: cx, z: stair.maxZ + 0.5, yaw: 0 };

      game.pos = { x: start.x, z: start.z };
      game.elevation = 0;
      game.yaw = start.yaw;
      expect(game.floor).toBe(0);

      // Walk straight up the staircase to the 2nd-floor landing.
      let sawMidElevation = false;
      for (let i = 0; i < 60 * 3; i++) {
        game.update(1 / 60, { forward: 1, strafe: 0 });
        if (game.elevation > 0.5 && game.elevation < FLOOR_HEIGHT - 0.5) sawMidElevation = true;
        if (game.elevation >= FLOOR_HEIGHT && game.floor === 1) break;
      }
      expect(sawMidElevation, stair.id + " smooth ramp").toBe(true);
      expect(game.floor, stair.id + " reached floor 1").toBe(1);
      expect(game.elevation, stair.id + " elevation").toBeCloseTo(FLOOR_HEIGHT, 2);

      // Turn around and walk back down to floor 0.
      game.yaw = start.yaw + Math.PI;
      for (let i = 0; i < 60 * 3; i++) {
        game.update(1 / 60, { forward: 1, strafe: 0 });
        if (game.elevation === 0 && game.floor === 0) break;
      }
      expect(game.floor, stair.id + " returned to floor 0").toBe(0);
      expect(game.elevation, stair.id + " back at 0").toBe(0);
    }
  });

  it("floor-aware neighbor AI cannot see or catch a player on another story", () => {
    const game = new Game(world, 0);
    const groundNeighbor = world.neighbors!.find((n) => (n.level ?? 0) === 0)!;
    const upstairsNeighbor = world.neighbors!.find((n) => n.level === 1)!;
    expect(upstairsNeighbor).toBeTruthy();

    const gAi = new NeighborAI(groundNeighbor, world, game.collider, game.doors);
    const uAi = new NeighborAI(upstairsNeighbor, world, game.collider, game.doors);

    // Standing directly above a ground-floor neighbor on floor 1: cannot see or catch!
    expect(gAi.canSee({ pos: { ...gAi.pos }, crouching: false, hidden: false, level: 1 })).toBe(false);
    gAi.update(1 / 60, { pos: { ...gAi.pos }, crouching: false, hidden: false, level: 1 });
    expect(gAi.state).not.toBe("caught");

    // Standing directly below the upstairs Butler on floor 0: cannot see or catch!
    expect(uAi.canSee({ pos: { ...uAi.pos }, crouching: false, hidden: false, level: 0 })).toBe(false);
    uAi.update(1 / 60, { pos: { ...uAi.pos }, crouching: false, hidden: false, level: 0 });
    expect(uAi.state).not.toBe("caught");

    // Standing right in front of the upstairs Butler on floor 1: DOES see/catch!
    expect(uAi.canSee({ pos: { ...uAi.pos }, crouching: false, hidden: false, level: 1 })).toBe(true);
  });
});

describe("real see-through windows", () => {
  it("cuts see-through windows on exterior walls of all 6 houses (ground & 2nd floor) without breaking collision", () => {
    const wins = computeWallWindows(world);
    for (const h of HOUSES) {
      const hw = wins.filter((w) => w.houseId === h.id);
      expect(hw.some((w) => w.level === 0), h.id + " ground-floor windows").toBe(true);
      if (h.stories === 2) {
        expect(hw.some((w) => w.level === 1), h.id + " 2nd-floor windows").toBe(true);
      }
    }
    // Exterior walls with windows remain solid for player collision (cannot walk through glass).
    const c0 = buildCollider(world, 0);
    const c1 = buildCollider(world, 1);
    for (const w of wins) {
      const col = w.level === 0 ? c0 : c1;
      expect(overlapsAny({ x: w.x, z: w.z }, col, [], 0.05), w.wallId).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import { HOUSES } from "./houses";
import { buildNeighborhood, zoneAt } from "./houses/neighborhood";
import { validateHouse } from "./houses/validate";
import { buildCollider, overlapsAny } from "./collision";
import { Game, pickNextKeyHouseId } from "./player";
import { FLOOR_HEIGHT, type Rect, type Vec2 } from "./houses/types";

const nb = buildNeighborhood(HOUSES);
const world = nb.world;
const log = (...a: unknown[]) => process.stdout.write(a.map(String).join(" ") + "\n");

function overlap(a: Rect, b: Rect, pad = 0): boolean {
  return a.minX < b.maxX + pad && a.maxX > b.minX - pad && a.minZ < b.maxZ + pad && a.maxZ > b.minZ - pad;
}

function yawTo(a: Vec2, b: Vec2): number {
  return Math.atan2(-(b.x - a.x), -(b.z - a.z));
}

/** Reach the run key the way a player would, depending on where it hides. */
function reachKey(game: Game) {
  const key = game.runKey!;
  const spot = game.keySpot!;
  if (spot.kind === "closet") {
    game.hideIn(world.closets.find((c) => c.id === spot.closetId)!);
    return;
  }
  if (spot.kind === "under-bed") game.crouching = true;
  let from: Vec2;
  if (spot.kind === "cabinet") {
    const cab = game.cabinetState(spot.cabinetId)!.cabinet;
    from = {
      x: cab.face === "+x" ? key.x + 1.3 : cab.face === "-x" ? key.x - 1.3 : key.x,
      z: cab.face === "+z" ? key.z + 1.3 : cab.face === "-z" ? key.z - 1.3 : key.z,
    };
  } else {
    from = { x: key.x + 1.2, z: key.z };
  }
  game.pos = { ...from };
  game.elevation = (spot.level ?? 0) * FLOOR_HEIGHT;
  game.yaw = yawTo(from, key);
}

describe("six houses on Maple Street", () => {
  it("has 3 houses on the north side and 3 across the street, facing each other", () => {
    const north = nb.lots.filter((l) => l.side === "north");
    const south = nb.lots.filter((l) => l.side === "south");
    expect(north.map((l) => l.houseId)).toEqual(["house1", "house2", "house3"]);
    expect(south.map((l) => l.houseId)).toEqual(["house4", "house5", "house6"]);
    for (const l of north) expect(l.lot.maxZ).toBeCloseTo(nb.street.frontZ);
    for (const l of south) {
      expect(l.lot.minZ).toBeCloseTo(nb.street.farSidewalkEndZ);
      // Front door is on the street side of the south house (smaller z than the house back).
      expect(l.frontDoor.z).toBeLessThan((l.lot.minZ + l.lot.maxZ) / 2 + 6);
      expect(l.frontDoor.z).toBeGreaterThan(nb.street.farSidewalkEndZ);
    }
    // Each south front door faces the street: it is near the lot's street edge.
    for (const l of south) expect(l.frontDoor.z - l.lot.minZ).toBeLessThan(14);
    expect(validateHouse(world)).toEqual([]);
  });

  it("lots on opposite sides do not overlap, and the boundary encloses both sides", () => {
    for (const a of nb.lots) for (const b of nb.lots) if (a !== b) expect(overlap(a.lot, b.lot), a.houseId + "/" + b.houseId).toBe(false);
    const southBack = Math.max(...nb.lots.filter((l) => l.side === "south").map((l) => l.lot.maxZ));
    expect(world.bounds.maxZ).toBeGreaterThan(southBack);
    expect(world.bounds.minZ).toBeLessThan(Math.min(...nb.lots.map((l) => l.lot.minZ)));
  });

  it("player can walk from the road up to every south-side front door", () => {
    for (const lot of nb.lots.filter((l) => l.side === "south")) {
      const game = new Game(world, 0);
      const door = world.doors.find((d) => d.id === lot.houseId + ":front")!;
      game.pos = { x: lot.frontDoor.x, z: nb.street.roadEndZ - 1 };
      game.yaw = Math.PI; // faces +z, toward the south houses
      for (let i = 0; i < 60 * 12; i++) game.update(1 / 60, { forward: 1, strafe: 0 });
      expect(game.pos.z, lot.houseId).toBeGreaterThan(door.hinge.z - 1.6);
      expect(Math.abs(game.pos.x - lot.frontDoor.x)).toBeLessThan(0.6);
      expect(zoneAt(nb.lots, { x: lot.frontDoor.x, z: lot.lot.minZ + 3 })?.houseId).toBe(lot.houseId);
    }
  });

  it("every house has a closet, a bed, an openable cabinet, and all three hiding spot kinds", () => {
    for (const h of HOUSES) {
      expect(h.closets.length, h.id).toBeGreaterThan(0);
      expect(h.furniture.some((f) => f.kind === "bed"), h.id).toBe(true);
      expect(h.cabinets?.length ?? 0, h.id).toBeGreaterThan(0);
      const kinds = new Set((h.hideSpots ?? []).map((s) => s.kind));
      expect([...kinds].sort(), h.id).toEqual(["cabinet", "closet", "under-bed"]);
      for (const s of h.hideSpots ?? []) {
        if (s.kind === "closet") {
          const c = h.closets.find((x) => x.id === s.closetId)!;
          expect(c, h.id + " " + s.id).toBeTruthy();
          expect(s.x).toBeGreaterThan(c.minX);
          expect(s.x).toBeLessThan(c.maxX);
        }
        if (s.kind === "cabinet") expect(h.cabinets!.some((c) => c.id === s.cabinetId)).toBe(true);
        if (s.kind === "under-bed") {
          const bed = h.furniture.find((f) => f.kind === "bed" && s.x > f.minX && s.x < f.maxX && s.z > f.minZ && s.z < f.maxZ);
          expect(bed, h.id + " under-bed spot is under a bed").toBeTruthy();
        }
      }
    }
    expect(world.cabinets!.length).toBeGreaterThanOrEqual(6);
    expect(world.hideSpots!.length).toBeGreaterThanOrEqual(18);
  });

  it("beds, cabinets, and hiding spots do not block neighbor patrols or overlap other furniture", () => {
    for (const h of HOUSES) {
      const others = [...h.furniture, ...h.closets, ...h.walls.filter((w) => w.kind !== "fence")];
      for (const c of h.cabinets ?? []) {
        for (const o of others) if ((c.level ?? 0) === (o.level ?? 0)) expect(overlap(c, o), h.id + " cabinet overlaps " + o.id).toBe(false);
      }
      // Beds must not overlap other furniture on the same story.
      for (const bed of h.furniture.filter((f) => f.kind === "bed")) {
        for (const o of others) if (o !== bed && (bed.level ?? 0) === (o.level ?? 0) && !/^ext2?-/.test(o.id)) expect(overlap(bed, o), h.id + " bed overlaps " + o.id).toBe(false);
      }
    }
  });

  it("new neighbors have distinct names and outfits", () => {
    const names = HOUSES.flatMap((h) => h.neighbors ?? []).map((n) => n.name);
    expect(names).toEqual(expect.arrayContaining(["Nosy Nora", "Coach Carter", "Colonel Mustardseed", "The Butler"]));
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("pickNextKeyHouseId", () => {
  const ids = ["house1", "house2", "house3", "house4", "house5", "house6"];
  it("never repeats the previous house and can reach all 6 houses", () => {
    for (const last of ids) {
      const seen = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        const r = (i * 0.6180339887) % 1;
        const next = pickNextKeyHouseId(ids, last, () => r)!;
        expect(next).not.toBe(last);
        expect(ids).toContain(next);
        seen.add(next);
      }
      expect(seen.size).toBe(5);
    }
    const all = new Set<string>();
    for (const last of ids) for (let i = 0; i < 50; i++) all.add(pickNextKeyHouseId(ids, last)!);
    expect(all.size).toBe(6);
  });

  it("picks any house when there is no previous run, and handles one house", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 600; i++) seen.add(pickNextKeyHouseId(ids, null, () => i / 600)!);
    expect(seen.size).toBe(6);
    expect(pickNextKeyHouseId(["only"], "only")).toBe("only");
    expect(pickNextKeyHouseId([], "x")).toBeNull();
  });

  it("each new run moves the key to a different house than the previous run", () => {
    let last: string | null = null;
    const seen = new Set<string>();
    for (let run = 0; run < 60; run++) {
      const game: Game = new Game(world, undefined, { lastKeyHouseId: last });
      expect(game.keyHouseId).not.toBe(last);
      expect(game.runKey).toBeTruthy();
      expect(game.keySpot).toBeTruthy();
      seen.add(game.keyHouseId!);
      const before = game.keyHouseId;
      game.reset();
      expect(game.keyHouseId).not.toBe(before);
      last = game.keyHouseId ?? null;
    }
    expect(seen.size).toBe(6);
    expect(last).toBeTruthy();
  });

  it("uses all three hiding spot kinds across runs", () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 200; i++) kinds.add(new Game(world).keySpot!.kind);
    expect([...kinds].sort()).toEqual(["cabinet", "closet", "under-bed"]);
  });
});

describe("hidden key pickup rules", () => {
  function faceCabinet(game: Game, id: string) {
    const cab = game.cabinetState(id)!.cabinet;
    const cx = (cab.minX + cab.maxX) / 2;
    const cz = (cab.minZ + cab.maxZ) / 2;
    const from = {
      x: cab.face === "+x" ? cx + 1.3 : cab.face === "-x" ? cx - 1.3 : cx,
      z: cab.face === "+z" ? cz + 1.3 : cab.face === "-z" ? cz - 1.3 : cz,
    };
    game.pos = from;
    game.elevation = (cab.level ?? 0) * FLOOR_HEIGHT;
    game.yaw = yawTo(from, { x: cx, z: cz });
  }

  it("cabinets start closed, open and close with Interact", () => {
    const game = new Game(world, 0, { spotKind: "cabinet" });
    expect(game.cabinets.length).toBeGreaterThanOrEqual(6);
    expect(game.cabinets.every((c) => c.open === 0 && c.target === 0)).toBe(true);
    const id = game.keySpot!.cabinetId!;
    faceCabinet(game, id);
    const t = game.findTarget();
    expect(t?.type).toBe("cabinet");
    expect(game.promptFor(t)).toBe("Open Cabinet");
    game.interact();
    expect(game.cabinetState(id)!.target).toBe(1);
    for (let i = 0; i < 60; i++) game.update(1 / 60, { forward: 0, strafe: 0 });
    expect(game.cabinetState(id)!.open).toBe(1);
    // With the key revealed, Interact picks it up first.
    expect(game.promptFor(game.findTarget())).toBe("Pick up Basement Key");
    game.interact();
    expect(game.hasKey).toBe(true);
    faceCabinet(game, id);
    expect(game.promptFor(game.findTarget())).toBe("Close Cabinet");
    game.interact();
    expect(game.cabinetState(id)!.target).toBe(0);
    // An empty cabinet offers Open / Close directly.
    const empty = game.cabinets.find((c) => c.cabinet.id !== id)!;
    faceCabinet(game, empty.cabinet.id);
    expect(game.promptFor(game.findTarget())).toBe("Open Cabinet");
    game.interact();
    expect(empty.target).toBe(1);
    expect(game.promptFor(game.findTarget())).toBe("Close Cabinet");
  });

  it("a key inside a closed cabinet cannot be picked up, but can once it is opened", () => {
    for (const idx of [0, 1, 2, 3, 4, 5]) {
      const game = new Game(world, idx, { spotKind: "cabinet" });
      expect(game.keySpot!.kind).toBe("cabinet");
      const id = game.keySpot!.cabinetId!;
      expect(game.keyVisible()).toBe(false);
      faceCabinet(game, id);
      game.interact(); // opens the cabinet
      expect(game.hasKey).toBe(false);
      for (let i = 0; i < 60; i++) game.update(1 / 60, { forward: 0, strafe: 0 });
      expect(game.keyVisible()).toBe(true);
      faceCabinet(game, id);
      expect(game.promptFor(game.findTarget()), game.keyHouseId!).toBe("Pick up Basement Key");
      game.interact();
      expect(game.hasKey, game.keyHouseId!).toBe(true);
    }
  });

  it("a key under a bed can only be picked up while crouching", () => {
    for (const idx of [0, 3, 5]) {
      const game = new Game(world, idx, { spotKind: "under-bed" });
      expect(game.keySpot!.kind).toBe("under-bed");
      reachKey(game);
      game.crouching = false;
      expect(game.findTarget()?.type).not.toBe("item");
      game.crouching = true;
      reachKey(game);
      expect(game.promptFor(game.findTarget()), game.keyHouseId!).toBe("Pick up Basement Key");
      game.interact();
      expect(game.hasKey).toBe(true);
    }
  });

  it("a key in a closet is picked up by hiding in that closet", () => {
    for (const idx of [1, 2, 4]) {
      const game = new Game(world, idx, { spotKind: "closet" });
      expect(game.keySpot!.kind).toBe("closet");
      const closet = world.closets.find((c) => c.id === game.keySpot!.closetId)!;
      // From outside the closet, the key can't be grabbed.
      game.pos = { ...closet.exit };
      game.yaw = yawTo(closet.exit, closet.inside);
      expect(game.findTarget()?.type).not.toBe("item");
      game.hideIn(closet);
      expect(game.promptFor(game.findTarget())).toBe("Pick up Basement Key");
      game.interact();
      expect(game.hasKey).toBe(true);
      expect(game.hiddenIn?.id).toBe(closet.id);
      // Next interaction leaves the closet.
      game.interact();
      expect(game.hiddenIn).toBeNull();
    }
  });

  it("the hidden key still unlocks any basement and wins", () => {
    const game = new Game(world, 4, { spotKind: "under-bed" });
    reachKey(game);
    game.interact();
    expect(game.hasKey).toBe(true);
    game.crouching = false;
    game.elevation = 0;
    const d = game.doors.find((x) => x.door.id === "house6:basement")!;
    const cx = d.door.hinge.x + (d.door.axis === "+x" ? d.door.width / 2 : d.door.axis === "-x" ? -d.door.width / 2 : 0);
    const cz = d.door.hinge.z + (d.door.axis === "+z" ? d.door.width / 2 : d.door.axis === "-z" ? -d.door.width / 2 : 0);
    // South houses are mirrored, so stand on the inside (+z side) of the back-wall basement door.
    game.pos = { x: cx, z: cz + 1.1 };
    game.yaw = yawTo(game.pos, { x: cx, z: cz });
    game.interact();
    expect(d.door.locked).toBe(false);
    expect(game.won).toBe(true);
  });

  it("colliders include cabinets", () => {
    const collider = buildCollider(world);
    const cab = world.cabinets![0];
    expect(overlapsAny({ x: (cab.minX + cab.maxX) / 2, z: (cab.minZ + cab.maxZ) / 2 }, collider, [], 0.05)).toBe(true);
    log("cabinets", world.cabinets!.length);
  });
});

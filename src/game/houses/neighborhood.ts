import { HOUSES } from "./index";
import type { HouseConfig, Rect, Vec2 } from "./types";

/**
 * Walkable neighborhood: every house placed side by side on one street.
 *
 * To add House #4 later, create house4.ts and add it to HOUSES in index.ts.
 * It is placed to the right of the last house automatically, with its IDs
 * prefixed and its coordinates offset.
 */

export interface Lot {
  houseId: string;
  address: string;
  /** Where this house's local origin ended up in world coordinates. */
  offsetX: number;
  offsetZ: number;
  /** The lot rectangle in world coordinates. */
  lot: Rect;
  /** Front door center in world coordinates. */
  frontDoor: Vec2;
}

export interface StreetLayout {
  /** Front edge of the lots (lots are north of this, smaller z). */
  frontZ: number;
  sidewalkEndZ: number;
  roadStartZ: number;
  roadEndZ: number;
  farSidewalkEndZ: number;
  minX: number;
  maxX: number;
}

export interface Neighborhood {
  world: HouseConfig;
  lots: Lot[];
  street: StreetLayout;
}

export const STREET_NAME = "Maple Street";
const GAP = 8; // meters between lots
const MARGIN = 6; // meters of ground past the end lots
const SIDEWALK = 2.6;
const CURB = 0.25;
const ROAD = 7;

export function prefixed(houseId: string, id: string): string {
  return houseId + ":" + id;
}

function shiftRect<T extends Rect>(r: T, dx: number, dz: number, houseId: string): T {
  return {
    ...r,
    id: prefixed(houseId, (r as unknown as { id: string }).id),
    minX: r.minX + dx,
    maxX: r.maxX + dx,
    minZ: r.minZ + dz,
    maxZ: r.maxZ + dz,
  };
}

/** Compose houses into one neighborhood. Defaults to all registered houses. */
export function buildNeighborhood(houses: HouseConfig[] = HOUSES): Neighborhood {
  const lots: Lot[] = [];
  const world: HouseConfig = {
    id: "neighborhood",
    name: "Next Door",
    address: STREET_NAME,
    difficulty: "Easy",
    tagline: "One street, every neighbor.",
    rooms: [],
    walls: [],
    doors: [],
    closets: [],
    furniture: [],
    lamps: [],
    spawn: { x: 0, z: 0, yaw: 0 },
    bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
    neighbors: [],
    items: [],
    easterEggs: [],
    wallFrames: [],
    lots,
  };

  const totalWidth = houses.reduce((s, h) => s + (h.bounds.maxX - h.bounds.minX), 0) + GAP * (houses.length - 1);
  let cursor = -totalWidth / 2;
  const frontZ = 0;

  for (const h of houses) {
    const dx = cursor - h.bounds.minX;
    const dz = frontZ - h.bounds.maxZ; // line every lot's front up with the sidewalk
    const id = h.id;
    lots.push({
      houseId: id,
      address: h.address,
      offsetX: dx,
      offsetZ: dz,
      lot: { minX: h.bounds.minX + dx, maxX: h.bounds.maxX + dx, minZ: h.bounds.minZ + dz, maxZ: frontZ },
      frontDoor: (() => {
        const d = h.doors.find((x) => x.id === "front");
        return d ? { x: d.hinge.x + (d.axis === "+x" ? d.width / 2 : d.axis === "-x" ? -d.width / 2 : 0) + dx, z: d.hinge.z + dz } : { x: h.spawn.x + dx, z: h.spawn.z + dz };
      })(),
    });

    world.rooms.push(...h.rooms.map((r) => shiftRect(r, dx, dz, id)));
    // Drop the front-yard fence so the yard opens straight onto the sidewalk.
    world.walls.push(
      ...h.walls.filter((w) => !w.id.startsWith("fence-front")).map((w) => shiftRect(w, dx, dz, id)),
    );
    world.doors.push(
      ...h.doors.map((d) => ({
        ...d,
        id: prefixed(id, d.id),
        hinge: { x: d.hinge.x + dx, z: d.hinge.z + dz },
        lockedPrompt: d.locked ? d.name + " — Locked (Find the " + h.address + " Key)" : d.lockedPrompt,
      })),
    );
    world.closets.push(
      ...h.closets.map((c) => ({
        ...shiftRect(c, dx, dz, id),
        inside: { x: c.inside.x + dx, z: c.inside.z + dz },
        exit: { x: c.exit.x + dx, z: c.exit.z + dz },
      })),
    );
    world.furniture.push(...h.furniture.map((f) => shiftRect(f, dx, dz, id)));
    world.lamps.push(...h.lamps.map((l) => ({ ...l, x: l.x + dx, z: l.z + dz })));
    for (const n of h.neighbors ?? []) {
      world.neighbors!.push({
        ...n,
        id: prefixed(id, n.id),
        spawn: n.spawn ? { ...n.spawn, x: n.spawn.x + dx, z: n.spawn.z + dz } : undefined,
        patrolWaypoints: n.patrolWaypoints.map((p) => ({ x: p.x + dx, z: p.z + dz })),
      });
    }
    for (const p of h.neighborPatrol ?? []) {
      (world.neighborPatrol ??= []).push({
        ...p,
        neighborId: prefixed(id, p.neighborId),
        waypoints: p.waypoints.map((w) => ({ x: w.x + dx, z: w.z + dz })),
      });
    }
    for (const item of h.items ?? []) {
      world.items!.push({
        ...item,
        id: prefixed(id, item.id),
        x: item.x + dx,
        z: item.z + dz,
        unlocks: item.unlocks ? prefixed(id, item.unlocks) : undefined,
        label: h.address + " Key",
      });
    }
    for (const e of h.easterEggs ?? []) {
      world.easterEggs!.push({ ...e, id: prefixed(id, e.id), x: e.x + dx, z: e.z + dz });
    }
    for (const f of h.wallFrames ?? []) {
      world.wallFrames!.push({ ...f, id: prefixed(id, f.id), x: f.x + dx, z: f.z + dz });
    }

    cursor += h.bounds.maxX - h.bounds.minX + GAP;
  }

  const left = lots.length ? lots[0].lot.minX : -10;
  const right = lots.length ? lots[lots.length - 1].lot.maxX : 10;
  const backZ = Math.min(...lots.map((l) => l.lot.minZ), -10);
  const street: StreetLayout = {
    frontZ,
    sidewalkEndZ: frontZ + SIDEWALK,
    roadStartZ: frontZ + SIDEWALK + CURB,
    roadEndZ: frontZ + SIDEWALK + CURB + ROAD,
    farSidewalkEndZ: frontZ + SIDEWALK + CURB + ROAD + CURB + SIDEWALK,
    minX: left - MARGIN,
    maxX: right + MARGIN,
  };
  world.street = street;

  // Outer boundary: invisible walls just past the edges of the neighborhood.
  const bMinZ = backZ - 3;
  const bMaxZ = street.farSidewalkEndZ + 3;
  const bMinX = street.minX;
  const bMaxX = street.maxX;
  const T = 0.5;
  world.walls.push(
    { id: "boundary-north", kind: "wall", minX: bMinX - T, maxX: bMaxX + T, minZ: bMinZ - T, maxZ: bMinZ },
    { id: "boundary-south", kind: "wall", minX: bMinX - T, maxX: bMaxX + T, minZ: bMaxZ, maxZ: bMaxZ + T },
    { id: "boundary-west", kind: "wall", minX: bMinX - T, maxX: bMinX, minZ: bMinZ - T, maxZ: bMaxZ + T },
    { id: "boundary-east", kind: "wall", minX: bMaxX, maxX: bMaxX + T, minZ: bMinZ - T, maxZ: bMaxZ + T },
  );
  world.bounds = { minX: bMinX, maxX: bMaxX, minZ: bMinZ, maxZ: bMaxZ };

  // Spawn on the sidewalk in the middle of the street, facing the houses.
  world.spawn = { x: 0, z: frontZ + SIDEWALK / 2, yaw: 0 };
  return { world, lots, street };
}

/** Which lot (if any) the player is standing in. */
export function zoneAt(lots: Lot[], p: Vec2, frontZ = 0): Lot | null {
  if (p.z > frontZ + 0.3) return null;
  return lots.find((l) => p.x >= l.lot.minX && p.x <= l.lot.maxX && p.z >= l.lot.minZ - 3) ?? null;
}

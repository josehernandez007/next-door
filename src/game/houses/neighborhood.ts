import { HOUSES } from "./index";
import type { Cabinet, Door, HideSpot, HouseConfig, Rect, RoofStyle, Staircase, Vec2 } from "./types";

/**
 * Walkable neighborhood: houses on both sides of Maple Street.
 *
 * Houses with side "south" stand across the street, mirrored along Z so their
 * front doors, porches, walkways, and yard signs face the street (toward -z).
 * Every other house stands on the north side, facing +z.
 */

export interface Lot {
  houseId: string;
  address: string;
  side: "north" | "south";
  stories: 1 | 2;
  roofStyle: RoofStyle;
  roofColor?: number;
  /** Where this house's local origin ended up in world coordinates. */
  offsetX: number;
  offsetZ: number;
  /** The lot rectangle in world coordinates. */
  lot: Rect;
  /** Front door center in world coordinates. */
  frontDoor: Vec2;
}

export interface StreetLayout {
  /** Front edge of the north lots (north lots are north of this, smaller z). */
  frontZ: number;
  sidewalkEndZ: number;
  roadStartZ: number;
  roadEndZ: number;
  farSidewalkEndZ: number;
  /** Street-facing edge of the south lots (== farSidewalkEndZ). */
  southFrontZ: number;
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

function flipAxis(a: Door["axis"]): Door["axis"] {
  return a === "+z" ? "-z" : a === "-z" ? "+z" : a;
}

function flipFace(a: Cabinet["face"]): Cabinet["face"] {
  return a === "+z" ? "-z" : a === "-z" ? "+z" : a;
}

function flipAscend(a: Staircase["ascend"]): Staircase["ascend"] {
  return a === "+z" ? "-z" : a === "-z" ? "+z" : a;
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
    stairs: [],
    spawn: { x: 0, z: 0, yaw: 0 },
    bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
    neighbors: [],
    items: [],
    easterEggs: [],
    wallFrames: [],
    cabinets: [],
    hideSpots: [],
    lots,
  };

  const north = houses.filter((h) => h.side !== "south");
  const south = houses.filter((h) => h.side === "south");
  const frontZ = 0;
  const street: StreetLayout = {
    frontZ,
    sidewalkEndZ: frontZ + SIDEWALK,
    roadStartZ: frontZ + SIDEWALK + CURB,
    roadEndZ: frontZ + SIDEWALK + CURB + ROAD,
    farSidewalkEndZ: frontZ + SIDEWALK + CURB + ROAD + CURB + SIDEWALK,
    southFrontZ: frontZ + SIDEWALK + CURB + ROAD + CURB + SIDEWALK,
    minX: 0,
    maxX: 0,
  };

  const placeRow = (row: HouseConfig[], side: "north" | "south") => {
    const totalWidth = row.reduce((s, h) => s + (h.bounds.maxX - h.bounds.minX), 0) + GAP * Math.max(0, row.length - 1);
    let cursor = -totalWidth / 2;
    for (const h of row) {
      const dx = cursor - h.bounds.minX;
      const id = h.id;
      const mirrored = side === "south";
      const dz = mirrored ? 0 : frontZ - h.bounds.maxZ;
      const southFront = street.southFrontZ;
      const tz = (z: number) => (mirrored ? southFront + (h.bounds.maxZ - z) : z + dz);
      const rect = <T extends Rect>(r: T): T => ({
        ...r,
        id: prefixed(id, (r as unknown as { id: string }).id),
        minX: r.minX + dx,
        maxX: r.maxX + dx,
        minZ: mirrored ? tz(r.maxZ) : r.minZ + dz,
        maxZ: mirrored ? tz(r.minZ) : r.maxZ + dz,
      });
      const pt = (p: Vec2): Vec2 => ({ x: p.x + dx, z: tz(p.z) });
      const yaw = (y: number) => (mirrored ? Math.PI - y : y);

      const fd = h.doors.find((x) => x.id === "front");
      lots.push({
        houseId: id,
        address: h.address,
        side,
        stories: h.stories ?? 1,
        roofStyle: h.roofStyle ?? "gable",
        roofColor: h.roofColor,
        offsetX: dx,
        offsetZ: mirrored ? southFront + h.bounds.maxZ : dz,
        lot: {
          minX: h.bounds.minX + dx,
          maxX: h.bounds.maxX + dx,
          minZ: mirrored ? southFront : h.bounds.minZ + dz,
          maxZ: mirrored ? southFront + (h.bounds.maxZ - h.bounds.minZ) : frontZ,
        },
        frontDoor: fd
          ? pt({ x: fd.hinge.x + (fd.axis === "+x" ? fd.width / 2 : fd.axis === "-x" ? -fd.width / 2 : 0), z: fd.hinge.z })
          : pt(h.spawn),
      });

      world.rooms.push(...h.rooms.map((r) => rect(r)));
      // Drop the front-yard fence so the yard opens straight onto the sidewalk.
      world.walls.push(...h.walls.filter((w) => !w.id.startsWith("fence-front")).map((w) => rect(w)));
      world.doors.push(
        ...h.doors.map((d) => ({
          ...d,
          id: prefixed(id, d.id),
          hinge: pt(d.hinge),
          axis: mirrored ? flipAxis(d.axis) : d.axis,
          swing: (mirrored ? -d.swing : d.swing) as 1 | -1,
          lockedPrompt: d.locked ? d.name + " — Locked (Find the Basement Key)" : d.lockedPrompt,
        })),
      );
      world.closets.push(
        ...h.closets.map((c) => ({
          ...rect(c),
          inside: pt(c.inside),
          exit: pt(c.exit),
          hiddenYaw: yaw(c.hiddenYaw),
        })),
      );
      world.furniture.push(...h.furniture.map((f) => rect(f)));
      world.lamps.push(...h.lamps.map((l) => ({ ...l, ...pt(l) })));
      for (const s of h.stairs ?? []) {
        world.stairs!.push({
          ...rect(s),
          ascend: mirrored ? flipAscend(s.ascend) : s.ascend,
        });
      }
      for (const c of h.cabinets ?? []) {
        world.cabinets!.push({ ...rect(c), face: mirrored ? flipFace(c.face) : c.face });
      }
      for (const s of h.hideSpots ?? []) {
        const spot: HideSpot = {
          ...s,
          ...pt(s),
          id: prefixed(id, s.id),
          closetId: s.closetId ? prefixed(id, s.closetId) : undefined,
          cabinetId: s.cabinetId ? prefixed(id, s.cabinetId) : undefined,
        };
        world.hideSpots!.push(spot);
      }
      for (const n of h.neighbors ?? []) {
        world.neighbors!.push({
          ...n,
          id: prefixed(id, n.id),
          spawn: n.spawn ? { ...n.spawn, ...pt(n.spawn), yaw: n.spawn.yaw !== undefined ? yaw(n.spawn.yaw) : undefined } : undefined,
          patrolWaypoints: n.patrolWaypoints.map((p) => pt(p)),
        });
      }
      for (const p of h.neighborPatrol ?? []) {
        (world.neighborPatrol ??= []).push({
          ...p,
          neighborId: prefixed(id, p.neighborId),
          waypoints: p.waypoints.map((w) => pt(w)),
        });
      }
      for (const item of (h.items ?? []).filter((i) => i.kind !== "key" || !(h.hideSpots ?? []).length)) {
        world.items!.push({
          ...item,
          ...pt(item),
          id: prefixed(id, item.id),
          unlocks: item.unlocks ? prefixed(id, item.unlocks) : undefined,
          label: h.address + " Key",
        });
      }
      for (const e of h.easterEggs ?? []) {
        world.easterEggs!.push({ ...e, ...pt(e), id: prefixed(id, e.id) });
      }
      for (const f of h.wallFrames ?? []) {
        world.wallFrames!.push({ ...f, ...pt(f), id: prefixed(id, f.id), rotY: mirrored ? Math.PI - f.rotY : f.rotY });
      }

      cursor += h.bounds.maxX - h.bounds.minX + GAP;
    }
  };

  placeRow(north, "north");
  placeRow(south, "south");

  const left = Math.min(...lots.map((l) => l.lot.minX));
  const right = Math.max(...lots.map((l) => l.lot.maxX));
  const backZ = Math.min(...lots.filter((l) => l.side === "north").map((l) => l.lot.minZ), -10);
  const southLots = lots.filter((l) => l.side === "south");
  const southBackZ = southLots.length ? Math.max(...southLots.map((l) => l.lot.maxZ)) : street.farSidewalkEndZ + 3;
  street.minX = left - MARGIN;
  street.maxX = right + MARGIN;
  world.street = street;

  const bMinZ = backZ - 3;
  const bMaxZ = southLots.length ? southBackZ + 3 : street.farSidewalkEndZ + 3;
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

  world.spawn = { x: street.minX + 3, z: (street.roadStartZ + street.roadEndZ) / 2, yaw: -Math.PI / 2 };
  return { world, lots, street };
}

/** Which lot (if any) the player is standing in. */
export function zoneAt(lots: Lot[], p: Vec2, _frontZ = 0): Lot | null {
  return (
    lots.find(
      (l) =>
        p.x >= l.lot.minX &&
        p.x <= l.lot.maxX &&
        (l.side === "south" ? p.z >= l.lot.minZ - 0.3 && p.z <= l.lot.maxZ + 3 : p.z <= l.lot.maxZ + 0.3 && p.z >= l.lot.minZ - 3),
    ) ?? null
  );
}

import { buildCollider, doorObb, overlapsAny } from "../collision";
import type { HouseConfig, Rect } from "./types";

function badRect(r: Rect): boolean {
  return !(r.minX < r.maxX && r.minZ < r.maxZ);
}

function inside(r: Rect, p: { x: number; z: number }): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
}

/** Returns a list of problems with a house file (empty = valid). */
export function validateHouse(h: HouseConfig): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const checkId = (kind: string, id: string) => {
    const key = kind + ":" + id;
    if (ids.has(key)) errors.push("duplicate " + kind + " id \"" + id + "\"");
    ids.add(key);
  };

  if (!h.id) errors.push("house has no id");
  if (h.rooms.length === 0) errors.push("house has no rooms");
  if (badRect(h.bounds)) errors.push("bounds is empty");

  for (const r of h.rooms) {
    checkId("room", r.id);
    if (badRect(r)) errors.push("room \"" + r.id + "\" is empty");
  }
  for (const w of h.walls) {
    checkId("wall", w.id);
    if (badRect(w)) errors.push("wall \"" + w.id + "\" is empty");
  }
  for (const f of h.furniture) {
    checkId("furniture", f.id);
    if (badRect(f)) errors.push("furniture \"" + f.id + "\" is empty");
  }
  const doorIds = new Set(h.doors.map((d) => d.id));
  for (const d of h.doors) {
    checkId("door", d.id);
    if (!(d.width > 0)) errors.push("door \"" + d.id + "\" has no width");
    if (d.swing !== 1 && d.swing !== -1) errors.push("door \"" + d.id + "\" swing must be 1 or -1");
    if (d.locked && !d.lockedPrompt) errors.push("locked door \"" + d.id + "\" needs a lockedPrompt");
  }
  for (const c of h.closets) {
    checkId("closet", c.id);
    if (badRect(c)) errors.push("closet \"" + c.id + "\" is empty");
    if (!inside(c, c.inside)) errors.push("closet \"" + c.id + "\" inside point is outside the closet");
  }

  const colliders = [buildCollider(h, 0), buildCollider(h, 1)];
  const closedDoors = [
    h.doors.filter((d) => (d.level ?? 0) === 0 && !d.startsOpen).map((d) => doorObb(d, 0)),
    h.doors.filter((d) => (d.level ?? 0) === 1 && !d.startsOpen).map((d) => doorObb(d, 0)),
  ];
  if (!inside(h.bounds, h.spawn)) errors.push("spawn is outside bounds");
  if (overlapsAny(h.spawn, colliders[0], closedDoors[0])) errors.push("spawn is inside a solid");
  for (const c of h.closets) {
    const lv = c.level ?? 0;
    if (overlapsAny(c.exit, colliders[lv], closedDoors[lv])) errors.push("closet \"" + c.id + "\" exit is blocked");
  }

  // Staircases: valid bounds, clear bottom entry on floor 0, clear top exit on floor 1.
  const floor1Rooms = h.rooms.filter((r) => (r.level ?? 0) === 1);
  for (const s of h.stairs ?? []) {
    checkId("stair", s.id);
    if (badRect(s)) {
      errors.push("stair \"" + s.id + "\" is empty");
      continue;
    }
    const cx = (s.minX + s.maxX) / 2;
    const cz = (s.minZ + s.maxZ) / 2;
    const bot =
      s.ascend === "+x"
        ? { x: s.minX - 0.5, z: cz }
        : s.ascend === "-x"
          ? { x: s.maxX + 0.5, z: cz }
          : s.ascend === "+z"
            ? { x: cx, z: s.minZ - 0.5 }
            : { x: cx, z: s.maxZ + 0.5 };
    const top =
      s.ascend === "+x"
        ? { x: s.maxX + 0.5, z: cz }
        : s.ascend === "-x"
          ? { x: s.minX - 0.5, z: cz }
          : s.ascend === "+z"
            ? { x: cx, z: s.maxZ + 0.5 }
            : { x: cx, z: s.minZ - 0.5 };
    if (overlapsAny(bot, colliders[0], closedDoors[0])) errors.push("stair \"" + s.id + "\" bottom entry is blocked");
    if (overlapsAny(top, colliders[1], closedDoors[1])) errors.push("stair \"" + s.id + "\" top exit is blocked");
    if (!floor1Rooms.some((r) => inside(r, top))) errors.push("stair \"" + s.id + "\" top exit is not inside a floor-1 room");
  }

  // Neighbor spawns and patrol waypoints must be inside bounds and not inside solids on their level.
  for (const n of h.neighbors ?? []) {
    if (n.patrolWaypoints.length === 0) errors.push("neighbor " + n.id + " has no waypoints");
    const lv = n.level ?? 0;
    const pts = [...n.patrolWaypoints, ...(n.spawn ? [n.spawn] : [])];
    pts.forEach((p, i) => {
      if (!inside(h.bounds, p)) errors.push("neighbor " + n.id + " point " + i + " is outside bounds");
      else if (colliders[lv].rects.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ))
        errors.push("neighbor " + n.id + " point " + i + " is inside a solid");
    });
  }
  for (const e of h.easterEggs ?? []) {
    checkId("easterEgg", e.id);
    if (!inside(h.bounds, e)) errors.push("easter egg " + e.id + " is outside bounds");
  }
  if (!h.difficulty) errors.push("house has no difficulty");

  for (const item of h.items ?? []) {
    checkId("item", item.id);
    if (item.unlocks && !doorIds.has(item.unlocks))
      errors.push("item \"" + item.id + "\" unlocks unknown door \"" + item.unlocks + "\"");
  }
  for (const p of h.neighborPatrol ?? []) {
    if (p.waypoints.length === 0) errors.push("patrol \"" + p.neighborId + "\" has no waypoints");
  }
  return errors;
}

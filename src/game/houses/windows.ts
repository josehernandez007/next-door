import { AXIS_DIR } from "../collision";
import type { FloorLevel, HouseConfig, WallSegment } from "./types";

/** A real see-through window opening cut into an exterior wall. */
export interface WindowOpening {
  wallId: string;
  houseId: string;
  level: FloorLevel;
  /** Center along the wall axis (x if alongX, z otherwise). */
  center: number;
  /** Width of the opening along the wall axis (m). */
  width: number;
  /** Sill height above this wall's floor level (m). */
  sillY: number;
  /** Top height above this wall's floor level (m). */
  topY: number;
  alongX: boolean;
  /** World-space center of the window. */
  x: number;
  z: number;
}

export const WINDOW_SILL_Y = 0.9;
export const WINDOW_TOP_Y = 2.15;
export const WINDOW_WIDTH = 1.5;

/**
 * Compute clean, see-through window cutouts for every exterior wall on both
 * floor 0 and floor 1, avoiding doorways, interior wall T-junctions, closets,
 * cabinets, and staircases.
 */
export function computeWallWindows(house: HouseConfig): WindowOpening[] {
  const openings: WindowOpening[] = [];
  const doorGaps = house.doors.map((d) => {
    const dir = AXIS_DIR[d.axis];
    return {
      x: d.hinge.x + (dir.x * d.width) / 2,
      z: d.hinge.z + (dir.z * d.width) / 2,
      level: d.level ?? 0,
    };
  });

  for (const w of house.walls) {
    if (w.kind !== "wall" || !/(^|:)ext2?-/.test(w.id)) continue;
    const level: FloorLevel = w.level ?? 0;
    const alongX = w.maxX - w.minX > w.maxZ - w.minZ;
    const start = alongX ? w.minX : w.minZ;
    const end = alongX ? w.maxX : w.maxZ;
    const len = end - start;
    if (len < 2.6) continue;

    const fixedCoord = alongX ? (w.minZ + w.maxZ) / 2 : (w.minX + w.maxX) / 2;
    const lot = house.lots?.find(
      (l) =>
        (alongX ? (start + end) / 2 : fixedCoord) >= l.lot.minX - 1 &&
        (alongX ? (start + end) / 2 : fixedCoord) <= l.lot.maxX + 1 &&
        (alongX ? fixedCoord : (start + end) / 2) >= l.lot.minZ - 1 &&
        (alongX ? fixedCoord : (start + end) / 2) <= l.lot.maxZ + 1,
    );
    const houseId = lot?.houseId ?? (w.id.includes(":") ? w.id.split(":")[0] : house.id);

    const n = Math.max(1, Math.floor(len / 4.4));
    const winW = Math.min(WINDOW_WIDTH, len - 0.9);
    const halfW = winW / 2;

    for (let i = 0; i < n; i++) {
      const center = start + ((i + 0.5) / n) * len;
      if (center - halfW < start + 0.35 || center + halfW > end - 0.35) continue;

      const x = alongX ? center : fixedCoord;
      const z = alongX ? fixedCoord : center;

      // Skip if too close to any door on the same floor.
      if (doorGaps.some((g) => g.level === level && Math.hypot(g.x - x, g.z - z) < 1.75)) continue;

      // Skip if an interior wall on the same floor T-junctions right into this window opening.
      const hitsIntWall = house.walls.some((ow) => {
        if (ow === w || ow.kind !== "wall" || (ow.level ?? 0) !== level) return false;
        if (/(^|:)ext2?-/.test(ow.id)) return false;
        const pad = 0.25;
        if (alongX) {
          return ow.minZ <= w.maxZ + pad && ow.maxZ >= w.minZ - pad && ow.minX <= center + halfW + 0.15 && ow.maxX >= center - halfW - 0.15;
        }
        return ow.minX <= w.maxX + pad && ow.maxX >= w.minX - pad && ow.minZ <= center + halfW + 0.15 && ow.maxZ >= center - halfW - 0.15;
      });
      if (hitsIntWall) continue;

      // Skip if a closet on the same floor sits flush against this window.
      const hitsCloset = house.closets.some((c) => {
        if ((c.level ?? 0) !== level) return false;
        const pad = 0.35;
        if (alongX) {
          return c.minZ <= w.maxZ + pad && c.maxZ >= w.minZ - pad && c.minX <= center + halfW && c.maxX >= center - halfW;
        }
        return c.minX <= w.maxX + pad && c.maxX >= w.minX - pad && c.minZ <= center + halfW && c.maxZ >= center - halfW;
      });
      if (hitsCloset) continue;

      openings.push({
        wallId: w.id,
        houseId,
        level,
        center,
        width: winW,
        sillY: WINDOW_SILL_Y,
        topY: WINDOW_TOP_Y,
        alongX,
        x,
        z,
      });
    }
  }
  return openings;
}

/** Group window openings by wallId, sorted along the wall axis. */
export function groupWindowsByWall(openings: WindowOpening[]): Map<string, WindowOpening[]> {
  const map = new Map<string, WindowOpening[]>();
  for (const o of openings) {
    let arr = map.get(o.wallId);
    if (!arr) {
      arr = [];
      map.set(o.wallId, arr);
    }
    arr.push(o);
  }
  for (const arr of map.values()) arr.sort((a, b) => a.center - b.center);
  return map;
}

export function isExteriorWall(w: WallSegment): boolean {
  return w.kind === "wall" && /(^|:)ext2?-/.test(w.id);
}

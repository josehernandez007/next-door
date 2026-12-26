import type { FloorLevel, Vec2 } from "../houses/types";

export type NeighborState = "patrol" | "chase" | "search" | "caught";

export interface NeighborConfig {
  id: string;
  name: string;
  /** Short personality tag (e.g. "grumpy", "sprinter", "watcher"). */
  personality?: string;
  /** Sweater / coat color. */
  outfitColor?: number;
  colors?: { sweater?: number; pants?: number; hat?: number };
  patrolSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  crouchVisionRange: number;
  /** Half-angle of his sight cone, in degrees. */
  visionHalfAngleDeg: number;
  searchDurationSec: number;
  catchRadius: number;
  /** Seconds he pauses to look around at each waypoint. Default 0.9. */
  waypointPauseSec?: number;
  spawn?: Vec2 & { yaw?: number };
  patrolWaypoints: Vec2[];
  /** Story level this neighbor patrols (default 0). */
  level?: FloorLevel;
}

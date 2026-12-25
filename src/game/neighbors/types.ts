import type { Vec2 } from "../houses/types";

/**
 * Neighbor data format (Split 2).
 *
 * A neighbor is a plain data object. To add a different neighbor personality
 * later (Split 4: fast patroller, sharp-eyed, sleepy, ...), copy
 * `house1Neighbor`, change the numbers, and put it in that house's
 * `neighbors` list.
 */
export interface NeighborConfig {
  id: string;
  name: string;
  /** Personality key, e.g. "watchful", "sprinter", "prowler". */
  personality?: string;
  /** Main outfit color (sweater/coat) so each neighbor looks distinct. */
  outfitColor?: number;
  /** Walking speed on patrol and while searching (m/s). */
  patrolSpeed: number;
  /** Running speed while chasing the player (m/s). */
  chaseSpeed: number;
  /** How far he can see a standing player (m). */
  visionRange: number;
  /** How far he can see a crouching player (m). */
  crouchVisionRange: number;
  /** Half-width of his view cone, in degrees (60 = 120° total). */
  visionHalfAngleDeg: number;
  /** How long he looks around at the last seen spot before giving up (s). */
  searchDurationSec: number;
  /** Distance at which he catches an unhidden player (m). */
  catchRadius: number;
  /** Patrol loop. He walks these points in order, then starts over. */
  patrolWaypoints: Vec2[];
  /** Where he starts. Defaults to the first patrol waypoint. */
  spawn?: Vec2 & { yaw?: number };
  /** Pause at each patrol waypoint (s). Default 0.8. */
  waypointPauseSec?: number;
  /** Sweater / pants colors for the 3D model (optional). */
  colors?: { sweater?: number; pants?: number; hat?: number };
}

export type NeighborState = "patrol" | "chase" | "search" | "caught";

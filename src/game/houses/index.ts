import { house1 } from "./house1";
import { house2 } from "./house2";
import { house3 } from "./house3";
import type { HouseConfig } from "./types";

/**
 * All houses in the game. To add House #4, create house4.ts and add it here.
 */
export const HOUSES: HouseConfig[] = [house1, house2, house3];

export function getHouse(id: string | null | undefined): HouseConfig {
  return HOUSES.find((x) => x.id === id) ?? HOUSES[0];
}

export type * from "./types";

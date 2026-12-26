import { house1 } from "./house1";
import { house2 } from "./house2";
import { house3 } from "./house3";
import { house4 } from "./house4";
import { house5 } from "./house5";
import { house6 } from "./house6";
import type { HouseConfig } from "./types";

/**
 * All houses in the game. Houses #1-#3 stand on the north side of Maple
 * Street; Houses #4-#6 (side: "south") stand across the street.
 */
export const HOUSES: HouseConfig[] = [house1, house2, house3, house4, house5, house6];

export function getHouse(id: string | null | undefined): HouseConfig {
  return HOUSES.find((x) => x.id === id) ?? HOUSES[0];
}

export type * from "./types";

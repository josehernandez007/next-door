import { house1 } from "./house1";
import type { HouseConfig } from "./types";

/** All houses in the game. Add new house files here. */
export const HOUSES: HouseConfig[] = [house1];

export function getHouse(id: string): HouseConfig {
  const h = HOUSES.find((x) => x.id === id);
  if (!h) throw new Error(`Unknown house: ${id}`);
  return h;
}

export type * from "./types";

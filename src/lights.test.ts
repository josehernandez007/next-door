import { describe, expect, it } from "vitest";
import { HOUSE_LIGHTS, HOUSE_WINDOWS, houseLampStates, isPorchLamp, windowLit } from "./scene";
import { HOUSES } from "./game/houses";
import { buildNeighborhood } from "./game/houses/neighborhood";

describe("house lights on and off", () => {
  it("gives all 6 houses a mix of lights on and off, including porch lights", () => {
    const world = buildNeighborhood(HOUSES).world;
    const states = houseLampStates(world);
    const ids = Object.keys(HOUSE_LIGHTS);
    expect(ids.length).toBe(6);
    let porchOn = 0;
    let porchOff = 0;
    for (const id of ids) {
      const p = HOUSE_LIGHTS[id];
      expect(p.some(Boolean), id + " has a light on").toBe(true);
      expect(p.some((v) => !v), id + " has a light off").toBe(true);
    }
    for (const l of world.lamps) {
      if (!isPorchLamp(l)) continue;
      if (states.get(l)) porchOn++;
      else porchOff++;
    }
    expect(porchOn).toBeGreaterThan(0);
    expect(porchOff).toBeGreaterThan(0);
    const all = [...states.values()];
    expect(all.some(Boolean)).toBe(true);
    expect(all.some((v) => !v)).toBe(true);
  });

  it("mixes lit and dark windows", () => {
    const vals = Object.keys(HOUSE_WINDOWS).flatMap((id, i) => HOUSE_WINDOWS[id].map((_, j) => windowLit(id, j + i * 0)));
    expect(vals.some(Boolean)).toBe(true);
    expect(vals.some((v) => !v)).toBe(true);
  });
});

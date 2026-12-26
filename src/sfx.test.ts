import { describe, expect, it } from "vitest";
import { ChaseAudio } from "./audio";

class P {
  value = 0;
  setValueAtTime(v: number) { this.value = v; return this; }
  linearRampToValueAtTime(v: number) { this.value = v; return this; }
  exponentialRampToValueAtTime(v: number) { this.value = v; return this; }
  cancelScheduledValues() { return this; }
}
class N {
  connect(n: unknown) { return n; }
  disconnect() {}
  start() {}
  stop() {}
}
class Ctx {
  currentTime = 0;
  state = "running";
  sampleRate = 22050;
  destination = new N();
  createGain() { return Object.assign(new N(), { gain: new P() }); }
  createOscillator() { return Object.assign(new N(), { type: "sine", frequency: new P(), detune: new P() }); }
  createBiquadFilter() { return Object.assign(new N(), { type: "lowpass", frequency: new P(), Q: new P() }); }
  createDynamicsCompressor() { return Object.assign(new N(), { threshold: new P(), ratio: new P() }); }
  createBufferSource() { return Object.assign(new N(), { buffer: null as unknown }); }
  createBuffer(_c: number, len: number, rate: number) { return { sampleRate: rate, getChannelData: () => new Float32Array(len) }; }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
}
const store = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("sound effects", () => {
  it("is a safe no-op without Web Audio", () => {
    const a = new ChaseAudio({ createContext: () => null, storage: store() });
    expect(() => {
      a.footstep();
      a.footstep(true);
      a.door(true);
      a.door(false);
      a.cabinet(true);
      a.cabinet(false);
      a.closetDoor();
      a.flashlightClick(true);
      a.keyPickup();
      a.eggPickup();
      a.unlockSound();
      a.gameOverSound();
    }).not.toThrow();
    expect(a.snapshot().sfx).toEqual({});
  });

  it("plays every effect when sound is on", () => {
    const a = new ChaseAudio({ createContext: () => new Ctx() as unknown as AudioContext, storage: store() });
    a.footstep();
    a.door(true);
    a.door(false);
    a.cabinet(true);
    a.cabinet(false);
    a.closetDoor();
    a.flashlightClick(false);
    a.keyPickup();
    a.eggPickup();
    a.unlockSound();
    const s = a.snapshot().sfx;
    for (const k of ["footstep", "door-open", "door-close", "cabinet-open", "cabinet-close", "closet", "flashlight", "key", "egg", "unlock"]) {
      expect(s[k], k).toBe(1);
    }
  });

  it("respects the Sound: Off toggle", () => {
    const a = new ChaseAudio({ createContext: () => new Ctx() as unknown as AudioContext, storage: store() });
    a.setMuted(true);
    a.footstep();
    a.door(true);
    a.cabinet(false);
    a.flashlightClick(true);
    a.keyPickup();
    a.eggPickup();
    a.unlockSound();
    expect(a.snapshot().sfx).toEqual({});
    a.setMuted(false);
    a.footstep();
    expect(a.snapshot().sfx.footstep).toBe(1);
  });
});

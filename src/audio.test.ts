import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BASE_BPM,
  ChaseAudio,
  MAX_BPM,
  SOUND_KEY,
  chaseIntensity,
  decideChaseMode,
  heartbeatBpm,
  loadMuted,
  type ChaseAudioInput,
} from "./audio";

// ---------- Minimal fake Web Audio ----------
class FakeParam {
  value = 0;
  events: string[] = [];
  setValueAtTime(v: number) {
    this.value = v;
    this.events.push("set");
    return this;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
    this.events.push("ramp");
    return this;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number) {
    this.value = v;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}
class FakeNode {
  connections: unknown[] = [];
  connect(n: unknown) {
    this.connections.push(n);
    return n;
  }
  disconnect() {}
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
}
class FakeOsc extends FakeNode {
  type = "sine";
  frequency = new FakeParam();
  detune = new FakeParam();
  started = false;
  stopped = false;
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}
class FakeFilter extends FakeNode {
  type = "lowpass";
  frequency = new FakeParam();
  Q = new FakeParam();
}
class FakeContext {
  currentTime = 0;
  state: "suspended" | "running" = "suspended";
  destination = new FakeNode();
  oscillators: FakeOsc[] = [];
  gains: FakeGain[] = [];
  resumes = 0;
  suspends = 0;
  createGain() {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    const o = new FakeOsc();
    this.oscillators.push(o);
    return o;
  }
  createBiquadFilter() {
    return new FakeFilter();
  }
  createDynamicsCompressor() {
    return Object.assign(new FakeNode(), { threshold: new FakeParam(), ratio: new FakeParam() });
  }
  createBufferSource() {
    return Object.assign(new FakeOsc(), { buffer: null as unknown });
  }
  createBuffer() {
    return {};
  }
  resume() {
    this.resumes++;
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.suspends++;
    this.state = "suspended";
    return Promise.resolve();
  }
}

function memoryStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    map: m,
  };
}

const frame = (states: string[], extra: Partial<ChaseAudioInput> = {}): ChaseAudioInput => ({
  neighborStates: states,
  closestChaseDistance: states.includes("chase") ? 8 : null,
  paused: false,
  caught: false,
  won: false,
  ...extra,
});

afterEach(() => {
  vi.useRealTimers();
});

describe("chase music logic", () => {
  it("maps distance to intensity and heartbeat tempo", () => {
    expect(chaseIntensity(null)).toBe(0);
    expect(chaseIntensity(30)).toBe(0);
    expect(chaseIntensity(1)).toBe(1);
    expect(chaseIntensity(9)).toBeGreaterThan(0.3);
    expect(chaseIntensity(9)).toBeLessThan(0.7);
    expect(heartbeatBpm(0)).toBe(BASE_BPM);
    expect(heartbeatBpm(1)).toBe(MAX_BPM);
    expect(BASE_BPM).toBeGreaterThanOrEqual(140);
    expect(MAX_BPM).toBeLessThanOrEqual(170);
  });

  it("decides the music mode from game state", () => {
    expect(decideChaseMode(frame(["patrol", "search"]), false)).toBe("idle");
    expect(decideChaseMode(frame(["patrol", "chase"]), false)).toBe("chase");
    expect(decideChaseMode(frame(["chase"]), true)).toBe("muted");
    expect(decideChaseMode(frame(["chase"], { paused: true }), false)).toBe("paused");
    expect(decideChaseMode(frame(["chase"], { hidden: true }), false)).toBe("paused");
    expect(decideChaseMode(frame(["chase"], { won: true }), false)).toBe("paused");
    expect(decideChaseMode(frame(["caught"], { caught: true }), false)).toBe("caught");
  });

  it("defaults sound to On and persists the toggle safely", () => {
    const s = memoryStorage();
    expect(loadMuted(s)).toBe(false);
    const a = new ChaseAudio({ createContext: () => null, storage: s });
    expect(a.isMuted()).toBe(false);
    expect(a.toggleMuted()).toBe(true);
    expect(s.map.get(SOUND_KEY)).toBe("off");
    const b = new ChaseAudio({ createContext: () => null, storage: s });
    expect(b.isMuted()).toBe(true);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const c = new ChaseAudio({ createContext: () => null, storage: broken });
    expect(c.isMuted()).toBe(false);
    expect(() => c.toggleMuted()).not.toThrow();
    expect(c.isMuted()).toBe(true);
  });

  it("is a safe no-op when AudioContext is unavailable", () => {
    const a = new ChaseAudio({ createContext: () => null, storage: memoryStorage() });
    expect(() => {
      a.installUnlock(null);
      a.unlock();
      a.update(frame(["patrol"]));
      a.update(frame(["chase"]));
      a.update(frame(["caught"], { caught: true }));
      a.setMuted(true);
    }).not.toThrow();
    const snap = a.snapshot();
    expect(snap.available).toBe(false);
    expect(snap.stings).toBe(1);
    expect(snap.caughtStings).toBe(1);
  });
});

describe("chase music with Web Audio", () => {
  function setup() {
    vi.useFakeTimers();
    const ctx = new FakeContext();
    const audio = new ChaseAudio({ createContext: () => ctx as unknown as AudioContext, storage: memoryStorage() });
    audio.unlock();
    return { ctx, audio };
  }

  it("unlocks the context on a user gesture", () => {
    const { ctx, audio } = setup();
    expect(ctx.resumes).toBe(1);
    expect(audio.snapshot().unlocked).toBe(true);
  });

  it("idle -> chase plays the scare sting and starts the loop", () => {
    const { ctx, audio } = setup();
    audio.update(frame(["patrol", "patrol"]));
    expect(audio.snapshot().looping).toBe(false);
    const before = ctx.oscillators.length;
    audio.update(frame(["chase", "patrol"]));
    const snap = audio.snapshot();
    expect(snap.mode).toBe("chase");
    expect(snap.looping).toBe(true);
    expect(snap.stings).toBe(1);
    // sting oscillators + heartbeat + strings were created
    expect(ctx.oscillators.length).toBeGreaterThan(before + 3);
    // still chasing: no extra sting
    audio.update(frame(["chase", "patrol"]));
    expect(audio.snapshot().stings).toBe(1);
    // second neighbor joins the chase: another sting
    audio.update(frame(["chase", "chase"]));
    expect(audio.snapshot().stings).toBe(2);
  });

  it("search -> chase also stings, and losing the player fades the loop out", () => {
    const { audio } = setup();
    audio.update(frame(["search"]));
    audio.update(frame(["chase"]));
    expect(audio.snapshot().stings).toBe(1);
    audio.update(frame(["search"]));
    expect(audio.snapshot().looping).toBe(false);
    expect(audio.snapshot().mode).toBe("idle");
    audio.update(frame(["patrol"]));
    expect(audio.snapshot().looping).toBe(false);
  });

  it("pause and mute silence the chase loop", () => {
    const { ctx, audio } = setup();
    audio.update(frame(["patrol"]));
    audio.update(frame(["chase"]));
    expect(audio.snapshot().looping).toBe(true);
    audio.update(frame(["chase"], { paused: true }));
    expect(audio.snapshot().looping).toBe(false);
    expect(audio.snapshot().mode).toBe("paused");
    vi.advanceTimersByTime(300);
    expect(ctx.state).toBe("suspended");
    // resume: loop comes back without re-stinging
    audio.update(frame(["chase"]));
    expect(audio.snapshot().looping).toBe(true);
    expect(audio.snapshot().stings).toBe(1);
    expect(ctx.state).toBe("running");
    audio.setMuted(true);
    audio.update(frame(["chase"]));
    expect(audio.snapshot().looping).toBe(false);
    expect(audio.snapshot().mode).toBe("muted");
    audio.setMuted(false);
    audio.update(frame(["chase"]));
    expect(audio.snapshot().looping).toBe(true);
  });

  it("caught plays the caught sting and stops the loop; restart goes idle", () => {
    const { audio } = setup();
    audio.update(frame(["patrol"]));
    audio.update(frame(["chase"]));
    audio.update(frame(["caught"], { caught: true }));
    let snap = audio.snapshot();
    expect(snap.mode).toBe("caught");
    expect(snap.looping).toBe(false);
    expect(snap.caughtStings).toBe(1);
    audio.update(frame(["caught"], { caught: true }));
    expect(audio.snapshot().caughtStings).toBe(1);
    audio.update(frame(["patrol"]));
    snap = audio.snapshot();
    expect(snap.mode).toBe("idle");
    expect(snap.looping).toBe(false);
  });

  it("heartbeat speeds up when the chaser is close", () => {
    const { audio } = setup();
    audio.update(frame(["patrol"]));
    audio.update(frame(["chase"], { closestChaseDistance: 15 }));
    const far = audio.snapshot().bpm;
    audio.update(frame(["chase"], { closestChaseDistance: 2.5 }));
    const near = audio.snapshot().bpm;
    expect(near).toBeGreaterThan(far);
    audio.update(frame(["search"]));
  });
});

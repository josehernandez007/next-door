/**
 * Procedural scary chase music (Web Audio API, no audio files).
 *
 * - Unlocks the AudioContext on the first user gesture (iOS Safari needs this).
 * - Plays a dissonant scare sting when any neighbor starts chasing.
 * - Loops a heartbeat + eerie dissonant "strings" while someone is chasing,
 *   speeding up and getting louder as the closest chaser gets nearer.
 * - Plays a low horror boom when the player is caught.
 * - Fades out smoothly when the chase ends, the game is paused, won, or muted.
 * - Safe no-op when Web Audio is unavailable (unit tests, old browsers).
 */

export type ChaseMode = "idle" | "chase" | "caught" | "paused" | "muted";

export interface ChaseAudioInput {
  /** Current state of every neighbor ("patrol" | "chase" | "search" | "caught"). */
  neighborStates: readonly string[];
  /** Distance (m) to the closest neighbor that is chasing, or null if none. */
  closestChaseDistance: number | null;
  /** True while the Pause menu is open or the game has not started. */
  paused: boolean;
  caught: boolean;
  won: boolean;
  /** True while the tab/app is in the background. */
  hidden?: boolean;
}

export interface ChaseAudioSnapshot {
  mode: ChaseMode;
  /** True while the chase loop scheduler is running. */
  looping: boolean;
  muted: boolean;
  unlocked: boolean;
  available: boolean;
  intensity: number;
  bpm: number;
  stings: number;
  caughtStings: number;
  contextState: string | null;
}

export const SOUND_KEY = "next-door-sound";
export const BASE_BPM = 144;
export const MAX_BPM = 168;
/** Distance (m) at which a chaser counts as "far" (intensity 0). */
export const FAR_DISTANCE = 16;
/** Distance (m) at which a chaser counts as "very close" (intensity 1). */
export const NEAR_DISTANCE = 2;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** 0 = far away, 1 = right behind you. */
export function chaseIntensity(distance: number | null): number {
  if (distance == null || !Number.isFinite(distance)) return 0;
  const t = (FAR_DISTANCE - distance) / (FAR_DISTANCE - NEAR_DISTANCE);
  return Math.max(0, Math.min(1, t));
}

export function heartbeatBpm(intensity: number): number {
  const i = Math.max(0, Math.min(1, intensity));
  return BASE_BPM + (MAX_BPM - BASE_BPM) * i;
}

/** Decide what the music should be doing for this frame. Pure, for tests. */
export function decideChaseMode(input: ChaseAudioInput, muted: boolean): ChaseMode {
  if (muted) return "muted";
  if (input.paused || input.hidden || input.won) return "paused";
  if (input.caught || input.neighborStates.includes("caught")) return "caught";
  if (input.neighborStates.includes("chase")) return "chase";
  return "idle";
}

function safeStorage(): StorageLike | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadMuted(storage: StorageLike | null = safeStorage()): boolean {
  try {
    return storage?.getItem(SOUND_KEY) === "off";
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean, storage: StorageLike | null = safeStorage()): void {
  try {
    storage?.setItem(SOUND_KEY, muted ? "off" : "on");
  } catch {
    /* storage unavailable: keep the setting for this session only */
  }
}

type Ctor = new () => AudioContext;

function defaultContextFactory(): AudioContext | null {
  try {
    const g = globalThis as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
    const C = g.AudioContext ?? g.webkitAudioContext;
    return C ? new C() : null;
  } catch {
    return null;
  }
}

// Eerie chase motif: pairs a half-step (minor second) apart, plus a tritone.
const MOTIF: [number, number][] = [
  [220.0, 233.08], // A3 + Bb3
  [207.65, 220.0], // G#3 + A3
  [233.08, 246.94], // Bb3 + B3
  [196.0, 277.18], // G3 + C#4 (tritone)
];

export class ChaseAudio {
  private ctx: AudioContext | null = null;
  private triedContext = false;
  private master: GainNode | null = null;
  private loopBus: GainNode | null = null;
  private stingBus: GainNode | null = null;
  private strings: { osc: OscillatorNode[]; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beatIndex = 0;
  private prevStates: string[] = [];
  private wasCaught = false;
  private mode: ChaseMode = "idle";
  private looping = false;
  private intensity = 0;
  private stings = 0;
  private caughtStings = 0;
  private unlocked = false;
  private muted: boolean;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  private unlockInstalled = false;
  private readonly factory: () => AudioContext | null;
  private readonly storage: StorageLike | null;

  constructor(options: { createContext?: () => AudioContext | null; storage?: StorageLike | null } = {}) {
    this.factory = options.createContext ?? defaultContextFactory;
    this.storage = options.storage === undefined ? safeStorage() : options.storage;
    this.muted = loadMuted(this.storage);
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    saveMuted(muted, this.storage);
    if (muted) this.stopLoop(0.08);
    this.applySuspend();
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Unlock/resume audio. Call from a user gesture handler. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.unlocked = true;
    if (ctx.state === "suspended" && !this.shouldSuspend()) {
      try {
        void ctx.resume()?.catch?.(() => undefined);
      } catch {
        /* ignore */
      }
    }
    // iOS: playing a tiny silent buffer inside the gesture fully unlocks output.
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
  }

  /** Install first-gesture unlock listeners (pointerdown, touchstart, click, keydown). */
  installUnlock(target: EventTarget | null = typeof window !== "undefined" ? window : null): void {
    if (!target || this.unlockInstalled) return;
    this.unlockInstalled = true;
    const handler = () => this.unlock();
    for (const ev of ["pointerdown", "touchstart", "touchend", "mousedown", "click", "keydown"]) {
      target.addEventListener(ev, handler, { capture: true, passive: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx || this.triedContext) return this.ctx;
    this.triedContext = true;
    const ctx = this.factory();
    if (!ctx) return null;
    this.ctx = ctx;
    try {
      const master = ctx.createGain();
      master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 6;
      master.connect(comp);
      comp.connect(ctx.destination);
      const loopBus = ctx.createGain();
      loopBus.gain.value = 0;
      loopBus.connect(master);
      const stingBus = ctx.createGain();
      stingBus.gain.value = 1;
      stingBus.connect(master);
      this.master = master;
      this.loopBus = loopBus;
      this.stingBus = stingBus;
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private shouldSuspend(): boolean {
    return this.mode === "paused" || this.mode === "muted";
  }

  private applySuspend(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.suspendTimer) {
      clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (this.shouldSuspend()) {
      // Let the short fade finish before suspending, to avoid clicks.
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null;
        if (this.shouldSuspend() && ctx.state === "running") {
          try {
            void ctx.suspend()?.catch?.(() => undefined);
          } catch {
            /* ignore */
          }
        }
      }, 250);
    } else if (this.unlocked && ctx.state === "suspended") {
      try {
        void ctx.resume()?.catch?.(() => undefined);
      } catch {
        /* ignore */
      }
    }
  }

  /** Call once per frame with the current game state. */
  update(input: ChaseAudioInput): void {
    const states = input.neighborStates;
    const next = decideChaseMode(input, this.muted);
    const prevMode = this.mode;
    this.mode = next;
    this.intensity = chaseIntensity(input.closestChaseDistance);

    // Scare sting: any neighbor that just entered "chase" from patrol/search.
    let spotted = false;
    states.forEach((s, i) => {
      const before = this.prevStates[i];
      if (s === "chase" && before !== "chase") spotted = true;
    });
    this.prevStates = [...states];

    const caughtNow = input.caught || states.includes("caught");
    const justCaught = caughtNow && !this.wasCaught;
    this.wasCaught = caughtNow;

    if (next === "chase") {
      if (spotted && prevMode !== "paused") this.playScareSting();
      if (!this.looping) this.startLoop();
    } else {
      if (this.looping) this.stopLoop(next === "caught" ? 0.25 : next === "idle" ? 0.9 : 0.12);
      if (justCaught && next === "caught") this.playCaughtSting();
    }
    if (next !== prevMode) this.applySuspend();
  }

  // ---------- Synthesis ----------

  private startLoop(): void {
    this.looping = true;
    const ctx = this.ensureContext();
    if (!ctx || !this.loopBus) return;
    this.startStrings(ctx);
    const now = ctx.currentTime;
    this.loopBus.gain.cancelScheduledValues(now);
    this.loopBus.gain.setValueAtTime(Math.max(0.0001, this.loopBus.gain.value), now);
    this.loopBus.gain.linearRampToValueAtTime(1, now + 0.35);
    this.nextBeat = now + 0.05;
    this.beatIndex = 0;
    if (this.timer == null) this.timer = setInterval(() => this.schedule(), 40);
    this.schedule();
  }

  private stopLoop(fadeSec: number): void {
    this.looping = false;
    if (this.timer != null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    if (!ctx || !this.loopBus) return;
    const now = ctx.currentTime;
    const g = this.loopBus.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + fadeSec);
    const strings = this.strings;
    if (strings) {
      this.strings = null;
      const end = now + fadeSec + 0.05;
      for (const o of strings.osc) {
        try {
          o.stop(end);
        } catch {
          /* already stopped */
        }
      }
    }
  }

  private startStrings(ctx: AudioContext): void {
    if (this.strings || !this.loopBus) return;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 4;
    const gain = ctx.createGain();
    gain.gain.value = 0.075;
    filter.connect(gain);
    gain.connect(this.loopBus);

    // Slow eerie vibrato.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.3;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 14; // cents
    lfo.connect(lfoDepth);

    // Filter sweep for a breathing, menacing feel.
    const sweep = ctx.createOscillator();
    sweep.frequency.value = 0.23;
    const sweepDepth = ctx.createGain();
    sweepDepth.gain.value = 450;
    sweep.connect(sweepDepth);
    sweepDepth.connect(filter.frequency);

    const osc: OscillatorNode[] = [];
    const freqs = [MOTIF[0][0], MOTIF[0][1], MOTIF[0][0] / 2];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? "triangle" : "sawtooth";
      o.frequency.value = f;
      o.detune.value = i === 1 ? 6 : 0;
      lfoDepth.connect(o.detune);
      o.connect(filter);
      o.start();
      osc.push(o);
    });
    lfo.start();
    sweep.start();
    osc.push(lfo, sweep);
    this.strings = { osc, filter, gain };
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.looping) return;
    const beat = 60 / heartbeatBpm(this.intensity);
    // If the context was suspended for a while, skip ahead instead of bursting.
    if (this.nextBeat < ctx.currentTime - 0.1) this.nextBeat = ctx.currentTime + 0.02;
    while (this.nextBeat < ctx.currentTime + 0.2) {
      this.heartbeat(this.nextBeat, beat);
      if (this.beatIndex % 4 === 0) this.motifStep(this.nextBeat, this.beatIndex / 4);
      this.nextBeat += beat;
      this.beatIndex++;
    }
  }

  /** Lub-dub heartbeat: two low thumps per beat. */
  private heartbeat(t: number, beat: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.loopBus) return;
    const loud = 0.55 + 0.35 * this.intensity;
    this.thump(t, 62, 0.16, loud, this.loopBus);
    this.thump(t + Math.min(0.17, beat * 0.38), 52, 0.14, loud * 0.7, this.loopBus);
  }

  private thump(t: number, freq: number, dur: number, vol: number, dest: AudioNode): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Move the dissonant strings to the next motif chord every 4 beats. */
  private motifStep(t: number, step: number): void {
    const s = this.strings;
    if (!s) return;
    const [a, b] = MOTIF[step % MOTIF.length];
    const set = (o: OscillatorNode, f: number) => {
      o.frequency.cancelScheduledValues(t);
      o.frequency.setTargetAtTime(f, t, 0.08);
    };
    set(s.osc[0], a);
    set(s.osc[1], b);
    set(s.osc[2], a / 2);
  }

  /** Sharp dissonant screech + low thump when a neighbor spots you. */
  private playScareSting(): void {
    this.stings++;
    const ctx = this.ensureContext();
    if (!ctx || !this.stingBus) return;
    const t = ctx.currentTime + 0.01;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2400, t);
    filter.frequency.exponentialRampToValueAtTime(700, t + 0.9);
    filter.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    filter.connect(g);
    g.connect(this.stingBus);
    // Minor second + tritone screech, sliding down.
    for (const [f, type] of [
      [880, "sawtooth"],
      [932.33, "sawtooth"],
      [1244.5, "square"],
    ] as [number, OscillatorType][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.9);
      o.connect(filter);
      o.start(t);
      o.stop(t + 1.05);
    }
    this.thump(t, 45, 0.5, 0.9, this.stingBus);
  }

  /** Dramatic low horror boom/chord when caught. */
  private playCaughtSting(): void {
    this.caughtStings++;
    const ctx = this.ensureContext();
    if (!ctx || !this.stingBus) return;
    const t = ctx.currentTime + 0.01;
    this.thump(t, 38, 1.4, 1.0, this.stingBus);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 2.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    filter.connect(g);
    g.connect(this.stingBus);
    // Diminished chord low in the register.
    for (const f of [73.42, 87.31, 103.83, 146.83]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      o.connect(filter);
      o.start(t);
      o.stop(t + 2.5);
    }
  }

  snapshot(): ChaseAudioSnapshot {
    return {
      mode: this.mode,
      looping: this.looping,
      muted: this.muted,
      unlocked: this.unlocked,
      available: this.ctx != null,
      intensity: this.intensity,
      bpm: heartbeatBpm(this.intensity),
      stings: this.stings,
      caughtStings: this.caughtStings,
      contextState: this.ctx?.state ?? null,
    };
  }
}

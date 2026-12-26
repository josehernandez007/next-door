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

export type SfxName =
  | "footstep"
  | "door-open"
  | "door-close"
  | "cabinet-open"
  | "cabinet-close"
  | "closet"
  | "flashlight"
  | "key"
  | "egg"
  | "unlock"
  | "life-lost"
  | "game-over"
  | "scare-shadow"
  | "scare-flicker"
  | "scare-slam"
  | "doll-blackout";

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
  /** How many of each sound effect were played (not counting muted/unavailable). */
  sfx: Record<string, number>;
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
  private sfxBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private sfxCounts: Record<string, number> = {};
  private stepSide = 0;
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
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 1;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;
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

  // ---------- Sound effects (procedural) ----------

  /** True if a sound effect may play right now. */
  private sfxReady(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return null;
    if (ctx.state === "suspended" && this.unlocked && !this.shouldSuspend()) {
      try {
        void ctx.resume()?.catch?.(() => undefined);
      } catch {
        /* ignore */
      }
    }
    return ctx;
  }

  private count(name: SfxName): void {
    this.sfxCounts[name] = (this.sfxCounts[name] ?? 0) + 1;
  }

  private noise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  /** Filtered noise burst (scuffs, clicks, latches). */
  private burst(t: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = "bandpass"): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxBus!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  /** Short tonal note (chimes, jingles, creaks). */
  private tone(
    t: number,
    freq: number,
    dur: number,
    vol: number,
    type: OscillatorType = "sine",
    endFreq?: number,
    dest?: AudioNode,
  ): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest ?? this.sfxBus!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Soft footstep thud. Crouching steps are quieter and duller. */
  footstep(crouching = false): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("footstep");
    const t = ctx.currentTime + 0.005;
    this.stepSide ^= 1;
    const v = crouching ? 0.1 : 0.26;
    const base = (crouching ? 70 : 92) * (this.stepSide ? 1.06 : 0.95);
    this.tone(t, base * 1.5, crouching ? 0.09 : 0.12, v, "sine", base * 0.6);
    this.burst(t, crouching ? 0.05 : 0.07, crouching ? 0.05 : 0.12, crouching ? 700 : 1100, 0.8, "lowpass");
  }

  /** Wooden door creak plus a latch click. */
  door(opening: boolean): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count(opening ? "door-open" : "door-close");
    const t = ctx.currentTime + 0.005;
    if (opening) {
      // Rising, slightly wobbly creak.
      this.tone(t, 180, 0.42, 0.07, "sawtooth", 330);
      this.tone(t + 0.05, 362, 0.36, 0.03, "square", 650);
      this.burst(t + 0.4, 0.05, 0.18, 2200, 2);
    } else {
      // Falling creak, then the door shuts with a thud and latch.
      this.tone(t, 320, 0.3, 0.06, "sawtooth", 190);
      this.tone(t + 0.3, 80, 0.16, 0.35, "sine", 45);
      this.burst(t + 0.3, 0.06, 0.25, 1600, 1.5);
    }
  }

  /** Closet door: a quicker wooden creak and click. */
  closetDoor(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("closet");
    const t = ctx.currentTime + 0.005;
    this.tone(t, 240, 0.25, 0.06, "sawtooth", 380);
    this.burst(t + 0.22, 0.04, 0.16, 2400, 2);
  }

  /** Shorter, hollow cabinet creak/click. */
  cabinet(opening: boolean): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count(opening ? "cabinet-open" : "cabinet-close");
    const t = ctx.currentTime + 0.005;
    if (opening) {
      this.tone(t, 420, 0.16, 0.06, "triangle", 560);
      this.burst(t + 0.02, 0.08, 0.12, 900, 3);
      this.burst(t + 0.15, 0.035, 0.16, 2800, 2);
    } else {
      this.tone(t, 520, 0.12, 0.05, "triangle", 400);
      this.tone(t + 0.12, 140, 0.1, 0.28, "sine", 80);
      this.burst(t + 0.12, 0.05, 0.22, 1300, 2);
    }
  }

  /** Crisp mechanical flashlight switch click (on and off). */
  flashlightClick(on: boolean): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("flashlight");
    const t = ctx.currentTime + 0.003;
    this.burst(t, 0.018, 0.45, on ? 4200 : 3600, 3, "highpass");
    this.burst(t + 0.035, 0.022, 0.3, on ? 3000 : 2600, 3, "highpass");
  }

  /** Metallic key jingle. */
  keyPickup(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("key");
    const t = ctx.currentTime + 0.005;
    const notes = [2637, 3136, 2794, 3520, 2960];
    notes.forEach((f, i) => {
      const tt = t + i * 0.055;
      this.tone(tt, f, 0.18, 0.09, "triangle");
      this.tone(tt, f * 1.51, 0.1, 0.03, "sine");
    });
    this.tone(t + 0.28, 1046.5, 0.5, 0.08, "sine");
    this.tone(t + 0.28, 1568, 0.5, 0.06, "sine");
  }

  /** Bright little chime for an Easter egg. */
  eggPickup(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("egg");
    const t = ctx.currentTime + 0.005;
    [783.99, 987.77, 1318.5, 1567.98].forEach((f, i) => {
      this.tone(t + i * 0.09, f, 0.45, 0.12, "sine");
      this.tone(t + i * 0.09, f * 2, 0.2, 0.03, "triangle");
    });
  }

  /** Lock turning, then the door opening: clacks + a satisfying chord. */
  unlockSound(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("unlock");
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.03, 0.35, 2500, 3);
    this.burst(t + 0.12, 0.03, 0.35, 2100, 3);
    this.tone(t + 0.12, 180, 0.08, 0.2, "square", 120);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(t + 0.26 + i * 0.07, f, 0.6, 0.1, "triangle"));
  }

  /** Low sting when a life is lost (caught, but lives remain). */
  lifeLost(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("life-lost");
    const t = ctx.currentTime + 0.005;
    this.tone(t, 160, 0.6, 0.22, "sawtooth", 70);
  }

  /** Heavy descending tone for Game Over. */
  gameOverSound(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("game-over");
    const t = ctx.currentTime + 0.005;
    this.tone(t, 220, 1.6, 0.2, "sawtooth", 55);
    this.tone(t, 233.08, 1.6, 0.14, "sawtooth", 58);
    this.tone(t + 0.1, 55, 1.5, 0.4, "sine", 30);
  }

  /** Shadow figure: a sharp breathy whisper plus a shrieking violin sting. */
  scareShadow(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("scare-shadow");
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.22, 0.16, 2600, 1.2, "bandpass");
    this.tone(t + 0.02, 1480, 0.42, 0.12, "sawtooth", 2350);
    this.tone(t + 0.02, 1568, 0.42, 0.08, "sawtooth", 2217);
    this.tone(t + 0.3, 90, 0.3, 0.18, "sine", 50);
  }

  /** Light flicker: an electrical buzz/crackle with a low creak. */
  scareFlicker(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("scare-flicker");
    const t = ctx.currentTime + 0.005;
    for (let i = 0; i < 5; i++) this.burst(t + i * 0.07, 0.035, 0.16, 1800 + i * 400, 4, "bandpass");
    this.tone(t, 120, 0.4, 0.08, "square", 110);
    this.tone(t + 0.15, 260, 0.3, 0.04, "sawtooth", 180);
  }

  /** Spooky slam / knock: hollow wooden knocks and a floorboard creak. */
  scareSlam(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("scare-slam");
    const t = ctx.currentTime + 0.005;
    for (const [dt, v] of [[0, 0.4], [0.22, 0.34], [0.4, 0.42]] as const) {
      this.tone(t + dt, 150, 0.12, v, "sine", 70);
      this.burst(t + dt, 0.04, 0.22, 900, 1.5, "lowpass");
    }
    this.tone(t + 0.55, 300, 0.5, 0.05, "sawtooth", 420);
  }

  /**
   * Haunted doll room: the ceiling light flickers with an electrical buzz and a
   * power-down click, then a soft, eerie music-box chime (detuned minor notes)
   * as the creepy doll is left in the dark.
   */
  dollBlackout(): void {
    const ctx = this.sfxReady();
    if (!ctx) return;
    this.count("doll-blackout");
    const t = ctx.currentTime + 0.005;
    // Flicker buzz while the light stutters.
    for (let i = 0; i < 4; i++) this.burst(t + i * 0.09, 0.04, 0.14, 1500 + i * 350, 5, "bandpass");
    this.tone(t, 120, 0.45, 0.06, "square", 60);
    // Power-down click as it snaps off.
    const off = t + 0.5;
    this.burst(off, 0.025, 0.5, 3200, 3, "highpass");
    this.tone(off, 140, 0.35, 0.3, "sine", 38);
    // Eerie music-box / haunted doll chime: slow descending minor phrase.
    const notes = [1318.51, 1244.51, 1046.5, 987.77, 830.61, 783.99];
    notes.forEach((f, i) => {
      const tt = off + 0.25 + i * 0.32;
      this.tone(tt, f, 0.9, 0.075, "sine");
      this.tone(tt, f * 2.01, 0.35, 0.025, "triangle");
      this.tone(tt, f * 1.006, 0.9, 0.03, "sine"); // slight detune for a haunted wobble
    });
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
      sfx: { ...this.sfxCounts },
    };
  }
}

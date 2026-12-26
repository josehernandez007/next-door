import * as THREE from "three";
import "./styles.css";
import { buildWorld } from "./scene";
import { HOUSES } from "./game/houses";
import { STREET_NAME, buildNeighborhood, zoneAt } from "./game/houses/neighborhood";
import { validateHouse } from "./game/houses/validate";
import { FLOOR_HEIGHT } from "./game/houses/types";
import { Game, START_LIVES, type SfxEvent } from "./game/player";
import { NeighborAI } from "./game/neighbors/neighborAi";
import { buildNeighbor } from "./game/neighbors/neighborMesh";
import { ChaseAudio } from "./audio";
import { JumpScareDirector, SHADOW_SECONDS, interiorRoomAt, type ScareKind } from "./game/jumpScares";
import { HauntedDollRoom, inHauntedRoom } from "./game/hauntedDoll";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const hud = document.getElementById("hud") as HTMLDivElement;

const params = new URLSearchParams(location.search);
const isTouch =
  params.get("touch") === "1" ||
  window.matchMedia("(pointer: coarse)").matches ||
  navigator.maxTouchPoints > 0;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouch ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 200);

// ---------- Player flashlight ----------
// One SpotLight with no shadow map (cheap on iPhone Safari), attached to the camera.
const flashlight = new THREE.SpotLight(0xffe4b8, 70, 24, 0.52, 0.55, 1.25);
flashlight.castShadow = false;
const flashTarget = new THREE.Object3D();
flashlight.position.set(0.18, -0.12, 0.1);
flashTarget.position.set(0, -0.05, -8);
camera.add(flashlight, flashTarget);
flashlight.target = flashTarget;
let flashlightOn = true;
if (params.get("flash") === "0") flashlightOn = false;
if (params.get("flash") === "1") flashlightOn = true;
flashlight.visible = flashlightOn;

// ---------- Saved progress (houses escaped, Easter eggs found) ----------
interface Progress {
  escaped: string[];
  eggs: string[];
  lastHouse?: string;
}
const SAVE_KEY = "next-door-progress";
function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      return { escaped: p.escaped ?? [], eggs: p.eggs ?? [], lastHouse: p.lastHouse };
    }
  } catch {
    /* storage unavailable: play without saving */
  }
  return { escaped: [], eggs: [] };
}
function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    /* ignore */
  }
}
const progress = loadProgress();

// One walkable street with every house on it.
const neighborhood = buildNeighborhood(HOUSES);
const house = neighborhood.world;
const lots = neighborhood.lots;
const problems = validateHouse(house);
if (problems.length) console.warn("House data problems:", problems);
const keyParam = params.get("key");
const spotParam = params.get("spot") ?? undefined;

// The house that hid the key on the previous run, so the next run picks a different one.
const LAST_KEY_HOUSE = "next-door-last-key-house";
let lastKeyHouseMemory: string | null = null;
function loadLastKeyHouse(): string | null {
  try {
    return localStorage.getItem(LAST_KEY_HOUSE) ?? lastKeyHouseMemory;
  } catch {
    return lastKeyHouseMemory;
  }
}
function saveLastKeyHouse(id: string | null) {
  lastKeyHouseMemory = id;
  try {
    if (id) localStorage.setItem(LAST_KEY_HOUSE, id);
  } catch {
    /* storage unavailable: the in-memory value still works until reload */
  }
}
const game = new Game(house, keyParam !== null ? Number(keyParam) : undefined, {
  lastKeyHouseId: loadLastKeyHouse(),
  spotKind: spotParam,
});
saveLastKeyHouse(game.keyHouseId);
for (const e of house.easterEggs ?? []) if (eggSaved(e.id)) game.eggsFound.add(e.id);
const world = buildWorld(house, game.doors, game.cabinets);
world.scene.add(camera);
world.setKey(game.runKey);
// Every neighbor in the house updates, animates, and chases on its own.
const neighbors = (house.neighbors ?? []).map((config) => {
  const ai = new NeighborAI(config, house, game.collider, game.doors);
  const view = buildNeighbor(config);
  world.scene.add(view.group);
  return { config, ai, view };
});

// ---------- Minor jump scares ----------
const scareDirector = new JumpScareDirector();
const shadowFigure = new THREE.Group();
{
  const dark = new THREE.MeshBasicMaterial({ color: 0x030305, transparent: true, opacity: 0.88 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.25, 0.28), dark);
  torso.position.y = 1.05;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.3), dark);
  head.position.y = 1.88;
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 7), dark);
  skirt.position.y = 0.35;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff });
  for (const x of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.02), eyeMat);
    eye.position.set(x, 1.92, -0.16);
    shadowFigure.add(eye);
  }
  shadowFigure.add(torso, head, skirt);
  shadowFigure.visible = false;
  world.scene.add(shadowFigure);
}
let shadowTimer = 0;
let flickerTimer = 0;
let slamTimer = 0;
let slamDoor: { pivot: THREE.Group; base: number } | null = null;
const scareLog: ScareKind[] = [];
const roomLights: THREE.PointLight[] = [];
world.scene.traverse((o) => {
  if ((o as THREE.PointLight).isPointLight) roomLights.push(o as THREE.PointLight);
});
const lightBase = new Map<THREE.PointLight, number>(roomLights.map((l) => [l, l.intensity]));

function placeShadow(roomId: string): void {
  const room = house.rooms.find((r) => r.id === roomId);
  if (!room) return;
  const y0 = game.elevation >= FLOOR_HEIGHT * 0.5 ? FLOOR_HEIGHT : 0;
  // Far end of the room, away from the player, clamped inside the room.
  const f = game.facing();
  let bx = game.pos.x + f.x * 5.5;
  let bz = game.pos.z + f.z * 5.5;
  bx = Math.max(room.minX + 0.6, Math.min(room.maxX - 0.6, bx));
  bz = Math.max(room.minZ + 0.6, Math.min(room.maxZ - 0.6, bz));
  if (Math.hypot(bx - game.pos.x, bz - game.pos.z) < 2.2) {
    // Room is small: use the farthest corner instead.
    let best = -1;
    for (const cx of [room.minX + 0.7, room.maxX - 0.7]) for (const cz of [room.minZ + 0.7, room.maxZ - 0.7]) {
      const d = Math.hypot(cx - game.pos.x, cz - game.pos.z);
      if (d > best) {
        best = d;
        bx = cx;
        bz = cz;
      }
    }
  }
  shadowFigure.position.set(bx, y0, bz);
  shadowFigure.rotation.y = Math.atan2(-(game.pos.x - bx), -(game.pos.z - bz));
  shadowFigure.visible = true;
  shadowTimer = SHADOW_SECONDS;
}

function triggerScare(kind: ScareKind, roomId: string): void {
  scareLog.push(kind);
  if (kind === "shadow") {
    placeShadow(roomId);
    chaseAudio.scareShadow();
  } else if (kind === "flicker") {
    flickerTimer = 0.7;
    chaseAudio.scareFlicker();
  } else {
    slamTimer = 0.6;
    // Rattle the nearest interior door on this floor.
    let best: { pivot: THREE.Group; d: number } | null = null;
    for (const v of world.doors) {
      if ((v.state.door.level ?? 0) !== game.floor) continue;
      const d = Math.hypot(v.state.door.hinge.x - game.pos.x, v.state.door.hinge.z - game.pos.z);
      if (d < 9 && (!best || d < best.d)) best = { pivot: v.pivot, d };
    }
    slamDoor = best ? { pivot: best.pivot, base: best.pivot.rotation.y } : null;
    chaseAudio.scareSlam();
  }
}

function updateScares(dt: number, time: number): void {
  const ev = scareDirector.update(dt, house, {
    pos: game.pos,
    level: game.floor,
    active: playing && !game.caught && !game.won && !document.hidden,
    hidden: !!game.hiddenIn,
  });
  if (ev) triggerScare(ev.kind, ev.roomId);
  if (shadowTimer > 0) {
    shadowTimer -= dt;
    if (shadowTimer <= 0) shadowFigure.visible = false;
  }
  if (flickerTimer > 0) {
    flickerTimer -= dt;
    const dip = flickerTimer > 0 && Math.sin(flickerTimer * 70) > -0.2 ? 0.12 : 1;
    for (const l of roomLights) {
      if (Math.hypot(l.position.x - game.pos.x, l.position.z - game.pos.z) < 16) l.intensity = (lightBase.get(l) ?? l.intensity) * dip;
    }
    if (flickerTimer <= 0) for (const l of roomLights) l.intensity = lightBase.get(l) ?? l.intensity;
    if (flashlightOn) flashlight.intensity = flickerTimer > 0 && dip < 1 ? 8 : 70;
  }
  if (slamTimer > 0) {
    slamTimer -= dt;
    if (slamDoor) slamDoor.pivot.rotation.y = slamDoor.base + (slamTimer > 0 ? Math.sin(slamTimer * 60) * 0.06 : 0);
  }
  void time;
}


// ---------- Haunted doll room (Master Bedroom, 9 Willow Bend) ----------
const dollRoom = new HauntedDollRoom();
const hauntedBase = world.hauntedLight ? world.hauntedLight.intensity : 0;
const hauntedFixtureMat = world.hauntedFixture ? (world.hauntedFixture.material as THREE.MeshStandardMaterial) : null;
const hauntedFixtureEmissive = hauntedFixtureMat ? hauntedFixtureMat.emissive.getHex() : 0;
const hauntedFixtureColor = hauntedFixtureMat ? hauntedFixtureMat.color.getHex() : 0;

function applyDollRoomLight(): void {
  const k = dollRoom.level();
  if (world.hauntedLight) world.hauntedLight.intensity = hauntedBase * k;
  if (hauntedFixtureMat) {
    if (k <= 0.15) {
      hauntedFixtureMat.emissive.setHex(0x000000);
      hauntedFixtureMat.emissiveIntensity = 0;
      hauntedFixtureMat.color.setHex(0x4a443c);
    } else {
      hauntedFixtureMat.emissive.setHex(hauntedFixtureEmissive);
      hauntedFixtureMat.emissiveIntensity = 0.9 * k;
      hauntedFixtureMat.color.setHex(hauntedFixtureColor);
    }
  }
}

function updateDollRoom(dt: number): void {
  const inside = inHauntedRoom(house, game.pos, game.floor);
  const ev = dollRoom.update(dt, inside, playing && !game.caught && !game.won);
  if (ev === "blackout") chaseAudio.dollBlackout();
  applyDollRoomLight();
}

let pitch = 0;
let bobPhase = 0;
let bobAmount = 0;
let playing = false;
const keys = new Set<string>();

function legacyEggId(id: string): string {
  return id.includes(":") ? id.split(":")[1] : id;
}
function eggSaved(id: string): boolean {
  return progress.eggs.includes(id) || progress.eggs.includes(legacyEggId(id));
}
function eggsFoundCount(): number {
  return (house.easterEggs ?? []).filter((e) => eggSaved(e.id) || game.eggsFound.has(e.id)).length;
}
function eggsLine(): string {
  return "Easter Eggs: " + eggsFoundCount() + "/" + (house.easterEggs?.length ?? 0);
}
function progressLine(): string {
  return "1 of " + lots.length + " houses hides the key · Search closets, under beds, and cabinets · Unlock a basement · " + eggsLine();
}

// ---------- HUD ----------
hud.innerHTML =
  '<div id="crosshair"></div>' +
  '<div id="prompt" hidden></div>' +
  '<div id="hidden-badge" hidden>HIDDEN</div>' +
  '<div id="status-pill" class="safe">SAFE</div>' +
  '<div id="progress-badge">🥚 0/3</div>' +
  '<div id="lives-badge" aria-label="3 lives"></div>' +
  '<button id="btn-flash" type="button" aria-label="Flashlight" aria-pressed="true">🔦</button>' +
  '<div id="key-badge" class="seeking">Find the Key</div>' +
  '<button id="btn-pause" type="button" aria-label="Pause">⏸</button>' +
  '<div id="toast" hidden></div>' +
  '<div id="vignette"></div>' +
  '<div id="caught" hidden><div class="card"><h1 id="caught-title">CAUGHT!</h1><p class="sub" id="caught-sub">The Neighbor got you.</p>' +
  '<div id="caught-hearts"></div><p id="caught-lives"></p>' +
  '<p id="caught-note">The Basement Key stays hidden in the same spot.</p>' +
  '<button id="try-again" type="button">Continue</button></div></div>' +
  '<div id="won" hidden><div class="card"><h1>YOU MADE IT!</h1><p class="sub" id="won-house"></p>' +
  '<p id="won-time"></p><p id="won-egg"></p>' +
  '<button id="play-again" type="button">Play Again</button>' +
  '</div></div>' +
  '<div id="slats" hidden></div>' +
  '<div id="title-tag">' + STREET_NAME + "</div>" +
  '<div id="stick" hidden><div id="knob"></div></div>' +
  '<div id="touch-buttons" hidden>' +
  '<button id="btn-crouch" type="button">Crouch</button>' +
  '<button id="btn-interact" type="button" hidden>Interact</button>' +
  "</div>" +
  '<div id="overlay"><div class="card wide">' +
  "<h1>NEXT DOOR</h1>" +
  '<p class="sub" id="overlay-sub"></p>' +
  '<p id="overlay-progress"></p>' +
  '<button id="restart" type="button" hidden>Restart</button>' +
  '<button id="sound-toggle" type="button" hidden>Sound: On</button>' +
  '<p id="overlay-eggs" hidden></p>' +
  '<p id="hint-desktop">Click to look around · <b>WASD</b> or arrow keys to walk · <b>C</b> or <b>Shift</b> to crouch · <b>E</b> or click to interact · <b>F</b> for flashlight · <b>Esc</b> or <b>P</b> to pause</p>' +
  '<p id="hint-touch">Left thumb to walk · drag on the right side to look · <b>Crouch</b>, <b>Interact</b>, and <b>🔦 Flashlight</b> buttons</p>' +
  '<button id="start" type="button">' + (isTouch ? "Tap to start" : "Click to start") + "</button>" +
  "</div></div>";

const overlay = document.getElementById("overlay")!;
const overlaySub = document.getElementById("overlay-sub")!;
const startBtn = document.getElementById("start") as HTMLButtonElement;
const promptEl = document.getElementById("prompt")!;
const hiddenBadge = document.getElementById("hidden-badge")!;
const slats = document.getElementById("slats")!;
const stick = document.getElementById("stick")!;
const knob = document.getElementById("knob")!;
const touchButtons = document.getElementById("touch-buttons")!;
const crouchBtn = document.getElementById("btn-crouch") as HTMLButtonElement;
const statusPill = document.getElementById("status-pill")!;
const vignette = document.getElementById("vignette")!;
const caughtEl = document.getElementById("caught")!;
const wonEl = document.getElementById("won")!;
const keyBadge = document.getElementById("key-badge")!;
const progressBadge = document.getElementById("progress-badge")!;
const titleTag = document.getElementById("title-tag")!;
const overlayProgress = document.getElementById("overlay-progress")!;
const overlayEggs = document.getElementById("overlay-eggs")!;
const restartBtn = document.getElementById("restart") as HTMLButtonElement;
const pauseBtn = document.getElementById("btn-pause") as HTMLButtonElement;
const soundBtn = document.getElementById("sound-toggle") as HTMLButtonElement;
const chaseAudio = new ChaseAudio();
chaseAudio.installUnlock();
function refreshSoundButton() {
  soundBtn.textContent = chaseAudio.isMuted() ? "Sound: Off" : "Sound: On";
  soundBtn.setAttribute("aria-pressed", chaseAudio.isMuted() ? "false" : "true");
}
refreshSoundButton();
let lastSoundToggle = 0;
function toggleSound() {
  const now = performance.now();
  if (now - lastSoundToggle < 350) return;
  lastSoundToggle = now;
  chaseAudio.toggleMuted();
  refreshSoundButton();
}
onTap(soundBtn, toggleSound);
let started = false;
const toastEl = document.getElementById("toast")!;
const tryAgainBtn = document.getElementById("try-again") as HTMLButtonElement;
const livesBadge = document.getElementById("lives-badge")!;
const flashBtn = document.getElementById("btn-flash") as HTMLButtonElement;
const caughtTitle = document.getElementById("caught-title")!;
const caughtSub = document.getElementById("caught-sub")!;
const caughtHearts = document.getElementById("caught-hearts")!;
const caughtLives = document.getElementById("caught-lives")!;
const caughtNote = document.getElementById("caught-note")!;
let gameOverShown = false;

function heartsHtml(lives: number): string {
  let out = "";
  for (let i = 0; i < START_LIVES; i++) out += '<span class="heart' + (i < lives ? "" : " lost") + '">♥</span>';
  return out;
}
let lastLivesHtml = "";
function refreshLives() {
  const h = heartsHtml(game.lives);
  if (h === lastLivesHtml) return;
  lastLivesHtml = h;
  livesBadge.innerHTML = h;
  livesBadge.setAttribute("aria-label", game.lives + (game.lives === 1 ? " life" : " lives"));
}
refreshLives();

function refreshFlashButton() {
  flashBtn.classList.toggle("off", !flashlightOn);
  flashBtn.setAttribute("aria-pressed", flashlightOn ? "true" : "false");
  flashBtn.setAttribute("aria-label", flashlightOn ? "Flashlight on" : "Flashlight off");
}
let ignorePointerUnlock = false;
function toggleFlashlight() {
  flashlightOn = !flashlightOn;
  flashlight.visible = flashlightOn;
  chaseAudio.flashlightClick(flashlightOn);
  refreshFlashButton();
}
refreshFlashButton();
flashBtn.addEventListener("pointerdown", () => {
  // Clicking the HUD drops pointer lock on desktop; don't treat that as a pause.
  if (!isTouch && document.pointerLockElement === canvas) ignorePointerUnlock = true;
});
onTapEarly(flashBtn, toggleFlashlight);
function onTapEarly(btn: HTMLElement, fn: () => void) {
  btn.addEventListener("click", fn);
  btn.addEventListener("touchend", (e) => {
    e.preventDefault();
    fn();
  });
}
const playAgainBtn = document.getElementById("play-again") as HTMLButtonElement;
let caughtShown = false;
let wonShown = false;
let toastTimer = 0;
let choosingHouse = false;

function setOverlayMode(paused: boolean) {
  overlaySub.textContent = paused ? "Paused · " + STREET_NAME : STREET_NAME;
  overlayProgress.textContent = paused
    ? (isTouch ? "Left thumb to walk · drag right to look · Crouch, Interact, and 🔦 Flashlight buttons" : "WASD to walk · mouse to look · C to crouch · E to interact · F flashlight · Esc or P to pause")
    : progressLine();
  overlayEggs.textContent = "🥚 " + eggsLine();
  overlayEggs.hidden = !paused;
  overlay.classList.toggle("paused", paused);
  restartBtn.hidden = !paused;
  soundBtn.hidden = !paused;
  startBtn.textContent = paused ? "Resume" : isTouch ? "Tap to start" : "Click to explore";
}

/** Brand new game: 3 lives, everything reset, and the key moves to a different house. */
function resetRun() {
  game.reset();
  dollRoom.reset();
  applyDollRoomLight();
  gameOverShown = false;
  caughtEl.classList.remove("gameover");
  refreshLives();
  saveLastKeyHouse(game.keyHouseId);
  world.setKey(game.runKey);
  for (const n of neighbors) n.ai.reset();
  caughtShown = false;
  wonShown = false;
  caughtEl.hidden = true;
  wonEl.hidden = true;
  pitch = 0;
}

function tryAgain() {
  if (!caughtShown && !wonShown) return;
  if (caughtShown && !gameOverShown) {
    // Continue after a catch: back to Maple Street, key stays in the same spot.
    continueRun();
    return;
  }
  resetRun();
  start();
}
function continueRun() {
  game.continueAfterCatch();
  world.setKey(game.runKey);
  for (const n of neighbors) n.ai.reset();
  caughtShown = false;
  caughtEl.hidden = true;
  pitch = 0;
  start();
}
function restartRun() {
  resetRun();
  start();
}
onTap(restartBtn, restartRun);
function onTap(btn: HTMLElement, fn: () => void) {
  btn.addEventListener("click", fn);
  btn.addEventListener("touchend", (e) => {
    e.preventDefault();
    fn();
  });
}
onTap(tryAgainBtn, tryAgain);
onTap(playAgainBtn, tryAgain);

const interactBtn = document.getElementById("btn-interact") as HTMLButtonElement;
hud.classList.toggle("touch", isTouch);

function pause() {
  if (caughtShown || wonShown || !playing) return;
  playing = false;
  pauseBtn.hidden = true;
  flashBtn.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock?.();
  keys.clear();
  choosingHouse = false;
  setOverlayMode(true);
  overlay.hidden = false;
  stick.hidden = true;
  touchButtons.hidden = true;
}

function start() {
  overlay.hidden = true;
  playing = true;
  started = true;
  pauseBtn.hidden = false;
  flashBtn.hidden = false;
  choosingHouse = false;
  touchButtons.hidden = !isTouch;
  if (!isTouch) canvas.requestPointerLock?.();
}

startBtn.addEventListener("click", start);
overlay.addEventListener("click", (e) => {
  if (isTouch && e.target === overlay && !started) start();
});
pauseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  pause();
});
pauseBtn.addEventListener("touchend", (e) => {
  e.preventDefault();
  e.stopPropagation();
  pause();
});
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement === canvas) {
    ignorePointerUnlock = false;
    return;
  }
  if (ignorePointerUnlock) {
    ignorePointerUnlock = false;
    if (playing) canvas.requestPointerLock?.();
    return;
  }
  if (!isTouch && document.pointerLockElement !== canvas && playing && !caughtShown && !wonShown) pause();
});

// ---------- Desktop input ----------
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (caughtShown || wonShown) {
    if (e.code === "Space" || e.code === "Enter" || e.code === "NumpadEnter") tryAgain();
    return;
  }
  if (!playing) return;
  if ((e.code === "KeyC" || e.code === "ShiftLeft" || e.code === "ShiftRight") && !game.hiddenIn) {
    game.toggleCrouch();
  }
  if (e.code === "KeyE") game.interact();
  if (e.code === "KeyF") toggleFlashlight();
  if (e.code === "KeyP" || (e.code === "Escape" && isTouch)) pause();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

document.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== canvas) return;
  yawBy(-e.movementX * 0.0022, -e.movementY * 0.0022);
});
canvas.addEventListener("mousedown", (e) => {
  if (playing && !isTouch && document.pointerLockElement === canvas && e.button === 0) game.interact();
});

function yawBy(dy: number, dp: number) {
  game.yaw += dy;
  pitch = Math.max(-1.35, Math.min(1.35, pitch + dp));
}

// ---------- Touch input ----------
const joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
const look = { id: -1, lx: 0, ly: 0 };
const STICK_R = 55;

canvas.addEventListener(
  "touchstart",
  (e) => {
    if (!playing) return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < window.innerWidth * 0.45 && joy.id === -1 && !game.hiddenIn) {
        joy.id = t.identifier;
        joy.ox = t.clientX;
        joy.oy = t.clientY;
        joy.x = 0;
        joy.y = 0;
        stick.hidden = false;
        stick.style.left = t.clientX + "px";
        stick.style.top = t.clientY + "px";
        knob.style.transform = "translate(-50%, -50%)";
      } else if (look.id === -1) {
        look.id = t.identifier;
        look.lx = t.clientX;
        look.ly = t.clientY;
      }
    }
    e.preventDefault();
  },
  { passive: false },
);

canvas.addEventListener(
  "touchmove",
  (e) => {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === joy.id) {
        let dx = t.clientX - joy.ox;
        let dy = t.clientY - joy.oy;
        const d = Math.hypot(dx, dy);
        if (d > STICK_R) {
          dx = (dx / d) * STICK_R;
          dy = (dy / d) * STICK_R;
        }
        joy.x = dx / STICK_R;
        joy.y = dy / STICK_R;
        knob.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
      } else if (t.identifier === look.id) {
        yawBy(-(t.clientX - look.lx) * 0.005, -(t.clientY - look.ly) * 0.005);
        look.lx = t.clientX;
        look.ly = t.clientY;
      }
    }
    e.preventDefault();
  },
  { passive: false },
);

const endTouch = (e: TouchEvent) => {
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier === joy.id) {
      joy.id = -1;
      joy.x = 0;
      joy.y = 0;
      stick.hidden = true;
    }
    if (t.identifier === look.id) look.id = -1;
  }
};
canvas.addEventListener("touchend", endTouch);
canvas.addEventListener("touchcancel", endTouch);

crouchBtn.addEventListener("click", () => {
  if (playing && !game.hiddenIn) game.toggleCrouch();
});
interactBtn.addEventListener("click", () => {
  if (playing) game.interact();
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function releasePointer() {
  keys.clear();
  joy.id = -1;
  stick.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock?.();
}

function showToast(text: string) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  toastTimer = 3.2;
}

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function showWin() {
  wonShown = true;
  playing = false;
  const keyLot = lots.find((l) => l.houseId === game.keyHouseId);
  document.getElementById("won-house")!.textContent = "The Basement Key was hidden in " + (keyLot?.address ?? "a house");
  document.getElementById("won-time")!.textContent = "Time: " + formatTime(game.elapsed);
  document.getElementById("won-egg")!.textContent = "🥚 Easter Eggs: " + eggsFoundCount() + "/" + (house.easterEggs?.length ?? 0);
  wonEl.hidden = false;
  pauseBtn.hidden = true;
  flashBtn.hidden = true;
  touchButtons.hidden = true;
  releasePointer();
}

pauseBtn.hidden = true;
flashBtn.hidden = true;

function updateChaseAudio(closestChase: number | null) {
  chaseAudio.update({
    neighborStates: neighbors.map((n) => n.ai.state),
    closestChaseDistance: closestChase,
    paused: !playing && !caughtShown && !wonShown,
    caught: game.caught || caughtShown,
    won: game.won || wonShown,
    hidden: document.hidden,
  });
}
// Background tabs stop animation frames, so silence the music right away.
document.addEventListener("visibilitychange", () => updateChaseAudio(null));

// ---------- Loop ----------
let stepDistance = 0.45;
function playSfx(e: SfxEvent) {
  if (e === "door-open") chaseAudio.door(true);
  else if (e === "door-close") chaseAudio.door(false);
  else if (e === "cabinet-open") chaseAudio.cabinet(true);
  else if (e === "cabinet-close") chaseAudio.cabinet(false);
  else if (e === "closet") chaseAudio.closetDoor();
  else if (e === "key") chaseAudio.keyPickup();
  else if (e === "egg") chaseAudio.eggPickup();
  else if (e === "unlock") chaseAudio.unlockSound();
}

let last = performance.now();
let lastPrompt = "";
let lastInteractVisible = false;
const hiddenProps = new Set<string>();

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  let mf = 0;
  let ms = 0;
  if (playing) {
    if (keys.has("KeyW") || keys.has("ArrowUp")) mf += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) mf -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) ms += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) ms -= 1;
    if (joy.id !== -1) {
      mf -= joy.y;
      ms += joy.x;
    }
  }
  if (playing && !game.caught && !game.won) {
    for (const n of neighbors) {
      n.ai.update(dt, { pos: game.pos, crouching: game.crouching, hidden: !!game.hiddenIn, level: game.floor });
    }
    if (neighbors.some((n) => n.ai.state === "caught")) {
      game.caught = true;
      caughtShown = true;
      const left = game.loseLife();
      refreshLives();
      caughtHearts.innerHTML = heartsHtml(left);
      if (left > 0) {
        gameOverShown = false;
        caughtEl.classList.remove("gameover");
        caughtTitle.textContent = "CAUGHT!";
        caughtSub.textContent = "The Neighbor got you.";
        caughtLives.textContent = left + (left === 1 ? " life left" : " lives left");
        caughtNote.hidden = false;
        tryAgainBtn.textContent = "Continue";
      } else {
        gameOverShown = true;
        caughtEl.classList.add("gameover");
        caughtTitle.textContent = "GAME OVER";
        caughtSub.textContent = "The neighbors caught you 3 times.";
        caughtLives.textContent = "No lives left";
        caughtNote.hidden = true;
        tryAgainBtn.textContent = "New Game";
        chaseAudio.gameOverSound();
      }
      caughtEl.hidden = false;
      pauseBtn.hidden = true;
      flashBtn.hidden = true;
      touchButtons.hidden = true;
      releasePointer();
    }
  }
  const before = { x: game.pos.x, z: game.pos.z };
  game.clockRunning = playing;
  game.update(dt, { forward: mf, strafe: ms });
  const moved = Math.hypot(game.pos.x - before.x, game.pos.z - before.z);
  const walking = moved > 0.0005;
  bobAmount += ((walking ? 1 : 0) - bobAmount) * Math.min(1, dt * 8);
  if (walking) bobPhase += dt * (game.crouching ? 6 : 9);

  // Footsteps: a soft thud every stride while walking, quieter/slower when crouching.
  if (walking && playing && !game.hiddenIn) {
    stepDistance += moved;
    const stride = game.crouching ? 0.95 : 0.78;
    if (stepDistance >= stride) {
      stepDistance = 0;
      chaseAudio.footstep(game.crouching);
    }
  } else if (!walking) {
    stepDistance = Math.max(stepDistance, 0.45);
  }
  // Interaction sounds queued by the game rules.
  while (game.sfx.length) playSfx(game.sfx.shift()!);

  if (game.lastEggFound) {
    const egg = game.lastEggFound;
    game.lastEggFound = null;
    if (!eggSaved(egg.id)) progress.eggs.push(egg.id);
    saveProgress();
    showToast("Easter Egg Found: " + egg.name + "!");
  }
  if (game.won && !wonShown && !caughtShown) showWin();

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.hidden = true;
  }

  const bob = Math.sin(bobPhase) * 0.035 * bobAmount;
  camera.position.set(game.pos.x, game.elevation + (params.get("eye") ? Number(params.get("eye")) : game.eyeHeight) + bob, game.pos.z);
  camera.rotation.set(0, 0, 0);
  camera.rotateY(game.yaw);
  camera.rotateX(pitch);

  // Prompts
  const target = playing ? game.findTarget() : null;
  const text = game.message ?? game.promptFor(target);
  const shown = text ? (isTouch || game.message ? text : text + "  [E]") : "";
  if (shown !== lastPrompt) {
    lastPrompt = shown;
    promptEl.hidden = !shown;
    promptEl.textContent = shown;
  }
  const canInteract = !!target;
  if (isTouch && canInteract !== lastInteractVisible) {
    lastInteractVisible = canInteract;
    interactBtn.hidden = !canInteract;
  }
  if (isTouch && target) {
    interactBtn.textContent =
      target.type === "closet" ? (target.action === "exit" ? "Leave" : "Hide") : target.type === "item" ? "Pick up" : target.type === "cabinet" ? (target.cabinet.target === 1 ? "Close" : "Open") : "Interact";
  }
  const hidden = !!game.hiddenIn;
  hiddenBadge.hidden = !hidden;
  slats.hidden = !hidden;
  crouchBtn.classList.toggle("on", game.crouching);
  crouchBtn.textContent = game.crouching ? "Stand" : "Crouch";
  const keyText = game.hasKey ? "🔑 Key Found!" : "Find the Key";
  if (keyBadge.textContent !== keyText) keyBadge.textContent = keyText;
  keyBadge.className = game.hasKey ? "found" : "seeking";
  const prog = "🥚 " + eggsFoundCount() + "/" + (house.easterEggs?.length ?? 0);
  if (progressBadge.textContent !== prog) progressBadge.textContent = prog;
  const zone = zoneAt(lots, game.pos)?.address ?? STREET_NAME;
  if (titleTag.textContent !== zone) titleTag.textContent = zone;

  // Neighbor status pill and chase vignette (worst state across all neighbors)
  if (neighbors.length) {
    const states = neighbors.map((n) => n.ai.state);
    let label = "SAFE";
    let cls = "safe";
    if (game.caught) {
      label = "CAUGHT";
      cls = "alert";
    } else if (game.won) {
      label = "ESCAPED";
    } else if (states.includes("chase")) {
      label = "CHASING!";
      cls = "alert";
    } else if (states.includes("search")) {
      label = game.hiddenIn ? "HIDDEN · HE'S LOOKING…" : "HE'S LOOKING…";
      cls = "warn";
    } else if (game.hiddenIn) {
      label = "HIDDEN · SAFE";
    }
    if (statusPill.textContent !== label) statusPill.textContent = label;
    statusPill.className = cls;
    vignette.classList.toggle("on", states.includes("chase") && !game.caught && !game.won);
  } else {
    statusPill.hidden = true;
  }
  for (const n of neighbors) n.view.update(n.ai, dt, now / 1000);

  // Scary chase music: sting when spotted, heartbeat + dissonant strings while chased.
  let closestChase: number | null = null;
  for (const n of neighbors) {
    if (n.ai.state !== "chase") continue;
    const d = Math.hypot(n.ai.pos.x - game.pos.x, n.ai.pos.z - game.pos.z);
    if (closestChase === null || d < closestChase) closestChase = d;
  }
  updateChaseAudio(closestChase);

  hiddenProps.clear();
  for (const id of game.inventory) hiddenProps.add(id);
  for (const item of house.items ?? []) if (item.kind === "key" && !game.activeItems.includes(item)) hiddenProps.add(item.id);
  if (game.runKey && (!game.keyVisible() || game.inventory.has(game.runKey.id))) hiddenProps.add(game.runKey.id);
  for (const id of game.eggsFound) hiddenProps.add(id);
  world.update(game.doors, now / 1000, hiddenProps, game.cabinets);
  updateScares(playing ? dt : 0, now / 1000);
  updateDollRoom(playing ? dt : 0);
  renderer.render(world.scene, camera);
}
setOverlayMode(false);
requestAnimationFrame(frame);

if (params.get("shot") === "1") {
  // Used by automated screenshots: skip the start screen.
  overlay.hidden = true;
  playing = true;
  started = true;
  pauseBtn.hidden = false;
  flashBtn.hidden = false;
  touchButtons.hidden = !isTouch;
}

if (params.get("pitch")) pitch = Number(params.get("pitch"));
if (params.get("crouch") === "1") {
  game.crouching = true;
  game.eyeHeight = 1.0;
}
if (params.get("eye")) game.eyeHeight = Number(params.get("eye"));
if (params.get("opencab") === "1") {
  for (const c of game.cabinets) {
    c.open = 1;
    c.target = 1;
  }
}
if (params.get("px") && params.get("pz")) {
  game.pos = { x: Number(params.get("px")), z: Number(params.get("pz")) };
  if (params.get("floor") === "1") game.elevation = FLOOR_HEIGHT;
  else if (params.get("py")) game.elevation = Number(params.get("py"));
  if (params.get("yaw")) game.yaw = Number(params.get("yaw"));
}

// Exposed for automated checks (read-only use).
(window as unknown as { __nd: unknown }).__nd = {
  getState: () => ({
    house: house.id,
    zone: titleTag.textContent,
    cleared: [...game.cleared],
    keyHouse: game.keyHouseId,
    keySpot: game.keySpot ? { id: game.keySpot.id, kind: game.keySpot.kind, x: game.keySpot.x, z: game.keySpot.z } : null,
    keyPos: game.runKey ? { x: game.runKey.x, z: game.runKey.z } : null,
    cabinets: game.cabinets.map((c) => ({ id: c.cabinet.id, open: c.open, target: c.target })),
    keys: [...game.inventory],
    x: game.pos.x,
    z: game.pos.z,
    elevation: game.elevation,
    floor: game.floor,
    yaw: game.yaw,
    playing,
    choosingHouse,
    crouching: game.crouching,
    eyeHeight: game.eyeHeight,
    hidden: game.hiddenIn?.id ?? null,
    caught: game.caught,
    lives: game.lives,
    gameOver: game.gameOver,
    flashlight: flashlightOn,
    scares: [...scareLog],
    dollRoom: {
      phase: dollRoom.phase,
      lightsOn: dollRoom.lightsOn,
      triggered: dollRoom.triggered,
      lightIntensity: world.hauntedLight ? world.hauntedLight.intensity : null,
      doll: world.doll ? { x: world.doll.position.x, z: world.doll.position.z, rotY: world.doll.rotation.y } : null,
    },
    shadowVisible: shadowFigure.visible,
    won: game.won,
    hasKey: game.hasKey,
    eggs: [...game.eggsFound],
    elapsed: game.elapsed,
    audio: chaseAudio.snapshot(),
    neighbors: neighbors.map((n) => ({ id: n.config.id, x: n.ai.pos.x, z: n.ai.pos.z, yaw: n.ai.yaw, state: n.ai.state, sees: n.ai.seesPlayer })),
    neighbor: neighbors[0]
      ? { x: neighbors[0].ai.pos.x, z: neighbors[0].ai.pos.z, yaw: neighbors[0].ai.yaw, state: neighbors[0].ai.state, sees: neighbors[0].ai.seesPlayer }
      : null,
    doors: game.doors.map((d) => ({ id: d.door.id, open: d.open, locked: d.door.locked })),
  }),
  interact: () => game.interact(),
  scare: (kind: ScareKind) => {
    const room = interiorRoomAt(house, game.pos, game.floor);
    triggerScare(kind, room?.id ?? house.rooms[0].id);
    if (kind === "shadow") shadowTimer = 60; // hold for screenshots
  },
};

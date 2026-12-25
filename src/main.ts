import * as THREE from "three";
import "./styles.css";
import { buildWorld } from "./scene";
import { HOUSES, getHouse } from "./game/houses";
import { validateHouse } from "./game/houses/validate";
import { Game } from "./game/player";
import { NeighborAI } from "./game/neighbors/neighborAi";
import { buildNeighbor } from "./game/neighbors/neighborMesh";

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

const house = getHouse(params.get("house") ?? progress.lastHouse);
const problems = validateHouse(house);
if (problems.length) console.warn("House data problems:", problems);
const game = new Game(house);
const world = buildWorld(house, game.doors);
// Every neighbor in the house updates, animates, and chases on its own.
const neighbors = (house.neighbors ?? []).map((config) => {
  const ai = new NeighborAI(config, house, game.collider, game.doors);
  const view = buildNeighbor(config);
  world.scene.add(view.group);
  return { config, ai, view };
});

let pitch = 0;
let bobPhase = 0;
let bobAmount = 0;
let playing = false;
const keys = new Set<string>();

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function pickerHtml(): string {
  const eggsTotal = HOUSES.reduce((n, h) => n + (h.easterEggs?.length ?? 0), 0);
  const eggsFound = HOUSES.reduce((n, h) => n + (h.easterEggs ?? []).filter((e) => progress.eggs.includes(e.id)).length, 0);
  const cards = HOUSES.map((h) => {
    const count = h.neighbors?.length ?? 0;
    const escaped = progress.escaped.includes(h.id);
    const egg = (h.easterEggs ?? []).some((e) => progress.eggs.includes(e.id));
    return (
      '<button type="button" class="house-card' + (h.id === house.id ? " selected" : "") + '" data-house="' + h.id + '">' +
      '<span class="hc-top"><span class="hc-name">' + esc(h.name) + '</span><span class="badge ' + h.difficulty.toLowerCase() + '">' + h.difficulty + "</span></span>" +
      '<span class="hc-addr">' + esc(h.address) + "</span>" +
      '<span class="hc-bottom"><span>👤 ' + count + (count === 1 ? " Neighbor" : " Neighbors") + "</span>" +
      '<span class="hc-marks">' + (escaped ? '<span class="escaped" title="Escaped">✓ Escaped</span>' : "") +
      '<span class="egg' + (egg ? " found" : "") + '" title="Easter egg">🥚</span></span></span>' +
      "</button>"
    );
  }).join("");
  return (
    '<div class="picker-head"><span>Choose a house</span><span class="egg-total">Easter Eggs: ' + eggsFound + "/" + eggsTotal + "</span></div>" +
    '<div id="house-picker">' + cards + "</div>"
  );
}

// ---------- HUD ----------
hud.innerHTML =
  '<div id="crosshair"></div>' +
  '<div id="prompt" hidden></div>' +
  '<div id="hidden-badge" hidden>HIDDEN</div>' +
  '<div id="status-pill" class="safe">SAFE</div>' +
  '<div id="key-badge" hidden>🔑 Key</div>' +
  '<div id="toast" hidden></div>' +
  '<div id="vignette"></div>' +
  '<div id="caught" hidden><div class="card"><h1>CAUGHT!</h1><p class="sub">The Neighbor got you.</p>' +
  '<button id="try-again" type="button">Try Again</button>' +
  '<button class="choose-house secondary" type="button">Choose House</button></div></div>' +
  '<div id="won" hidden><div class="card"><h1>YOU MADE IT!</h1><p class="sub" id="won-house"></p>' +
  '<p id="won-time"></p><p id="won-egg"></p>' +
  '<button id="play-again" type="button">Play Again</button>' +
  '<button class="choose-house secondary" type="button">Choose House</button></div></div>' +
  '<div id="slats" hidden></div>' +
  '<div id="title-tag">' + esc(house.address) + "</div>" +
  '<div id="stick" hidden><div id="knob"></div></div>' +
  '<div id="touch-buttons" hidden>' +
  '<button id="btn-crouch" type="button">Crouch</button>' +
  '<button id="btn-interact" type="button" hidden>Interact</button>' +
  "</div>" +
  '<div id="overlay"><div class="card wide">' +
  "<h1>NEXT DOOR</h1>" +
  '<p class="sub" id="overlay-sub"></p>' +
  pickerHtml() +
  '<p id="hint-desktop">Click to look around · <b>WASD</b> or arrow keys to walk · <b>C</b> or <b>Shift</b> to crouch · <b>E</b> or click to interact · <b>Esc</b> to pause</p>' +
  '<p id="hint-touch">Left thumb to walk · drag on the right side to look · <b>Crouch</b> and <b>Interact</b> buttons</p>' +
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
const toastEl = document.getElementById("toast")!;
const tryAgainBtn = document.getElementById("try-again") as HTMLButtonElement;
const playAgainBtn = document.getElementById("play-again") as HTMLButtonElement;
let caughtShown = false;
let wonShown = false;
let toastTimer = 0;
let choosingHouse = false;

function refreshPicker() {
  const old = overlay.querySelector(".picker-head")!;
  const oldCards = document.getElementById("house-picker")!;
  const tmp = document.createElement("div");
  tmp.innerHTML = pickerHtml();
  old.replaceWith(tmp.querySelector(".picker-head")!);
  oldCards.replaceWith(tmp.querySelector("#house-picker")!);
}

function setOverlayMode(paused: boolean) {
  overlaySub.textContent = paused
    ? "Paused · " + house.name + ", " + house.address
    : "Find the Basement Key and escape without getting caught";
  startBtn.textContent = paused ? "Resume" : isTouch ? "Tap to start" : "Click to start";
}

function goToHouse(id: string, autostart: boolean) {
  progress.lastHouse = id;
  saveProgress();
  const url = new URL(location.href);
  url.searchParams.set("house", id);
  if (autostart) url.searchParams.set("shot", "1");
  else url.searchParams.delete("shot");
  url.searchParams.delete("px");
  url.searchParams.delete("pz");
  url.searchParams.delete("yaw");
  location.href = url.toString();
}

overlay.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement).closest<HTMLElement>(".house-card");
  if (!card) return;
  const id = card.dataset.house!;
  if (id !== house.id) goToHouse(id, false);
});

function resetRun() {
  game.reset();
  for (const n of neighbors) n.ai.reset();
  caughtShown = false;
  wonShown = false;
  caughtEl.hidden = true;
  wonEl.hidden = true;
  pitch = 0;
}

function tryAgain() {
  if (!caughtShown && !wonShown) return;
  resetRun();
  start();
}
function onTap(btn: HTMLElement, fn: () => void) {
  btn.addEventListener("click", fn);
  btn.addEventListener("touchend", (e) => {
    e.preventDefault();
    fn();
  });
}
onTap(tryAgainBtn, tryAgain);
onTap(playAgainBtn, tryAgain);

function chooseHouse() {
  resetRun();
  choosingHouse = true;
  playing = false;
  keys.clear();
  refreshPicker();
  setOverlayMode(false);
  overlay.hidden = false;
  stick.hidden = true;
  touchButtons.hidden = true;
  if (document.pointerLockElement) document.exitPointerLock?.();
}
for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>(".choose-house"))) onTap(b, chooseHouse);

const interactBtn = document.getElementById("btn-interact") as HTMLButtonElement;
hud.classList.toggle("touch", isTouch);

function pause() {
  if (caughtShown || wonShown) return;
  playing = false;
  keys.clear();
  choosingHouse = false;
  refreshPicker();
  setOverlayMode(true);
  overlay.hidden = false;
  stick.hidden = true;
  touchButtons.hidden = true;
}

function start() {
  overlay.hidden = true;
  playing = true;
  choosingHouse = false;
  touchButtons.hidden = !isTouch;
  if (!isTouch) canvas.requestPointerLock?.();
}

startBtn.addEventListener("click", start);
overlay.addEventListener("click", (e) => {
  if (isTouch && e.target === overlay) start();
});
document.addEventListener("pointerlockchange", () => {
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
  if (e.code === "Escape" && isTouch) pause();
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
  if (!progress.escaped.includes(house.id)) progress.escaped.push(house.id);
  saveProgress();
  document.getElementById("won-house")!.textContent = house.name + " · " + house.address;
  document.getElementById("won-time")!.textContent = "Time: " + formatTime(game.elapsed);
  const egg = house.easterEggs?.[0];
  const found = !!egg && (game.eggsFound.has(egg.id) || progress.eggs.includes(egg.id));
  document.getElementById("won-egg")!.textContent = egg
    ? found
      ? "🥚 Easter egg found: " + egg.name
      : "🥚 Easter egg: not found yet"
    : "";
  wonEl.hidden = false;
  releasePointer();
}

// ---------- Loop ----------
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
      n.ai.update(dt, { pos: game.pos, crouching: game.crouching, hidden: !!game.hiddenIn });
    }
    if (neighbors.some((n) => n.ai.state === "caught")) {
      game.caught = true;
      caughtShown = true;
      caughtEl.hidden = false;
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

  if (game.lastEggFound) {
    const egg = game.lastEggFound;
    game.lastEggFound = null;
    if (!progress.eggs.includes(egg.id)) progress.eggs.push(egg.id);
    saveProgress();
    showToast("Easter Egg Found: " + egg.name + "!");
  }
  if (game.won && !wonShown && !caughtShown) showWin();

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.hidden = true;
  }

  const bob = Math.sin(bobPhase) * 0.035 * bobAmount;
  camera.position.set(game.pos.x, game.eyeHeight + bob, game.pos.z);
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
      target.type === "closet" ? (target.action === "exit" ? "Leave" : "Hide") : target.type === "item" ? "Pick up" : "Interact";
  }
  const hidden = !!game.hiddenIn;
  hiddenBadge.hidden = !hidden;
  slats.hidden = !hidden;
  crouchBtn.classList.toggle("on", game.crouching);
  crouchBtn.textContent = game.crouching ? "Stand" : "Crouch";
  keyBadge.hidden = !game.hasKey;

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

  hiddenProps.clear();
  for (const id of game.inventory) hiddenProps.add(id);
  for (const id of game.eggsFound) hiddenProps.add(id);
  world.update(game.doors, now / 1000, hiddenProps);
  renderer.render(world.scene, camera);
}
setOverlayMode(false);
requestAnimationFrame(frame);

if (params.get("shot") === "1") {
  // Used by automated screenshots: skip the start screen.
  overlay.hidden = true;
  playing = true;
  touchButtons.hidden = !isTouch;
}

if (params.get("px") && params.get("pz")) {
  game.pos = { x: Number(params.get("px")), z: Number(params.get("pz")) };
  if (params.get("yaw")) game.yaw = Number(params.get("yaw"));
}

// Exposed for automated checks (read-only use).
(window as unknown as { __nd: unknown }).__nd = {
  getState: () => ({
    house: house.id,
    x: game.pos.x,
    z: game.pos.z,
    yaw: game.yaw,
    playing,
    choosingHouse,
    crouching: game.crouching,
    eyeHeight: game.eyeHeight,
    hidden: game.hiddenIn?.id ?? null,
    caught: game.caught,
    won: game.won,
    hasKey: game.hasKey,
    eggs: [...game.eggsFound],
    elapsed: game.elapsed,
    neighbors: neighbors.map((n) => ({ id: n.config.id, x: n.ai.pos.x, z: n.ai.pos.z, yaw: n.ai.yaw, state: n.ai.state, sees: n.ai.seesPlayer })),
    neighbor: neighbors[0]
      ? { x: neighbors[0].ai.pos.x, z: neighbors[0].ai.pos.z, yaw: neighbors[0].ai.yaw, state: neighbors[0].ai.state, sees: neighbors[0].ai.seesPlayer }
      : null,
    doors: game.doors.map((d) => ({ id: d.door.id, open: d.open, locked: d.door.locked })),
  }),
  interact: () => game.interact(),
};

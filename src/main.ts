import * as THREE from "three";
import "./styles.css";
import { buildWorld } from "./scene";
import { getHouse } from "./game/houses";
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

const house = getHouse("house1");
const problems = validateHouse(house);
if (problems.length) console.warn("House data problems:", problems);
const game = new Game(house);
const world = buildWorld(house, game.doors);
const neighborConfig = house.neighbors?.[0];
const neighbor = neighborConfig ? new NeighborAI(neighborConfig, house, game.collider, game.doors) : null;
const neighborView = neighborConfig ? buildNeighbor(neighborConfig) : null;
if (neighborView) world.scene.add(neighborView.group);

let pitch = 0;
let bobPhase = 0;
let bobAmount = 0;
let playing = false;
const keys = new Set<string>();

// ---------- HUD ----------
hud.innerHTML =
  '<div id="crosshair"></div>' +
  '<div id="prompt" hidden></div>' +
  '<div id="hidden-badge" hidden>HIDDEN</div>' +
  '<div id="status-pill" class="safe">SAFE</div>' +
  '<div id="vignette"></div>' +
  '<div id="caught" hidden><div class="card"><h1>CAUGHT!</h1><p class="sub">The Neighbor got you.</p>' +
  '<button id="try-again" type="button">Try Again</button></div></div>' +
  '<div id="slats" hidden></div>' +
  '<div id="title-tag">' + house.address + "</div>" +
  '<div id="stick" hidden><div id="knob"></div></div>' +
  '<div id="touch-buttons" hidden>' +
  '<button id="btn-crouch" type="button">Crouch</button>' +
  '<button id="btn-interact" type="button" hidden>Interact</button>' +
  "</div>" +
  '<div id="overlay"><div class="card">' +
  "<h1>NEXT DOOR</h1>" +
  '<p class="sub">Split 2 · House #1, ' + house.address + "</p>" +
  '<p id="hint-desktop">Click to look around · <b>WASD</b> or arrow keys to walk · <b>C</b> or <b>Shift</b> to crouch · <b>E</b> or click to open doors and hide in closets · <b>Esc</b> to pause</p>' +
  '<p id="hint-touch">Left thumb to walk · drag on the right side to look · <b>Crouch</b> and <b>Interact</b> buttons</p>' +
  '<button id="start" type="button">' + (isTouch ? "Tap to start" : "Click to start") + "</button>" +
  "</div></div>";

const overlay = document.getElementById("overlay")!;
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
const tryAgainBtn = document.getElementById("try-again") as HTMLButtonElement;
let caughtShown = false;

function tryAgain() {
  if (!caughtShown) return;
  game.reset();
  neighbor?.reset();
  caughtShown = false;
  caughtEl.hidden = true;
  pitch = 0;
  start();
}
tryAgainBtn.addEventListener("click", tryAgain);
tryAgainBtn.addEventListener("touchend", (e) => {
  e.preventDefault();
  tryAgain();
});
const interactBtn = document.getElementById("btn-interact") as HTMLButtonElement;
hud.classList.toggle("touch", isTouch);

function pause() {
  playing = false;
  keys.clear();
  overlay.hidden = false;
  stick.hidden = true;
  touchButtons.hidden = true;
}

function start() {
  overlay.hidden = true;
  playing = true;
  touchButtons.hidden = !isTouch;
  if (!isTouch) canvas.requestPointerLock?.();
}

startBtn.addEventListener("click", start);
overlay.addEventListener("click", (e) => {
  if (isTouch && e.target === overlay) start();
});
document.addEventListener("pointerlockchange", () => {
  if (!isTouch && document.pointerLockElement !== canvas && playing && !caughtShown) pause();
});

// ---------- Desktop input ----------
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (caughtShown) {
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

// ---------- Loop ----------
let last = performance.now();
let lastPrompt = "";
let lastInteractVisible = false;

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
  if (playing && neighbor && !game.caught) {
    neighbor.update(dt, { pos: game.pos, crouching: game.crouching, hidden: !!game.hiddenIn });
    if (neighbor.state === "caught") {
      game.caught = true;
      caughtShown = true;
      caughtEl.hidden = false;
      keys.clear();
      joy.id = -1;
      stick.hidden = true;
      if (document.pointerLockElement) document.exitPointerLock?.();
    }
  }
  const before = { x: game.pos.x, z: game.pos.z };
  game.update(dt, { forward: mf, strafe: ms });
  const moved = Math.hypot(game.pos.x - before.x, game.pos.z - before.z);
  const walking = moved > 0.0005;
  bobAmount += ((walking ? 1 : 0) - bobAmount) * Math.min(1, dt * 8);
  if (walking) bobPhase += dt * (game.crouching ? 6 : 9);

  const bob = Math.sin(bobPhase) * 0.035 * bobAmount;
  camera.position.set(game.pos.x, game.eyeHeight + bob, game.pos.z);
  camera.rotation.set(0, 0, 0);
  camera.rotateY(game.yaw);
  camera.rotateX(pitch);

  // Prompts
  const target = playing ? game.findTarget() : null;
  const text = game.message ?? game.promptFor(target);
  const shown = text ? (isTouch || game.message ? text : text + (target?.type === "closet" && target.action === "exit" ? "  [E]" : "  [E]")) : "";
  if (shown !== lastPrompt) {
    lastPrompt = shown;
    promptEl.hidden = !shown;
    promptEl.textContent = shown;
  }
  const canInteract = !!target;
  if (isTouch && canInteract !== lastInteractVisible) {
    lastInteractVisible = canInteract;
    interactBtn.hidden = !canInteract;
    if (target) interactBtn.textContent = target.type === "closet" ? (target.action === "exit" ? "Leave" : "Hide") : "Interact";
  }
  const hidden = !!game.hiddenIn;
  hiddenBadge.hidden = !hidden;
  slats.hidden = !hidden;
  crouchBtn.classList.toggle("on", game.crouching);
  crouchBtn.textContent = game.crouching ? "Stand" : "Crouch";

  // Neighbor status pill and chase vignette
  if (neighbor) {
    let label = "SAFE";
    let cls = "safe";
    if (game.caught) {
      label = "CAUGHT";
      cls = "alert";
    } else if (neighbor.state === "chase") {
      label = "CHASING!";
      cls = "alert";
    } else if (neighbor.state === "search") {
      label = game.hiddenIn ? "HIDDEN · HE'S LOOKING…" : "HE'S LOOKING…";
      cls = "warn";
    } else if (game.hiddenIn) {
      label = "HIDDEN · SAFE";
    }
    if (statusPill.textContent !== label) statusPill.textContent = label;
    statusPill.className = cls;
    vignette.classList.toggle("on", neighbor.state === "chase" && !game.caught);
    neighborView?.update(neighbor, dt, now / 1000);
  } else {
    statusPill.hidden = true;
  }

  world.update(game.doors);
  renderer.render(world.scene, camera);
}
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
    x: game.pos.x,
    z: game.pos.z,
    yaw: game.yaw,
    playing,
    crouching: game.crouching,
    eyeHeight: game.eyeHeight,
    hidden: game.hiddenIn?.id ?? null,
    caught: game.caught,
    neighbor: neighbor
      ? { x: neighbor.pos.x, z: neighbor.pos.z, yaw: neighbor.yaw, state: neighbor.state, sees: neighbor.seesPlayer }
      : null,
    doors: game.doors.map((d) => ({ id: d.door.id, open: d.open })),
  }),
};

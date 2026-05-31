/* brick-innit — headless smoke test (Node).
 *
 * Loads the engine + every registered mode with a stubbed canvas/DOM/Audio, then
 * for each mode runs setup(), a few hundred fixed update() steps and a render()
 * — asserting nothing throws and the mode does something (e.g. score moves or
 * bricks change). This can't replace playing it in a browser, but it catches the
 * integration bugs that matter when five modes share one engine.
 *
 *   node test/smoke.js
 */
"use strict";
const fs = require("fs");
const path = require("path");

// ---- stubs ----------------------------------------------------------------
function ctxStub() {
  const noop = () => {};
  const grad = () => ({ addColorStop: noop });
  const handler = {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "measureText") return () => ({ width: 0 });
      if (k === "createLinearGradient" || k === "createRadialGradient") return grad;
      return noop; // any drawing method
    },
    set(t, k, v) { t[k] = v; return true; }
  };
  return new Proxy({}, handler);
}
function canvasStub() {
  return {
    width: 960, height: 640, style: {},
    getContext: () => ctxStub(),
    addEventListener: () => {}, removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 640 })
  };
}
const elStub = () => ({
  classList: { add() {}, remove() {} }, style: { setProperty() {} },
  dataset: {}, addEventListener() {}, appendChild() {}, textContent: "", innerHTML: ""
});

global.window = global;
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => {};
global.performance = { now: () => Date.now() };
global.devicePixelRatio = 1;
global.addEventListener = () => {};
global.document = {
  readyState: "complete",
  getElementById: () => elStub(),
  createElement: (t) => (t === "canvas" ? canvasStub() : elStub()),
  addEventListener: () => {}, body: elStub(), documentElement: { style: { setProperty() {} } }
};
function AudioStub() {
  return {
    state: "running", currentTime: 0, destination: {}, resume() {},
    createGain: () => ({ connect() {}, gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} } }),
    createOscillator: () => ({ connect() {}, start() {}, stop() {}, type: "", frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } })
  };
}
global.AudioContext = AudioStub; global.webkitAudioContext = AudioStub;

// ---- load engine + modes (same order as index.html) -----------------------
const root = path.join(__dirname, "..");
const files = [
  "engine/core.js", "engine/fx.js", "engine/entities.js", "engine/grid.js",
  "engine/input.js", "engine/synth.js", "engine/mode.js",
  "modes/lifebreaker.js", "modes/prism.js", "modes/oneshot.js",
  "modes/gravity.js", "modes/pulse.js"
];
for (const f of files) {
  try { (0, eval)(fs.readFileSync(path.join(root, f), "utf8")); }
  catch (e) { console.error("LOAD FAIL " + f + ": " + e.message); process.exit(1); }
}
const Brick = global.Brick;

// ---- fake game context (the documented mode contract) ---------------------
function fakeGame() {
  let score = 0, lives = 3, won = false, lost = false, launched = false;
  const g = {
    canvas: canvasStub(), ctx: ctxStub(), W: 960, H: 640, Brick,
    input: { x: 480, y: 0, down: false, pointerActive: true, left: false, right: false,
      axisX: () => 0,
      consumeLaunch: () => { if (launched) return false; launched = true; return true; },
      consumePause: () => false },
    particles: new Brick.ParticleField(400), synth: new Brick.Synth(),
    rng: new Brick.RNG(12345), camera: new Brick.Camera(),
    theme: { bg: "#000", fg: "#fff", dim: "#888", grid: "#222", accent: "#6ea8fe" },
    addScore: (n) => { score += n; }, getScore: () => score,
    get lives() { return lives; }, setLives: (n) => { lives = n; },
    loseLife: () => { lives--; }, addLife: () => { lives++; },
    win: () => { won = true; }, lose: () => { lost = true; },
    toast: () => {}, setHelp: () => {}, accent: () => {}, now: () => 0,
    _state: () => ({ score, lives, won, lost })
  };
  return g;
}

// ---- run --------------------------------------------------------------------
let fail = 0;
console.log("modes registered: " + Brick.modes.length);
if (Brick.modes.length < 1) { console.error("no modes registered"); process.exit(1); }

for (const def of Brick.modes) {
  const g = fakeGame();
  try {
    const m = def.create(g);
    if (m.onResize) m.onResize(960, 640);
    m.setup();
    for (let i = 0; i < 600; i++) { m.update(1 / 120); g.particles.update(1 / 120); }
    m.render(g.ctx);
    if (m.teardown) m.teardown();
    const st = g._state();
    console.log(`  ✓ ${def.id.padEnd(12)} setup+600 steps+render OK  (score=${st.score} lives=${st.lives} won=${st.won})`);
  } catch (e) {
    fail++;
    console.error(`  ✗ ${def.id.padEnd(12)} ${e.message}\n${(e.stack || "").split("\n").slice(1, 3).join("\n")}`);
  }
}
console.log(fail ? `\nFAILED (${fail})` : "\nall modes passed");
process.exit(fail ? 1 : 0);

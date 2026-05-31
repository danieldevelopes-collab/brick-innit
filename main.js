/* brick-innit — the shell.
 *
 * Boots the engine, builds the menu from the registered modes, runs the
 * fixed-timestep loop, draws the HUD/overlays, and hands each mode a single
 * `game` context object: the canvas, the shared services (input, particles,
 * synth, rng, camera, theme) and a small set of round services (score, lives,
 * win/lose, toast). The modes never touch the DOM.
 */
(function (B) {
  "use strict";
  var W = 960, H = 640, STEP = 1 / 120;

  var canvas, ctx, el = {};
  var input, particles, synth, rng, camera;
  var theme = {
    bg: "#0a0c12", panel: "#10141d", fg: "#e9eef7",
    dim: "#7c8aa3", grid: "#161c2b", accent: "#6ea8fe"
  };
  var mode = null, game = null;
  var state = "menu";                 // menu | playing | paused | win | lose
  var score = 0, lives = 3, best = {}, roundStart = 0;
  var toastMsg = null, toastUntil = 0;
  var acc = 0, last = 0, bgT = 0;

  function $(id) { return document.getElementById(id); }
  function show(e) { if (e) e.classList.remove("hidden"); }
  function hide(e) { if (e) e.classList.add("hidden"); }

  function boot() {
    canvas = $("stage");
    canvas.width = W; canvas.height = H;
    ctx = canvas.getContext("2d");
    el.menu = $("menu"); el.cards = $("cards"); el.game = $("game");
    el.score = $("score"); el.lives = $("lives");
    el.title = $("hudTitle"); el.help = $("help");
    el.overlay = $("overlay"); el.oTitle = $("oTitle"); el.oSub = $("oSub");

    input = new B.Input(canvas);
    particles = new B.ParticleField(800);
    synth = new B.Synth();
    rng = new B.RNG();
    camera = new B.Camera();
    game = buildContext();

    buildMenu();
    wireButtons();
    requestAnimationFrame(frame);
  }

  function buildContext() {
    return {
      canvas: canvas, ctx: ctx, W: W, H: H, Brick: B,
      input: input, particles: particles, synth: synth, rng: rng,
      camera: camera, theme: theme,
      addScore: function (n) { score += n; },
      getScore: function () { return score; },
      get lives() { return lives; },
      setLives: function (n) { lives = n; },
      loseLife: function () { lives--; if (lives <= 0) doLose("Out of balls"); },
      addLife: function () { lives++; },
      win: function (msg) { doWin(msg); },
      lose: function (msg) { doLose(msg); },
      toast: function (m, dur) { toastMsg = m; toastUntil = now() + (dur || 1500); },
      setHelp: function (t) { if (el.help) el.help.textContent = t; },
      accent: function (c) {
        theme.accent = c;
        document.documentElement.style.setProperty("--accent", c);
      },
      now: function () { return (now() - roundStart) / 1000; }
    };
  }

  function buildMenu() {
    el.cards.innerHTML = "";
    B.modes.forEach(function (m, i) {
      var card = document.createElement("button");
      card.className = "card";
      card.style.setProperty("--accent", m.accent);
      card.style.animationDelay = (i * 60) + "ms";
      card.innerHTML =
        '<span class="card-rule">' + esc(m.rule) + '</span>' +
        '<h3>' + esc(m.title) + '</h3>' +
        '<p>' + esc(m.tagline) + '</p>' +
        '<span class="card-go">Play &rsaquo;</span>';
      card.addEventListener("click", function () { synth.resume(); startMode(m.id); });
      el.cards.appendChild(card);
    });
  }

  function wireButtons() {
    $("toMenu").addEventListener("click", toMenu);
    $("pauseBtn").addEventListener("click", togglePause);
    $("retry").addEventListener("click", function () {
      if (mode) { var id = mode._id; startMode(id); }
    });
    $("oMenu").addEventListener("click", toMenu);
  }

  function startMode(id) {
    var def = B.getMode(id); if (!def) return;
    score = 0; lives = 3;
    game.accent(def.accent);
    mode = def.create(game); mode._id = id; mode._def = def;
    el.title.textContent = def.title;
    el.help.textContent = def.help || "";
    if (mode.onResize) mode.onResize(W, H);
    particles.clear();
    if (mode.setup) mode.setup();
    roundStart = now(); acc = 0; toastMsg = null;
    state = "playing";
    hide(el.menu); show(el.game); hide(el.overlay);
    updateHud();
  }

  function toMenu() {
    if (mode && mode.teardown) mode.teardown();
    mode = null; state = "menu";
    show(el.menu); hide(el.game); hide(el.overlay);
  }

  function togglePause() {
    if (state === "playing") { state = "paused"; $("pauseBtn").textContent = "Resume"; }
    else if (state === "paused") { state = "playing"; $("pauseBtn").textContent = "Pause"; last = 0; }
  }

  function doWin(msg) {
    if (state !== "playing") return;
    state = "win"; synth.win();
    best[mode._id] = Math.max(best[mode._id] || 0, score);
    el.oTitle.textContent = "Cleared";
    el.oSub.textContent = (msg || "You broke the unbreakable.") + "  ·  Score " + score;
    el.overlay.dataset.kind = "win"; show(el.overlay);
  }
  function doLose(msg) {
    if (state !== "playing") return;
    state = "lose"; synth.lose();
    el.oTitle.textContent = "Game Over";
    el.oSub.textContent = (msg || "") + "  ·  Score " + score;
    el.overlay.dataset.kind = "lose"; show(el.overlay);
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = Math.min((ts - last) / 1000, 1 / 20); last = ts;
    if (input.consumePause() && (state === "playing" || state === "paused")) togglePause();

    if (state === "playing" && mode) {
      acc += dt;
      var guard = 0;
      while (acc >= STEP && guard++ < 600) { mode.update(STEP); particles.update(STEP); acc -= STEP; }
      camera.update(dt);
    }
    bgT += dt;
    render(dt);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    if (mode && state !== "menu") {
      camera.begin(ctx);
      if (mode.render) mode.render(ctx);
      particles.render(ctx);
      camera.end(ctx, W, H);
      if (state === "paused") {
        dim(); B.glowText(ctx, "Paused", W / 2, H / 2, theme.fg, 40);
      }
      if (toastMsg && now() < toastUntil) {
        B.glowText(ctx, toastMsg, W / 2, H * 0.26, theme.accent, 26);
      }
    }
    updateHud();
  }

  function drawBackground() {
    ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, W, H);
    // subtle moving grid
    ctx.save();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
    var s = 32, off = (bgT * 8) % s;
    ctx.beginPath();
    for (var x = -off; x <= W; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var y = -off; y <= H; y += s) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    // vignette
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.8);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function dim() { ctx.save(); ctx.fillStyle = "rgba(6,8,12,0.6)"; ctx.fillRect(0, 0, W, H); ctx.restore(); }

  function updateHud() {
    if (el.score) el.score.textContent = score;
    if (el.lives) el.lives.textContent = "●".repeat(Math.max(0, lives));
  }

  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.Brick || (window.Brick = {}));

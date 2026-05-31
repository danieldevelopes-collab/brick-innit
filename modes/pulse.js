/* brick-innit — PULSE
 *
 * The rule it breaks: "timing doesn't matter."
 *
 * Here a steady 108-BPM beat runs the whole round, and the armoured wall only
 * yields ON THE BEAT. Strike a brick within a tight on-beat window and it
 * shatters, ringing out the next note of an ascending pentatonic scale — so
 * clearing the board literally composes a rising melody, and a clean run keeps
 * a combo climbing. Hit between beats and the brick just clinks and survives;
 * your combo collapses. A pulsing ring shows exactly when to swing, the paddle
 * swells and a soft vignette breathes on every beat, and a quiet metronome
 * keeps you honest. Better timing = bigger combo + richer music.
 *
 * Built from shared engine parts: BrickGrid (the armour), Ball, Paddle,
 * collide, ParticleField, Synth (note/blip), Camera.
 */
(function (B) {
  "use strict";

  var ACCENT = "#ff5d8f";
  var BPM = 108;
  var PERIOD = 60 / BPM;               // seconds per beat (~0.556s)
  var WINDOW = 0.10;                   // on-beat tolerance, seconds
  var BALL_SPEED = 360;

  // C major pentatonic (C D E G A) walked upward across octaves — the melody
  // the player composes as the board clears.
  var PENTA = [0, 2, 4, 7, 9];
  var BASE_MIDI = 48;                  // C3
  function scaleNote(step) {
    var oct = Math.floor(step / PENTA.length);
    return BASE_MIDI + oct * 12 + PENTA[step % PENTA.length];
  }

  // Note colours cycled across the wall so each row reads as a different pitch.
  var ROW_COLORS = ["#ff5d8f", "#ff8a5d", "#ffd45d", "#5dffa6", "#5dc9ff", "#9b8cff"];

  function Pulse(game) {
    this.game = game;
    this.grid = null; this.ball = null; this.paddle = null;
    this.launched = false; this.started = false;
    this.t = 0;                        // local clock (fallback if now() is flat)
    this.beatIndex = -1;               // last whole beat seen (for metronome edge)
    this.beatPop = 0;                  // 0..1 flash that decays after each beat
    this.combo = 0; this.bestCombo = 0;
    this.step = 0;                     // position in the ascending scale
    this.basePaddleW = 124;
    this.lastClink = 0;
  }

  // Beat phase 0..1 (0 = on the beat). Uses round time when it advances.
  Pulse.prototype.clock = function () {
    var n = this.game.now ? this.game.now() : 0;
    return (n > 0 ? n : this.t);
  };
  Pulse.prototype.phase = function () {
    var p = (this.clock() % PERIOD) / PERIOD;
    return p < 0 ? p + 1 : p;
  };
  // Signed seconds to the nearest beat (negative = beat just passed).
  Pulse.prototype.toBeat = function () {
    var off = (this.clock() % PERIOD);
    if (off < 0) off += PERIOD;
    return off <= PERIOD / 2 ? -off : PERIOD - off;   // ~ -PERIOD/2 .. +PERIOD/2
  };
  Pulse.prototype.onBeat = function () { return Math.abs(this.toBeat()) <= WINDOW; };

  Pulse.prototype.setup = function () {
    var g = this.game;
    var cols = 13, gap = 4;
    var fieldW = Math.floor(g.W * 0.84);
    var cellW = Math.floor((fieldW - (cols - 1) * gap) / cols);
    var totalW = cols * cellW + (cols - 1) * gap;
    var rows = 6, cellH = 24;
    this.grid = new B.BrickGrid({
      cols: cols, rows: rows, x: Math.round((g.W - totalW) / 2),
      y: 96, cellW: cellW, cellH: cellH, gap: gap
    });
    for (var r = 0; r < rows; r++)
      for (var c = 0; c < cols; c++)
        this.grid.set(c, r, { color: ROW_COLORS[r % ROW_COLORS.length], flash: 0 });

    this.paddle = new B.Paddle(g.W / 2, g.H - 34, this.basePaddleW, 14);
    this.paddle.color = ACCENT;
    this.ball = new B.Ball(g.W / 2, this.paddle.y - 20, 8);
    this.ball.color = "#ffffff";

    this.launched = false; this.started = false;
    this.t = 0; this.beatIndex = -1; this.beatPop = 0;
    this.combo = 0; this.bestCombo = 0; this.step = 0; this.lastClink = 0;

    g.accent(ACCENT);
    g.setHelp("Move: mouse / ←→ · Launch: click / Space · break bricks ON the beat — watch the pulse");
  };

  // Fire the metronome tick + visual pop exactly once per beat boundary.
  Pulse.prototype.tickBeat = function () {
    var idx = Math.floor(this.clock() / PERIOD);
    if (idx === this.beatIndex) return;
    var first = this.beatIndex < 0;
    this.beatIndex = idx;
    this.beatPop = 1;
    if (!first) this.game.synth.blip(1320, 0.03);     // quiet metronome
  };

  Pulse.prototype.update = function (dt) {
    var g = this.game;
    this.t += dt;
    this.beatPop = Math.max(0, this.beatPop - dt * 3.2);
    var grid = this.grid;
    for (var r = 0; r < grid.rows; r++)
      for (var c = 0; c < grid.cols; c++) {
        var cell = grid.get(c, r);
        if (cell && cell.flash > 0) cell.flash = Math.max(0, cell.flash - dt * 4);
      }

    this.tickBeat();

    // paddle
    var px = g.input.pointerActive ? g.input.x : null;
    if (g.input.axisX()) px = this.paddle.x + g.input.axisX() * 640 * dt;
    this.paddle.follow(px, dt, null);
    this.paddle.clampTo(0, g.W);

    // ball sits on paddle until launched
    if (!this.launched) {
      this.ball.x = this.paddle.x; this.ball.y = this.paddle.y - this.ball.r - 2;
      if (g.input.consumeLaunch()) {
        if (!this.started) { g.synth.resume(); this.started = true; }
        this.launched = true;
        this.ball.launch(BALL_SPEED, -Math.PI / 2 + g.rng.range(-0.25, 0.25));
      }
      return;
    }

    this.ball.integrate(dt);
    var b = this.ball;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x > g.W - b.r) { b.x = g.W - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }

    // paddle bounce
    var pr = this.paddle.rect();
    if (B.circleRect(b.x, b.y, b.r, pr.x, pr.y, pr.w, pr.h) && b.vy > 0) {
      this.paddle.bounce(b); g.synth.blip(440, 0.04);
    }

    // wall hit — always bounces; only breaks ON the beat
    var hit = grid.collide(b);
    if (hit) {
      var rect = grid.rectFor(hit.c, hit.r);
      var cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
      if (this.onBeat()) {
        grid.set(hit.c, hit.r, null);
        this.combo += 1;
        if (this.combo > this.bestCombo) this.bestCombo = this.combo;
        var mult = 1 + Math.floor((this.combo - 1) / 2);   // grows every 2 hits
        g.addScore(10 * mult);
        g.synth.note(scaleNote(this.step), 0.28, { type: "triangle", gain: 0.34 });
        this.step += 1;
        g.particles.burst(cx, cy, hit.cell.color || ACCENT, { count: 14, speed: 200 });
        g.camera.flash(ACCENT, 0.10 + Math.min(0.18, this.combo * 0.012));
        g.camera.shake(2);
        if (grid.count() === 0) g.win("Encore.");
      } else {
        // off-beat: brick survives, clinks, combo collapses
        var live = grid.get(hit.c, hit.r);
        if (live) live.flash = 1;
        if (this.combo > 0) g.toast("Off-beat!");
        this.combo = 0;
        if (this.clock() - this.lastClink > 0.02) {
          g.synth.blip(150, 0.05); this.lastClink = this.clock();
        }
        g.particles.burst(cx, cy, "#5a6276", { count: 5, speed: 90 });
        g.camera.shake(1);
      }
    }

    // lost ball
    if (b.y - b.r > g.H) {
      this.launched = false;
      this.ball.trail.length = 0;
      this.combo = 0; this.step = 0;            // miss resets the melody too
      g.toast("Ball lost");
      g.loseLife();
      if (g.lives <= 0) { g.lose("Out of time."); return; }
    }
  };

  Pulse.prototype.render = function (ctx) {
    var g = this.game, grid = this.grid, self = this;
    var phase = this.phase();
    var pop = this.beatPop;

    // subtle on-beat vignette breath
    if (pop > 0.02) {
      ctx.save();
      var grad = ctx.createRadialGradient(g.W / 2, g.H / 2, g.H * 0.35, g.W / 2, g.H / 2, g.H * 0.85);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(255,93,143," + (0.18 * pop).toFixed(3) + ")");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, g.W, g.H);
      ctx.restore();
    }

    // the wall
    grid.render(ctx, function (c2, cell, rect) {
      var col = cell.color || ACCENT;
      c2.save();
      if (cell.flash > 0) {
        // off-beat clink: a pale shudder
        c2.shadowColor = "#ffffff"; c2.shadowBlur = 6 + cell.flash * 10;
        col = mix(col, "#ffffff", cell.flash * 0.7);
      } else {
        c2.shadowColor = col; c2.shadowBlur = 7 + pop * 5;
      }
      B.roundRect(c2, rect.x, rect.y, rect.w, rect.h, 4);
      c2.fillStyle = col; c2.globalAlpha = 0.9;
      c2.fill();
      // armour seam
      c2.globalAlpha = 0.5; c2.lineWidth = 1; c2.strokeStyle = "rgba(255,255,255,0.25)";
      c2.stroke();
      c2.restore();
    });

    // ---- beat indicator: a ring that fills toward the beat and pops on it ---
    var bx = g.W / 2, by = 50, R = 22;
    var hot = self.onBeat();
    ctx.save();
    // backing ring
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.arc(bx, by, R, 0, B.TAU); ctx.stroke();
    // sweep filling toward the next beat (0 at last beat -> full just before next)
    ctx.lineWidth = 4 + pop * 4;
    ctx.strokeStyle = hot ? "#ffffff" : ACCENT;
    ctx.shadowColor = ACCENT; ctx.shadowBlur = 10 + pop * 24;
    ctx.beginPath();
    ctx.arc(bx, by, R, -Math.PI / 2, -Math.PI / 2 + B.TAU * phase);
    ctx.stroke();
    // core dot that pops on the beat
    var dotR = 4 + pop * 9 + (hot ? 3 : 0);
    ctx.beginPath(); ctx.arc(bx, by, dotR, 0, B.TAU);
    ctx.fillStyle = hot ? "#ffffff" : ACCENT; ctx.fill();
    ctx.restore();

    // window markers (top of the ring) so the timing target is readable
    ctx.save();
    ctx.globalAlpha = 0.6; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
    var wm = (WINDOW / PERIOD) * B.TAU;
    [-wm, wm].forEach(function (a) {
      var ang = -Math.PI / 2 + a;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(ang) * (R - 7), by + Math.sin(ang) * (R - 7));
      ctx.lineTo(bx + Math.cos(ang) * (R + 7), by + Math.sin(ang) * (R + 7));
      ctx.stroke();
    });
    ctx.restore();

    B.glowText(ctx, BPM + " BPM", bx, by + R + 18, this.game.theme.dim, 11, "center");

    // combo readout
    var comboTxt = this.combo > 0 ? "COMBO x" + this.combo : "COMBO —";
    B.glowText(ctx, comboTxt, grid.x, 30, this.combo > 0 ? ACCENT : this.game.theme.dim, 16, "left");
    var totalW = grid.cols * (grid.cellW + grid.gap) - grid.gap;
    B.glowText(ctx, "BRICKS " + grid.count(), grid.x + totalW, 30, this.game.theme.dim, 14, "right");

    // paddle: swell + glow on the beat
    var swell = 1 + pop * 0.14;
    var savedW = this.paddle.w;
    this.paddle.w = this.basePaddleW * swell;
    this.paddle.clampTo(0, g.W);
    ctx.save();
    ctx.shadowColor = ACCENT; ctx.shadowBlur = 12 + pop * 22;
    this.paddle.render(ctx);
    ctx.restore();
    this.paddle.w = savedW;

    this.ball.render(ctx);
  };

  function mix(a, b, t) {
    var A = B.hexToRgb(a), C = B.hexToRgb(b);
    return "rgb(" + Math.round(B.lerp(A.r, C.r, t)) + "," +
      Math.round(B.lerp(A.g, C.g, t)) + "," + Math.round(B.lerp(A.b, C.b, t)) + ")";
  }

  B.registerMode({
    id: "pulse", title: "Pulse", rule: "Bricks only break on the beat",
    tagline: "A 108-BPM metronome runs the wall. Strike on the beat to shatter armour and compose a rising melody.",
    help: "Move: mouse / ←→ · Launch: click / Space · break bricks ON the beat — watch the pulse",
    accent: ACCENT,
    create: function (game) { return new Pulse(game); }
  });
})(window.Brick || (window.Brick = {}));

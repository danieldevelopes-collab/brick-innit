/* brick-innit — ONE SHOT
 *
 * The rule it breaks: "brick-breakers are about reflexes."
 *
 * There is no paddle and nothing to chase. The arena is sealed on all four
 * sides, so a ball never dies by falling out — it ricochets, billiards-like,
 * until its flight time runs out. You aim a single shot with the mouse, read
 * the dotted amber trajectory that simulates the exact path ahead, and fire.
 * The physics are perfectly deterministic (no RNG touches the ball), so the
 * preview IS the shot. Clear the board inside your shot budget by planning,
 * not twitching.
 *
 * The same stepBall() routine drives both the prediction and the real ball, so
 * what you see is precisely what you get. Prediction never mutates the wall —
 * it tests cells without removing them.
 *
 * Built from shared engine parts: BrickGrid, Ball, circleRect, reflect, Camera.
 */
(function (B) {
  "use strict";

  var ACCENT = "#ffd166";
  var SHOTS = 5;
  var BALL_SPEED = 520;
  var BALL_R = 7;
  var FLIGHT_TIME = 6.0;          // seconds a fired shot stays alive
  var SIM_DT = 1 / 120;           // same fixed step the engine uses
  var PRED_TIME = 1.2;            // how far ahead the dotted line looks
  var PRED_BOUNCES = 6;           // ...or this many bounces, whichever first
  var MARGIN = 60;                // arena inset from the canvas edge
  var WALL = 16;                  // visual thickness of the solid walls

  function OneShot(game) {
    this.game = game;
    this.grid = null;
    this.ball = null;             // live shot, or null between shots
    this.shotsUsed = 0;
    this.flight = 0;              // remaining flight time of the live ball
    this.field = null;           // {x,y,w,h} inner play rect (inside walls)
    this.launch = { x: 0, y: 0 }; // fixed firing point
    this.aim = -Math.PI / 2;     // current aim angle
    this.t = 0;
    this.done = false;           // round resolved (win/lose) — stop firing
    this.predDots = [];          // cached prediction points [x,y,x,y,...]
  }

  // ---- setup ---------------------------------------------------------------
  OneShot.prototype.setup = function () {
    var g = this.game;
    // sealed arena: a rect inset from the canvas, with solid walls all around.
    this.field = {
      x: MARGIN + WALL,
      y: MARGIN + WALL,
      w: g.W - 2 * (MARGIN + WALL),
      h: g.H - 2 * (MARGIN + WALL)
    };

    // brick wall, centred in the upper part of the arena.
    var cols = 11, rows = 5, gap = 4;
    var cellH = 22;
    var usableW = this.field.w - 24;
    var cellW = Math.floor((usableW - (cols - 1) * gap) / cols);
    var totalW = cols * cellW + (cols - 1) * gap;
    var gx = Math.round(this.field.x + (this.field.w - totalW) / 2);
    var gy = this.field.y + 40;
    this.grid = new B.BrickGrid({
      cols: cols, rows: rows, x: gx, y: gy,
      cellW: cellW, cellH: cellH, gap: gap
    });
    this.seed();

    // launch point near bottom-centre, just above the floor.
    this.launch.x = this.field.x + this.field.w / 2;
    this.launch.y = this.field.y + this.field.h - 30;

    this.ball = null;
    this.shotsUsed = 0;
    this.flight = 0;
    this.t = 0;
    this.done = false;
    this.aim = -Math.PI / 2;
    this.predDots = [];

    g.setLives(SHOTS);
    g.accent(ACCENT);
    g.setHelp("Aim: move the mouse · the dotted line predicts the path · Fire: click / Space · clear the board in as few shots as possible");
  };

  // A fixed, deterministic layout (no RNG) so the preview always matches the
  // real shot run-to-run. A couple of gaps give the trajectory somewhere to
  // thread through.
  OneShot.prototype.seed = function () {
    var grid = this.grid;
    var palette = ["#ffd166", "#f6b73c", "#ffe09a", "#f9c74f", "#ffd56b"];
    for (var r = 0; r < grid.rows; r++) {
      for (var c = 0; c < grid.cols; c++) {
        // carve two diagonal gaps and a centre slit for visual interest.
        var gapA = (c === r);
        var gapB = (c === grid.cols - 1 - r);
        var slit = (c === Math.floor(grid.cols / 2) && r >= grid.rows - 2);
        if (gapA || gapB || slit) continue;
        grid.set(c, r, { color: palette[(c + r) % palette.length], hp: 1 });
      }
    }
  };

  // ---- shared deterministic stepping ---------------------------------------
  // Advances a ball one SIM_DT. `live` true mutates the real wall/score/fx;
  // false (prediction) tests cells WITHOUT removing them. Returns a hit kind:
  //   0 none · 1 wall bounce · 2 brick bounce.
  OneShot.prototype.stepBall = function (b, live) {
    var g = this.game, f = this.field, kind = 0;

    b.x += b.vx * SIM_DT;
    b.y += b.vy * SIM_DT;

    // four solid walls: clamp to the inner rect and flip velocity.
    if (b.x < f.x + b.r) { b.x = f.x + b.r; b.vx = Math.abs(b.vx); kind = 1; }
    else if (b.x > f.x + f.w - b.r) { b.x = f.x + f.w - b.r; b.vx = -Math.abs(b.vx); kind = 1; }
    if (b.y < f.y + b.r) { b.y = f.y + b.r; b.vy = Math.abs(b.vy); kind = 1; }
    else if (b.y > f.y + f.h - b.r) { b.y = f.y + f.h - b.r; b.vy = -Math.abs(b.vy); kind = 1; }

    // bricks
    if (live) {
      var hit = this.grid.collide(b);      // bounces the ball, leaves the cell
      if (hit) {
        this.grid.set(hit.c, hit.r, null);
        var rect = this.grid.rectFor(hit.c, hit.r);
        g.particles.burst(rect.x + rect.w / 2, rect.y + rect.h / 2, ACCENT, { count: 10, speed: 160 });
        g.synth.hit(0.3); g.addScore(10); g.camera.shake(1.5);
        kind = 2;
      }
    } else {
      // prediction: same bounce maths, but never touch the real wall.
      var ph = this.predictBrick(b);
      if (ph) kind = 2;
    }
    return kind;
  };

  // Like BrickGrid.collide but read-only on the cells: finds the deepest live
  // cell under the ball, bounces the ball, and leaves the wall untouched. This
  // mirrors the engine's collide() maths so prediction == reality.
  OneShot.prototype.predictBrick = function (ball) {
    var grid = this.grid;
    var stepC = grid.cellW + grid.gap, stepR = grid.cellH + grid.gap;
    var c0 = Math.floor((ball.x - ball.r - grid.x) / stepC) - 1;
    var c1 = Math.floor((ball.x + ball.r - grid.x) / stepC) + 1;
    var r0 = Math.floor((ball.y - ball.r - grid.y) / stepR) - 1;
    var r1 = Math.floor((ball.y + ball.r - grid.y) / stepR) + 1;
    var best = null;
    for (var r = r0; r <= r1; r++) {
      for (var c = c0; c <= c1; c++) {
        if (!grid.inBounds(c, r) || !grid.get(c, r)) continue;
        var rect = grid.rectFor(c, r);
        var hit = B.circleRect(ball.x, ball.y, ball.r, rect.x, rect.y, rect.w, rect.h);
        if (hit && (!best || hit.depth > best.depth)) best = hit;
      }
    }
    if (!best) return null;
    var ref = B.reflect(ball.vx, ball.vy, best.nx, best.ny, 1);
    ball.vx = ref.vx; ball.vy = ref.vy;
    ball.x += best.nx * best.depth;
    ball.y += best.ny * best.depth;
    return best;
  };

  // ---- prediction line -----------------------------------------------------
  // Simulate a virtual ball forward with the SAME stepBall code (live=false)
  // and collect points along its path for the dotted preview.
  OneShot.prototype.predict = function () {
    var dots = [];
    var vb = new B.Ball(this.launch.x, this.launch.y, BALL_R);
    vb.launch(BALL_SPEED, this.aim);
    var steps = Math.ceil(PRED_TIME / SIM_DT);
    var bounces = 0;
    var sampleEvery = 5, i;
    for (i = 0; i < steps; i++) {
      var k = this.stepBall(vb, false);
      if (k !== 0) bounces++;
      if (i % sampleEvery === 0) dots.push(vb.x, vb.y);
      if (bounces >= PRED_BOUNCES) break;
    }
    dots.push(vb.x, vb.y);
    this.predDots = dots;
  };

  // ---- update --------------------------------------------------------------
  OneShot.prototype.update = function (dt) {
    var g = this.game;
    this.t += dt;

    // aim from the launch point toward the pointer (canvas coords).
    var ax = g.input.x - this.launch.x;
    var ay = g.input.y - this.launch.y;
    if (ax * ax + ay * ay > 1) this.aim = Math.atan2(ay, ax);

    // live ball
    if (this.ball) {
      // advance the real shot in fixed sub-steps to match the prediction.
      var sub = Math.max(1, Math.round(dt / SIM_DT));
      for (var s = 0; s < sub; s++) {
        this.stepBall(this.ball, true);
        this.ball.trail.push(this.ball.x, this.ball.y);
        if (this.ball.trail.length > this.ball.maxTrail * 2) this.ball.trail.splice(0, 2);
        if (this.grid.count() === 0) break;
      }
      this.flight -= dt;

      if (this.grid.count() === 0) {
        this.ball = null;
        this.judge();
        return;
      }
      if (this.flight <= 0) {
        // shot spent — remove it, then judge the round.
        g.particles.burst(this.ball.x, this.ball.y, ACCENT, { count: 14, speed: 120 });
        this.ball = null;
        this.judge();
      }
      return;
    }

    // between shots: keep the live preview fresh and wait for a launch.
    this.predict();
    if (!this.done && this.shotsUsed < SHOTS && g.input.consumeLaunch()) {
      this.fire();
    }
  };

  OneShot.prototype.fire = function () {
    var g = this.game;
    this.ball = new B.Ball(this.launch.x, this.launch.y, BALL_R);
    this.ball.color = "#ffffff";
    this.ball.launch(BALL_SPEED, this.aim);
    this.flight = FLIGHT_TIME;
    this.shotsUsed++;
    g.loseLife();
    g.synth.blip(440, 0.08);
    g.camera.flash(ACCENT, 0.12);
  };

  // Decide win/lose once a shot has fully resolved.
  OneShot.prototype.judge = function () {
    if (this.done) return;
    var g = this.game;
    if (this.grid.count() === 0) {
      this.done = true;
      g.win("Cleared in " + this.shotsUsed + (this.shotsUsed === 1 ? " shot." : " shots."));
    } else if (this.shotsUsed >= SHOTS) {
      this.done = true;
      g.lose("Out of shots.");
    }
  };

  // ---- render --------------------------------------------------------------
  OneShot.prototype.render = function (ctx) {
    var g = this.game, f = this.field;

    // arena floor
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.015)";
    ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.restore();

    // solid walls (drawn as a frame around the inner field)
    this.drawWalls(ctx);

    // brick wall
    this.grid.render(ctx, function (c2, cell, rect) {
      var col = cell.color || ACCENT;
      c2.save();
      c2.shadowColor = col; c2.shadowBlur = 8;
      B.roundRect(c2, rect.x, rect.y, rect.w, rect.h, 4);
      c2.fillStyle = col; c2.globalAlpha = 0.9; c2.fill();
      c2.restore();
    });

    // predicted trajectory (only while aiming, no ball in flight)
    if (!this.ball && !this.done) this.drawPrediction(ctx);

    // launch pad
    this.drawLaunchPad(ctx);

    // live ball
    if (this.ball) this.ball.render(ctx);

    // HUD: shots remaining + bricks left
    var remaining = SHOTS - this.shotsUsed;
    B.glowText(ctx, "SHOTS " + remaining, f.x + f.w, f.y - WALL - 6, ACCENT, 14, "right");
    B.glowText(ctx, "BRICKS " + this.grid.count(), f.x, f.y - WALL - 6, g.theme.dim, 13, "left");
  };

  OneShot.prototype.drawWalls = function (ctx) {
    var f = this.field, t = WALL;
    ctx.save();
    ctx.fillStyle = "rgba(255,209,102,0.10)";
    ctx.strokeStyle = "rgba(255,209,102,0.55)";
    ctx.lineWidth = 2;
    var x = f.x - t, y = f.y - t, w = f.w + 2 * t;
    ctx.fillRect(x, y, w, t);                 // top
    ctx.fillRect(x, f.y + f.h, w, t);         // bottom
    ctx.fillRect(x, f.y, t, f.h);             // left
    ctx.fillRect(f.x + f.w, f.y, t, f.h);     // right
    ctx.strokeRect(f.x - 1, f.y - 1, f.w + 2, f.h + 2);
    ctx.restore();
  };

  OneShot.prototype.drawPrediction = function (ctx) {
    var d = this.predDots;
    if (d.length < 4) return;
    ctx.save();
    // dotted path, fading along its length
    for (var i = 0; i < d.length; i += 2) {
      var fade = 1 - (i / d.length) * 0.65;
      ctx.globalAlpha = 0.25 + fade * 0.5;
      ctx.fillStyle = ACCENT;
      ctx.beginPath();
      ctx.arc(d[i], d[i + 1], 2.4, 0, B.TAU);
      ctx.fill();
    }
    // short aim line from the pad to the first dot
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(this.launch.x, this.launch.y);
    ctx.lineTo(d[0], d[1]);
    ctx.stroke();
    ctx.restore();
  };

  OneShot.prototype.drawLaunchPad = function (ctx) {
    ctx.save();
    ctx.shadowColor = ACCENT; ctx.shadowBlur = 12;
    ctx.fillStyle = this.ball ? "rgba(255,209,102,0.35)" : ACCENT;
    ctx.beginPath();
    ctx.arc(this.launch.x, this.launch.y, 6, 0, B.TAU);
    ctx.fill();
    ctx.restore();
  };

  OneShot.prototype.teardown = function () {
    this.ball = null;
    this.predDots = [];
  };

  B.registerMode({
    id: "oneshot",
    title: "One Shot",
    rule: "Deterministic planning, no paddle",
    tagline: "No paddle, no reflexes. Aim, read the predicted ricochet, and clear the board in as few shots as you can.",
    help: "Aim: move the mouse · the dotted line predicts the path · Fire: click / Space · clear the board in as few shots as possible",
    accent: ACCENT,
    create: function (game) { return new OneShot(game); }
  });
})(window.Brick || (window.Brick = {}));

/* brick-innit — LIFEBREAKER
 *
 * The rule it breaks: "the wall is a passive obstacle."
 *
 * Here the wall is John Conway's Game of Life (1970). Every few seconds the
 * whole field evolves one generation: lonely bricks die, crowded bricks die,
 * and empty cells with exactly three neighbours are BORN. The wall heals,
 * pulses, and grows downward toward you. Your ball is the only thing that can
 * perturb it faster than it regrows. Win by driving it to extinction; lose if
 * it breaches your line — or you run out of balls.
 *
 * Built entirely from shared engine parts: BrickGrid, Ball, Paddle, collide,
 * ParticleField, Synth, Camera.
 */
(function (B) {
  "use strict";

  var ACCENT = "#39d98a";
  var EVOLVE_EVERY = 3.1;          // seconds between generations
  var BALL_SPEED = 380;

  function Lifebreaker(game) {
    this.game = game;
    this.grid = null; this.ball = null; this.paddle = null;
    this.launched = false; this.evolveT = EVOLVE_EVERY; this.pulse = 0;
    this.dangerRow = 0; this.t = 0;
  }

  Lifebreaker.prototype.setup = function () {
    var g = this.game;
    var cols = 16, gap = 3;
    var fieldW = Math.floor(g.W * 0.86);
    var cellW = Math.floor((fieldW - (cols - 1) * gap) / cols);
    var totalW = cols * cellW + (cols - 1) * gap;
    var rows = 18, cellH = 18;
    this.grid = new B.BrickGrid({
      cols: cols, rows: rows, x: Math.round((g.W - totalW) / 2),
      y: 56, cellW: cellW, cellH: cellH, gap: gap
    });
    this.dangerRow = rows - 2;
    this.paddle = new B.Paddle(g.W / 2, g.H - 34, 120, 14);
    this.paddle.color = ACCENT;
    this.ball = new B.Ball(g.W / 2, this.paddle.y - 20, 8);
    this.ball.color = "#ffffff";
    this.launched = false; this.evolveT = EVOLVE_EVERY; this.pulse = 0; this.t = 0;
    this.seed();
    g.setHelp("Move: mouse / ←→ · Launch: click / Space · break the wall faster than it heals");
  };

  Lifebreaker.prototype.seed = function () {
    var g = this.game, grid = this.grid;
    // a random "soup" in the top rows, plus two iconic patterns for character
    for (var r = 0; r < 6; r++)
      for (var c = 0; c < grid.cols; c++)
        if (g.rng.chance(0.34)) this.birth(c, r, true);
    this.stamp([[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], 3, 1);   // R-pentomino
    this.stamp([[0, 0], [1, 1], [2, 1], [0, 2], [1, 2]], grid.cols - 6, 0); // glider
  };
  Lifebreaker.prototype.stamp = function (pts, ox, oy) {
    for (var i = 0; i < pts.length; i++) this.birth(ox + pts[i][0], oy + pts[i][1], true);
  };
  Lifebreaker.prototype.birth = function (c, r, instant) {
    if (!this.grid.inBounds(c, r)) return;
    this.grid.set(c, r, { age: 0, born: instant ? -1 : this.t });
  };

  Lifebreaker.prototype.evolve = function () {
    var grid = this.grid, next = [], r, c;
    for (r = 0; r < grid.rows; r++) {
      next[r] = [];
      for (c = 0; c < grid.cols; c++) {
        var n = this.neighbours(c, r);
        var alive = !!grid.get(c, r);
        next[r][c] = alive ? (n === 2 || n === 3) : (n === 3);
      }
    }
    for (r = 0; r < grid.rows; r++) for (c = 0; c < grid.cols; c++) {
      var was = grid.get(c, r);
      if (next[r][c]) {
        if (was) { was.age++; } else { this.grid.set(c, r, { age: 0, born: this.t }); }
      } else if (was) { this.grid.set(c, r, null); }
    }
    this.pulse = 1;
    this.game.camera.flash(ACCENT, 0.12);
    this.game.synth.blip(180, 0.12);
    this.checkBreach();
    if (this.grid.count() === 0) this.game.win("Extinction achieved.");
  };
  Lifebreaker.prototype.neighbours = function (c, r) {
    var n = 0;
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      if (this.grid.get(c + dc, r + dr)) n++;
    }
    return n;
  };
  Lifebreaker.prototype.checkBreach = function () {
    var grid = this.grid, breached = false;
    for (var r = this.dangerRow; r < grid.rows; r++)
      for (var c = 0; c < grid.cols; c++) if (grid.get(c, r)) breached = true;
    if (breached) {
      for (var rr = this.dangerRow; rr < grid.rows; rr++)
        for (var cc = 0; cc < grid.cols; cc++) grid.set(cc, rr, null);
      this.game.camera.shake(14); this.game.camera.flash("#ff7a90", 0.4);
      this.game.toast("Breach!"); this.game.loseLife();
    }
  };

  Lifebreaker.prototype.update = function (dt) {
    var g = this.game;
    this.t += dt; this.pulse = Math.max(0, this.pulse - dt * 2.5);

    // paddle
    var px = g.input.pointerActive ? g.input.x : null;
    if (g.input.axisX()) px = this.paddle.x + g.input.axisX() * 640 * dt;
    this.paddle.follow(px, dt, null);
    this.paddle.clampTo(0, g.W);

    // evolution clock
    this.evolveT -= dt;
    if (this.evolveT <= 0) { this.evolveT = EVOLVE_EVERY; this.evolve(); }

    // ball
    if (!this.launched) {
      this.ball.x = this.paddle.x; this.ball.y = this.paddle.y - this.ball.r - 2;
      if (g.input.consumeLaunch()) { this.launched = true; this.ball.launch(BALL_SPEED, -Math.PI / 2 + g.rng.range(-0.3, 0.3)); }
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
      this.paddle.bounce(b); g.synth.blip(520, 0.05);
    }
    // brick (cell) hit
    var hit = this.grid.collide(b);
    if (hit) {
      this.grid.set(hit.c, hit.r, null);
      var rect = this.grid.rectFor(hit.c, hit.r);
      g.particles.burst(rect.x + rect.w / 2, rect.y + rect.h / 2, ACCENT, { count: 10, speed: 150 });
      g.synth.hit(0.3); g.addScore(10); g.camera.shake(2);
      if (this.grid.count() === 0) g.win("Extinction achieved.");
    }
    // lost ball
    if (b.y - b.r > g.H) {
      this.launched = false;
      this.ball.trail.length = 0;
      g.toast("Ball lost"); g.loseLife();
    }
  };

  Lifebreaker.prototype.render = function (ctx) {
    var g = this.game, grid = this.grid, self = this;
    // danger line
    var dr = grid.rectFor(0, this.dangerRow);
    ctx.save();
    ctx.globalAlpha = 0.18 + this.pulse * 0.2; ctx.strokeStyle = "#ff7a90";
    ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(grid.x, dr.y); ctx.lineTo(grid.x + grid.cols * (grid.cellW + grid.gap), dr.y); ctx.stroke();
    ctx.restore();

    grid.render(ctx, function (c2, cell, rect, col, row) {
      var newborn = cell.born >= 0 ? Math.max(0, 1 - (self.t - cell.born) / 0.35) : 0;
      var danger = row >= self.dangerRow;
      var color = danger ? "#ff7a90" : ACCENT;
      c2.save();
      c2.shadowColor = color; c2.shadowBlur = 8 + newborn * 14 + self.pulse * 6;
      B.roundRect(c2, rect.x, rect.y, rect.w, rect.h, 4);
      c2.fillStyle = newborn > 0.05 ? mix(color, "#ffffff", newborn) : color;
      c2.globalAlpha = 0.85;
      c2.fill();
      c2.restore();
    });

    // evolution countdown bar
    var totalW = grid.cols * (grid.cellW + grid.gap) - grid.gap;
    var frac = 1 - this.evolveT / EVOLVE_EVERY;
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fillRect(grid.x, 44, totalW, 4);
    ctx.fillStyle = this.evolveT < 0.6 ? "#ff7a90" : ACCENT;
    ctx.fillRect(grid.x, 44, totalW * frac, 4);
    ctx.restore();
    B.glowText(ctx, "ALIVE " + grid.count(), grid.x + totalW, 30, ACCENT, 14, "right");
    B.glowText(ctx, "next generation", grid.x, 30, this.game.theme.dim, 12, "left");

    this.paddle.render(ctx);
    this.ball.render(ctx);
  };

  function mix(a, b, t) {
    var A = B.hexToRgb(a), C = B.hexToRgb(b);
    return "rgb(" + Math.round(B.lerp(A.r, C.r, t)) + "," + Math.round(B.lerp(A.g, C.g, t)) + "," + Math.round(B.lerp(A.b, C.b, t)) + ")";
  }

  B.registerMode({
    id: "lifebreaker", title: "Lifebreaker", rule: "Conway's Game of Life",
    tagline: "The wall is alive. Drive it to extinction before it overruns you.",
    help: "Move: mouse / ←→ · Launch: click / Space",
    accent: ACCENT,
    create: function (game) { return new Lifebreaker(game); }
  });
})(window.Brick || (window.Brick = {}));

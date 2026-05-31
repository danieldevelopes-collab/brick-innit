/* brick-innit — GRAVITY
 *
 * The rule it breaks: "the ball travels in straight lines."
 *
 * A massive star sits in the arena and warps every trajectory. Each step the
 * ball is pulled toward the star with an inverse-square acceleration, so a
 * straight launch bends into an arc, whips around the core, and slingshots out
 * the far side. The bricks aren't stacked in a wall — they ride in orbital
 * rings around the star, and the only way to reach the back of a ring is to let
 * gravity carry you there. Curve your shots, thread the rings, and don't let
 * the star swallow the ball or drop it past the paddle.
 *
 * Built from shared engine parts: Ball, Paddle, circleRect, reflect,
 * ParticleField, Synth, Camera. The rings are placed in polar coordinates and
 * collided as a plain list of rects.
 */
(function (B) {
  "use strict";

  var ACCENT = "#5ad1ff";
  var GM = 2.0e6;            // gravitational parameter (px units) — tuned by feel
  var MIN_R = 40;            // softening radius: clamps the singularity at the core
  var MAX_SPEED = 540;       // hard speed cap so slingshots never fling away
  var STAR_R = 26;           // visual + "consumed" radius of the star
  var BRICK_W = 30, BRICK_H = 16;

  function Gravity(game) {
    this.game = game;
    this.ball = null; this.paddle = null;
    this.bricks = []; this.alive = 0;
    this.launched = false; this.t = 0;
    this.sx = 0; this.sy = 0;          // star centre
  }

  Gravity.prototype.setup = function () {
    var g = this.game;
    this.sx = g.W / 2;
    this.sy = g.H * 0.42;
    this.t = 0;
    this.launched = false;

    this.paddle = new B.Paddle(g.W / 2, g.H - 30, 116, 14);
    this.paddle.color = ACCENT;

    this.ball = new B.Ball(g.W / 2, this.paddle.y - 20, 7);
    this.ball.color = "#ffffff";
    this.ball.maxTrail = 26;            // long trail to show the curved path

    this.buildRings();
    this.restBall();
    g.setHelp("Move: mouse / ←→ · Launch: click / Space · the star bends your path — use slingshots");
  };

  // Bricks placed in polar coords: a few ring radii, an angular step per ring.
  Gravity.prototype.buildRings = function () {
    var g = this.game;
    this.bricks = [];
    var rings = [
      { r: 96,  step: B.TAU / 12, color: "#5ad1ff" },
      { r: 150, step: B.TAU / 18, color: "#7be3ff" },
      { r: 210, step: B.TAU / 24, color: "#a98bff" }
    ];
    for (var i = 0; i < rings.length; i++) {
      var ring = rings[i];
      var off = i * 0.4;                         // stagger rings so gaps don't align
      for (var a = 0; a < B.TAU - 1e-4; a += ring.step) {
        var ang = a + off;
        var cx = this.sx + Math.cos(ang) * ring.r;
        var cy = this.sy + Math.sin(ang) * ring.r;
        // keep rings clear of the paddle lane and walls
        if (cy > g.H - 70 || cy < BRICK_H) continue;
        this.bricks.push({
          x: cx - BRICK_W / 2, y: cy - BRICK_H / 2,
          w: BRICK_W, h: BRICK_H, color: ring.color, alive: true, ang: ang
        });
      }
    }
    this.alive = this.bricks.length;
  };

  Gravity.prototype.restBall = function () {
    var b = this.ball;
    b.x = this.paddle.x;
    b.y = this.paddle.y - b.r - 2;
    b.vx = 0; b.vy = 0;
    b.trail.length = 0;
    this.launched = false;
  };

  // Pull the ball toward the star with a softened inverse-square law.
  Gravity.prototype.applyGravity = function (dt) {
    var b = this.ball;
    var dx = this.sx - b.x, dy = this.sy - b.y;
    var r = Math.hypot(dx, dy);
    var rs = r < MIN_R ? MIN_R : r;            // clamp r to avoid blow-ups
    var acc = GM / (rs * rs);                  // magnitude toward the star
    var inv = r > 1e-6 ? 1 / r : 0;            // unit direction (0 if dead centre)
    b.vx += dx * inv * acc * dt;
    b.vy += dy * inv * acc * dt;
    if (b.speed() > MAX_SPEED) b.setSpeed(MAX_SPEED);
  };

  Gravity.prototype.update = function (dt) {
    var g = this.game;
    this.t += dt;

    // paddle: mouse / touch, or arrow axis
    var px = g.input.pointerActive ? g.input.x : null;
    if (g.input.axisX()) px = this.paddle.x + g.input.axisX() * 640 * dt;
    this.paddle.follow(px, dt, null);
    this.paddle.clampTo(0, g.W);

    if (!this.launched) {
      this.ball.x = this.paddle.x;
      this.ball.y = this.paddle.y - this.ball.r - 2;
      if (g.input.consumeLaunch()) {
        this.launched = true;
        // launch up-and-sideways so the ball can fall into orbit
        var dir = this.paddle.x <= this.sx ? 1 : -1;
        var ang = -Math.PI / 2 + dir * g.rng.range(0.5, 0.75);
        this.ball.launch(380, ang);
      }
      return;
    }

    // physics: gravity, then integrate
    this.applyGravity(dt);
    var b = this.ball;
    b.integrate(dt);

    // walls (left / right / top); bottom is the lose line
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x > g.W - b.r) { b.x = g.W - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }

    // paddle bounce
    var pr = this.paddle.rect();
    if (b.vy > 0 && B.circleRect(b.x, b.y, b.r, pr.x, pr.y, pr.w, pr.h)) {
      this.paddle.bounce(b);
      if (b.speed() > MAX_SPEED) b.setSpeed(MAX_SPEED);
      g.synth.blip(520, 0.05);
    }

    // ring bricks
    this.collideBricks();

    // consumed by the star
    var dr = Math.hypot(this.sx - b.x, this.sy - b.y);
    if (dr < STAR_R) {
      g.particles.burst(b.x, b.y, "#ffd27a", { count: 22, speed: 220 });
      g.camera.shake(8); g.camera.flash("#ffd27a", 0.3);
      g.synth.hit(0.8);
      this.dropBall("Swallowed by the star");
      return;
    }
    // fell past the bottom
    if (b.y - b.r > g.H) {
      this.dropBall("Ball lost");
      return;
    }
  };

  Gravity.prototype.collideBricks = function () {
    var g = this.game, b = this.ball;
    // resolve at most a couple per step to avoid tunnelling glitches
    for (var pass = 0; pass < 2; pass++) {
      var best = null, bestDepth = -1, bi = -1;
      for (var i = 0; i < this.bricks.length; i++) {
        var k = this.bricks[i];
        if (!k.alive) continue;
        var hit = B.circleRect(b.x, b.y, b.r, k.x, k.y, k.w, k.h);
        if (hit && hit.depth > bestDepth) { best = hit; bestDepth = hit.depth; bi = i; }
      }
      if (!best) break;
      var brick = this.bricks[bi];
      // reflect across the contact normal and push out of penetration
      var rf = B.reflect(b.vx, b.vy, best.nx, best.ny, 1);
      b.vx = rf.vx; b.vy = rf.vy;
      b.x += best.nx * best.depth;
      b.y += best.ny * best.depth;
      if (b.speed() > MAX_SPEED) b.setSpeed(MAX_SPEED);
      brick.alive = false;
      this.alive--;
      g.particles.burst(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color, { count: 12, speed: 170 });
      g.synth.hit(0.4); g.addScore(10); g.camera.shake(2);
      if (this.alive <= 0) { g.win("The system is clear."); return; }
    }
  };

  Gravity.prototype.dropBall = function (msg) {
    var g = this.game;
    g.loseLife();
    if (g.lives <= 0) {
      g.lose("Lost to gravity.");
      return;
    }
    g.toast(msg);
    this.restBall();
  };

  Gravity.prototype.onResize = function (W, H) {
    // keep the star and paddle sensibly placed if the field changes
    this.sx = W / 2;
    this.sy = H * 0.42;
    if (this.paddle) { this.paddle.y = H - 30; this.paddle.clampTo(0, W); }
  };

  Gravity.prototype.render = function (ctx) {
    var g = this.game;

    // faint orbit rings
    ctx.save();
    ctx.strokeStyle = ACCENT;
    ctx.globalAlpha = 0.10;
    ctx.lineWidth = 1;
    var radii = [96, 150, 210];
    for (var i = 0; i < radii.length; i++) {
      ctx.beginPath();
      ctx.arc(this.sx, this.sy, radii[i], 0, B.TAU);
      ctx.stroke();
    }
    ctx.restore();

    // the star: glowing radial gradient + pulsing corona
    var pulse = 1 + Math.sin(this.t * 2.2) * 0.06;
    var glowR = STAR_R * 3.4 * pulse;
    var grad = ctx.createRadialGradient(this.sx, this.sy, 0, this.sx, this.sy, glowR);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.18, "#ffe9b0");
    grad.addColorStop(0.45, "rgba(255,180,90,0.55)");
    grad.addColorStop(1, "rgba(255,140,60,0)");
    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(this.sx, this.sy, glowR, 0, B.TAU);
    ctx.fill();
    ctx.shadowColor = "#ffcf7a"; ctx.shadowBlur = 30;
    ctx.fillStyle = "#fff6e0";
    ctx.beginPath();
    ctx.arc(this.sx, this.sy, STAR_R * pulse, 0, B.TAU);
    ctx.fill();
    ctx.restore();

    // ring bricks
    ctx.save();
    for (var b = 0; b < this.bricks.length; b++) {
      var k = this.bricks[b];
      if (!k.alive) continue;
      ctx.shadowColor = k.color; ctx.shadowBlur = 8;
      B.roundRect(ctx, k.x, k.y, k.w, k.h, 4);
      ctx.fillStyle = k.color;
      ctx.globalAlpha = 0.9;
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    B.glowText(ctx, "BRICKS " + this.alive, g.W - 16, 26, ACCENT, 14, "right");

    this.paddle.render(ctx);
    this.ball.render(ctx);
  };

  B.registerMode({
    id: "gravity", title: "Gravity", rule: "The ball travels in straight lines",
    tagline: "A star warps the arena. Curve your shots and slingshot the rings.",
    help: "Move: mouse / ←→ · Launch: click / Space · the star bends your path — use slingshots",
    accent: ACCENT,
    create: function (game) { return new Gravity(game); }
  });
})(window.Brick || (window.Brick = {}));

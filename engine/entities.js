/* brick-innit — shared entities: Ball and Paddle.
 *
 * These are deliberately plain data+physics objects. A mode decides how many
 * balls exist, whether the paddle moves or aims, and what a brick even is —
 * the engine just gives everyone the same well-behaved primitives.
 */
(function (B) {
  "use strict";

  function Ball(x, y, r) {
    this.x = x; this.y = y; this.r = r || 8;
    this.vx = 0; this.vy = 0;
    this.alive = true;
    this.trail = [];               // recent positions, for a motion trail
    this.color = "#ffffff";
    this.maxTrail = 14;
  }
  Ball.prototype.launch = function (speed, angle) {
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  };
  Ball.prototype.speed = function () { return Math.hypot(this.vx, this.vy); };
  Ball.prototype.setSpeed = function (s) {
    var c = this.speed() || 1; this.vx = this.vx / c * s; this.vy = this.vy / c * s;
  };
  Ball.prototype.integrate = function (dt) {
    this.trail.push(this.x, this.y);
    if (this.trail.length > this.maxTrail * 2) this.trail.splice(0, 2);
    this.x += this.vx * dt; this.y += this.vy * dt;
  };
  Ball.prototype.render = function (ctx) {
    // trail
    for (var i = 0; i < this.trail.length; i += 2) {
      var t = i / this.trail.length;
      ctx.globalAlpha = t * 0.5;
      ctx.beginPath();
      ctx.arc(this.trail[i], this.trail[i + 1], this.r * (0.3 + 0.7 * t), 0, B.TAU);
      ctx.fillStyle = this.color; ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.shadowColor = this.color; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, B.TAU);
    ctx.fillStyle = this.color; ctx.fill();
    ctx.restore();
  };
  B.Ball = Ball;

  function Paddle(x, y, w, h) {
    this.x = x; this.y = y; this.w = w || 110; this.h = h || 14;
    this.targetX = x;
    this.color = "#e9eef7";
    this.angleSpin = 0.6;          // how much paddle position curves the bounce
  }
  Paddle.prototype.left = function () { return this.x - this.w / 2; };
  Paddle.prototype.rect = function () {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  };
  Paddle.prototype.follow = function (px, dt, speed) {
    // smoothly chase a target x (mouse / touch); speed in px/s, null = snap
    if (px == null) return;
    this.targetX = px;
    if (speed == null) { this.x = px; return; }
    var d = this.targetX - this.x;
    var step = speed * dt;
    this.x += Math.abs(d) < step ? d : Math.sign(d) * step;
  };
  Paddle.prototype.clampTo = function (lo, hi) {
    this.x = B.clamp(this.x, lo + this.w / 2, hi - this.w / 2);
  };
  // Bounce a ball off the paddle, curving the exit angle by where it landed.
  Paddle.prototype.bounce = function (ball) {
    var hit = (ball.x - this.x) / (this.w / 2);     // -1 .. 1
    hit = B.clamp(hit, -1, 1);
    var speed = ball.speed() || 320;
    var spread = Math.PI * 0.36 * this.angleSpin;
    var angle = -Math.PI / 2 + hit * (Math.PI / 2.2);
    angle = B.clamp(angle, -Math.PI + 0.3, -0.3);
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    if (ball.vy > -40) ball.vy = -40;               // never go flat/down
    ball.y = this.y - this.h / 2 - ball.r - 0.5;
    void spread;
  };
  Paddle.prototype.render = function (ctx) {
    var r = this.rect();
    ctx.save();
    ctx.shadowColor = this.color; ctx.shadowBlur = 14;
    B.roundRect(ctx, r.x, r.y, r.w, r.h, this.h / 2);
    ctx.fillStyle = this.color; ctx.fill();
    ctx.restore();
  };
  B.Paddle = Paddle;
})(window.Brick || (window.Brick = {}));

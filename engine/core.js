/* brick-innit — engine core
 *
 * The shared foundation every mode is built on: a global namespace, 2D vector
 * helpers, a seedable RNG (so a mode like One Shot can be perfectly
 * deterministic), small math utilities, and the one piece of physics the whole
 * genre rests on — bouncing a circle off an axis-aligned rectangle.
 *
 * Plain classic-script style (attaches to window.Brick) so the game runs by
 * double-clicking index.html on any OS, with no build step and no server.
 */
(function (B) {
  "use strict";

  // ---- math utilities ------------------------------------------------------
  B.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  B.lerp = function (a, b, t) { return a + (b - a) * t; };
  B.TAU = Math.PI * 2;

  // ---- 2D vector (immutable-friendly helpers) ------------------------------
  function Vec(x, y) { this.x = x || 0; this.y = y || 0; }
  Vec.prototype.set = function (x, y) { this.x = x; this.y = y; return this; };
  Vec.prototype.add = function (v) { this.x += v.x; this.y += v.y; return this; };
  Vec.prototype.clone = function () { return new Vec(this.x, this.y); };
  Vec.prototype.len = function () { return Math.hypot(this.x, this.y); };
  Vec.prototype.norm = function () {
    var l = this.len() || 1; this.x /= l; this.y /= l; return this;
  };
  Vec.prototype.scale = function (s) { this.x *= s; this.y *= s; return this; };
  Vec.prototype.angle = function () { return Math.atan2(this.y, this.x); };
  B.Vec = Vec;
  B.vec = function (x, y) { return new Vec(x, y); };

  // ---- seedable RNG (mulberry32) -------------------------------------------
  function RNG(seed) { this.seed(seed == null ? (Date.now() >>> 0) : seed); }
  RNG.prototype.seed = function (s) { this._s = s >>> 0; return this; };
  RNG.prototype.next = function () {        // float in [0,1)
    var t = (this._s += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  RNG.prototype.range = function (a, b) { return a + (b - a) * this.next(); };
  RNG.prototype.int = function (a, b) { return Math.floor(this.range(a, b + 1)); };
  RNG.prototype.pick = function (arr) { return arr[this.int(0, arr.length - 1)]; };
  RNG.prototype.chance = function (p) { return this.next() < p; };
  B.RNG = RNG;

  // ---- collision: circle vs axis-aligned rectangle -------------------------
  // Returns null if no overlap, otherwise the outward normal {nx,ny} and the
  // penetration depth. Reflecting `ball.vel` across the normal is the bounce.
  B.circleRect = function (cx, cy, r, rx, ry, rw, rh) {
    var nx = B.clamp(cx, rx, rx + rw);
    var ny = B.clamp(cy, ry, ry + rh);
    var dx = cx - nx, dy = cy - ny;
    var d2 = dx * dx + dy * dy;
    if (d2 > r * r) return null;
    var d = Math.sqrt(d2);
    if (d > 1e-6) return { nx: dx / d, ny: dy / d, depth: r - d };
    // center inside the rect: push out along the shallowest axis
    var left = cx - rx, right = rx + rw - cx, top = cy - ry, bot = ry + rh - cy;
    var m = Math.min(left, right, top, bot);
    if (m === left) return { nx: -1, ny: 0, depth: r + left };
    if (m === right) return { nx: 1, ny: 0, depth: r + right };
    if (m === top) return { nx: 0, ny: -1, depth: r + top };
    return { nx: 0, ny: 1, depth: r + bot };
  };

  // Reflect a velocity vector across a unit normal (with optional restitution).
  B.reflect = function (vx, vy, nx, ny, restitution) {
    var e = restitution == null ? 1 : restitution;
    var dot = vx * nx + vy * ny;
    return { vx: (vx - (1 + e) * dot * nx), vy: (vy - (1 + e) * dot * ny) };
  };

  B.version = "1.0.0";
})(window.Brick || (window.Brick = {}));

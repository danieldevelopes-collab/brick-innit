/* brick-innit — visual feel: render helpers, a particle field, screen shake,
 * and full-screen flashes. This is the "juice" layer every mode shares so a
 * broken brick feels the same satisfying way in all five games.
 */
(function (B) {
  "use strict";

  // rounded rectangle path (older canvases lack ctx.roundRect)
  B.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  // additive-ish glow text helper
  B.glowText = function (ctx, text, x, y, color, size, align) {
    ctx.save();
    ctx.font = "600 " + size + "px ui-monospace, 'SF Mono', Menlo, monospace";
    ctx.textAlign = align || "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = color; ctx.shadowBlur = 18;
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
  };

  // Particles are stored in a flat array, 10 values each:
  //   0:x 1:y 2:vx 3:vy 4:life 5:maxlife 6:size 7:r 8:g 9:b
  var STRIDE = 10;
  function ParticleField(max) {
    this.max = max || 700;
    this.p = [];
  }
  ParticleField.prototype.burst = function (x, y, color, opts) {
    opts = opts || {};
    var n = opts.count || 14;
    var spd = opts.speed || 180;
    var rgb = hexToRgb(color || "#ffffff");
    for (var i = 0; i < n; i++) {
      if (this.p.length / STRIDE >= this.max) break;
      var a = (opts.angle == null ? Math.random() * B.TAU : opts.angle + (Math.random() - 0.5) * (opts.spread || B.TAU));
      var s = spd * (0.3 + Math.random());
      this.p.push(x, y, Math.cos(a) * s, Math.sin(a) * s,
        0, (opts.life || 0.6) * (0.6 + Math.random() * 0.6),
        opts.size || 3, rgb.r, rgb.g, rgb.b);
    }
  };
  ParticleField.prototype.update = function (dt) {
    var p = this.p, drag = Math.pow(0.9, dt * 60), g = 240;
    for (var i = 0; i < p.length; i += STRIDE) {
      p[i + 4] += dt;
      if (p[i + 4] >= p[i + 5]) { p.splice(i, STRIDE); i -= STRIDE; continue; }
      p[i + 2] *= drag;
      p[i + 3] = p[i + 3] * drag + g * dt;
      p[i] += p[i + 2] * dt; p[i + 1] += p[i + 3] * dt;
    }
  };
  ParticleField.prototype.render = function (ctx) {
    var p = this.p;
    ctx.save();
    for (var i = 0; i < p.length; i += STRIDE) {
      var t = 1 - p[i + 4] / p[i + 5];
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = "rgb(" + p[i + 7] + "," + p[i + 8] + "," + p[i + 9] + ")";
      var s = p[i + 6] * t;
      ctx.fillRect(p[i] - s / 2, p[i + 1] - s / 2, s, s);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };
  ParticleField.prototype.clear = function () { this.p.length = 0; };
  B.ParticleField = ParticleField;

  function hexToRgb(hex) {
    hex = (hex || "#ffffff").replace("#", "");
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    var n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  B.hexToRgb = hexToRgb;

  // A small camera that can shake and flash, applied around a render call.
  function Camera() { this.shakeAmt = 0; this.flashColor = null; this.flashAmt = 0; }
  Camera.prototype.shake = function (a) { this.shakeAmt = Math.max(this.shakeAmt, a); };
  Camera.prototype.flash = function (c, a) { this.flashColor = c; this.flashAmt = a == null ? 0.6 : a; };
  Camera.prototype.begin = function (ctx) {
    ctx.save();
    if (this.shakeAmt > 0.1) {
      ctx.translate((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt);
    }
  };
  Camera.prototype.end = function (ctx, w, h) {
    ctx.restore();
    if (this.flashAmt > 0.01 && this.flashColor) {
      ctx.save(); ctx.globalAlpha = this.flashAmt; ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h); ctx.restore();
    }
  };
  Camera.prototype.update = function (dt) {
    this.shakeAmt *= Math.pow(0.001, dt);
    this.flashAmt *= Math.pow(0.0005, dt);
  };
  B.Camera = Camera;
})(window.Brick || (window.Brick = {}));

/* brick-innit — PRISM
 *
 * The rule it breaks: "the ball is a ball." Here the ball is light.
 *
 * You launch a PHOTON from the paddle. The photon carries a colour — and so
 * does its trail and glow. Every brick in the wall is one of four spectral
 * colours. When the photon strikes a brick the physics depends on whether the
 * colours agree:
 *
 *   SAME colour  → the brick SHATTERS. Score, a burst of that colour, a blip
 *                  pitched to the colour.
 *   DIFFERENT    → REFRACT. The brick survives and flashes; the photon ADOPTS
 *                  the brick's colour. You "tune" your beam by glancing off
 *                  mismatched bricks.
 *   PRISM brick  → SPLITS the photon: a second beam forks off at a small angle,
 *                  same colour, so one launch can clear two lanes. Prism bricks
 *                  shatter on contact.
 *
 * The strategic core: to break a target brick you must first tune the photon
 * to its colour by refracting off a neighbour. Win by clearing every colour
 * brick; lose when the light goes out.
 *
 * Built from the shared engine: BrickGrid, Ball, Paddle, collide, particles,
 * Synth, Camera.
 */
(function (B) {
  "use strict";

  var ACCENT = "#b692ff";
  var SPEED = 360;            // photon speed (kept constant through refraction)
  var MAX_PHOTONS = 8;        // cap, for readability
  var SPLIT_ANGLE = 0.3;      // radians each fork rotates from the original
  var FLASH_LIFE = 0.32;      // seconds a refracted brick stays highlighted

  // The spectrum. `midi` pitches the shatter note so each colour sings.
  var PALETTE = [
    { color: "#ff6b6b", midi: 60 },   // red
    { color: "#51e898", midi: 64 },   // green
    { color: "#4da6ff", midi: 67 },   // blue
    { color: "#ffd166", midi: 72 }    // amber
  ];
  function paletteFor(color) {
    for (var i = 0; i < PALETTE.length; i++) if (PALETTE[i].color === color) return PALETTE[i];
    return PALETTE[0];
  }

  function Prism(game) {
    this.game = game;
    this.grid = null;
    this.paddle = null;
    this.photons = [];        // live B.Ball photons
    this.armed = null;        // photon resting on the paddle, awaiting launch
    this.flashes = [];        // brief refract highlights: {c, r, t}
    this.t = 0;
  }

  Prism.prototype.setup = function () {
    var g = this.game;
    var cols = 14, gap = 4;
    var fieldW = Math.floor(g.W * 0.84);
    var cellW = Math.floor((fieldW - (cols - 1) * gap) / cols);
    var totalW = cols * cellW + (cols - 1) * gap;
    var rows = 9, cellH = 22;
    this.grid = new B.BrickGrid({
      cols: cols, rows: rows, x: Math.round((g.W - totalW) / 2),
      y: 64, cellW: cellW, cellH: cellH, gap: gap
    });

    this.paddle = new B.Paddle(g.W / 2, g.H - 34, 120, 14);
    this.paddle.color = ACCENT;

    this.photons = [];
    this.flashes = [];
    this.t = 0;
    this.seed();
    this.arm();        // place the first photon on the paddle
    g.setHelp("Move: mouse / ←→ · Launch: click / Space · tune your colour by glancing off mismatched bricks");
  };

  // Fill the wall with spectral bricks and sprinkle a few prisms.
  Prism.prototype.seed = function () {
    var g = this.game, grid = this.grid;
    for (var r = 0; r < grid.rows; r++) {
      for (var c = 0; c < grid.cols; c++) {
        if (g.rng.chance(0.12)) continue;            // a few gaps for routes
        var p = g.rng.pick(PALETTE);
        grid.set(c, r, { color: p.color, prism: g.rng.chance(0.06) });
      }
    }
    // Guarantee at least one prism so the split mechanic can show itself.
    var any = false;
    grid.forEach(function (cell) { if (cell.prism) any = true; });
    if (!any) {
      var cc = g.rng.int(0, grid.cols - 1), rr = g.rng.int(0, grid.rows - 1);
      var cell = grid.get(cc, rr);
      if (!cell) { cell = { color: g.rng.pick(PALETTE).color, prism: false }; grid.set(cc, rr, cell); }
      cell.prism = true;
    }
  };

  // Create a fresh photon resting on the paddle, tuned to a random colour.
  Prism.prototype.arm = function () {
    var g = this.game;
    var b = new B.Ball(this.paddle.x, this.paddle.y - 18, 7);
    b.color = g.rng.pick(PALETTE).color;
    b.maxTrail = 18;
    this.armed = b;
  };

  Prism.prototype.update = function (dt) {
    var g = this.game;
    this.t += dt;

    // fade refract flashes
    for (var f = this.flashes.length - 1; f >= 0; f--) {
      this.flashes[f].t -= dt;
      if (this.flashes[f].t <= 0) this.flashes.splice(f, 1);
    }

    // paddle follows pointer or keys
    var px = g.input.pointerActive ? g.input.x : null;
    if (g.input.axisX()) px = this.paddle.x + g.input.axisX() * 660 * dt;
    this.paddle.follow(px, dt, null);
    this.paddle.clampTo(0, g.W);

    // armed photon tracks the paddle until launched
    if (this.armed) {
      this.armed.x = this.paddle.x;
      this.armed.y = this.paddle.y - this.armed.r - 4;
      if (g.input.consumeLaunch()) {
        this.armed.launch(SPEED, -Math.PI / 2 + g.rng.range(-0.22, 0.22));
        this.photons.push(this.armed);
        this.armed = null;
        g.synth.tone(520, 0.07, { type: "triangle", gain: 0.25, glide: 760 });
      }
    }

    // advance each live photon
    var spawned = [];        // forks created this frame (folded in afterwards)
    for (var i = this.photons.length - 1; i >= 0; i--) {
      var b = this.photons[i];
      b.integrate(dt);

      // walls (left / right / top)
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
      if (b.x > g.W - b.r) { b.x = g.W - b.r; b.vx = -Math.abs(b.vx); }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }

      // paddle bounce
      var pr = this.paddle.rect();
      if (b.vy > 0 && B.circleRect(b.x, b.y, b.r, pr.x, pr.y, pr.w, pr.h)) {
        this.paddle.bounce(b);
        g.synth.blip(440, 0.04);
      }

      // brick interaction (collide bounces the photon for us)
      var hit = this.grid.collide(b);
      if (hit) this.onBrickHit(b, hit, spawned);

      // photon fell below the floor → it is gone
      if (b.y - b.r > g.H) this.photons.splice(i, 1);
    }

    // fold in any forks, respecting the cap
    for (var s = 0; s < spawned.length && this.photons.length < MAX_PHOTONS; s++) {
      this.photons.push(spawned[s]);
    }

    // win check
    if (this.grid.count() === 0) { g.win("The spectrum is clean."); return; }

    // no light left in play → spend a ball and re-arm, or go dark
    if (this.photons.length === 0 && !this.armed) {
      if (g.lives > 1) {
        g.loseLife();
        g.toast("Photon lost");
        this.arm();
      } else {
        g.loseLife();
        g.synth.lose();
        g.lose("The light went out.");
      }
    }
  };

  // Resolve a photon striking brick {c,r,cell,nx,ny}. `spawned` collects forks.
  Prism.prototype.onBrickHit = function (b, hit, spawned) {
    var g = this.game, cell = hit.cell;
    var rect = this.grid.rectFor(hit.c, hit.r);
    var cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;

    if (cell.prism) {
      // SPLIT: shatter the prism and fork the beam.
      this.grid.set(hit.c, hit.r, null);
      g.particles.burst(cx, cy, "#ffffff", { count: 16, speed: 220, life: 0.5 });
      g.particles.burst(cx, cy, b.color, { count: 12, speed: 160, life: 0.6 });
      g.synth.tone(880, 0.10, { type: "triangle", gain: 0.3, glide: 1320 });
      g.camera.shake(3); g.camera.flash("#ffffff", 0.16);
      g.addScore(15);

      // fork a second beam at +SPLIT_ANGLE; the original rotates -SPLIT_ANGLE
      if (this.photons.length + spawned.length < MAX_PHOTONS) {
        var ang = Math.atan2(b.vy, b.vx);
        var spd = b.speed() || SPEED;
        var fork = new B.Ball(b.x, b.y, b.r);
        fork.color = b.color;
        fork.maxTrail = b.maxTrail;
        fork.launch(spd, ang + SPLIT_ANGLE);
        b.vx = Math.cos(ang - SPLIT_ANGLE) * spd;
        b.vy = Math.sin(ang - SPLIT_ANGLE) * spd;
        spawned.push(fork);
      }
      b.setSpeed(SPEED);
      return;
    }

    if (cell.color === b.color) {
      // SAME colour → shatter.
      this.grid.set(hit.c, hit.r, null);
      var pal = paletteFor(cell.color);
      g.particles.burst(cx, cy, cell.color, { count: 14, speed: 190, life: 0.55 });
      g.synth.note(pal.midi, 0.16, { type: "triangle", gain: 0.32 });
      g.addScore(10); g.camera.shake(2);
    } else {
      // DIFFERENT colour → refract: tune the photon; the brick survives & flashes.
      b.color = cell.color;
      this.flashes.push({ c: hit.c, r: hit.r, t: FLASH_LIFE });
      g.particles.burst(b.x, b.y, cell.color, { count: 6, speed: 120, life: 0.4 });
      g.synth.blip(paletteFor(cell.color).midi * 6, 0.05);
    }
    b.setSpeed(SPEED);     // refraction / shatter never changes the beam's pace
  };

  // brightness (0..1) of a refract flash on cell c,r — or 0
  Prism.prototype.flashAt = function (c, r) {
    for (var i = 0; i < this.flashes.length; i++) {
      var f = this.flashes[i];
      if (f.c === c && f.r === r) return B.clamp(f.t / FLASH_LIFE, 0, 1);
    }
    return 0;
  };

  Prism.prototype.render = function (ctx) {
    var g = this.game, grid = this.grid, self = this, now = this.t;

    grid.render(ctx, function (c2, cell, rect, col, row) {
      var color = cell.color;
      var flash = self.flashAt(col, row);

      c2.save();
      c2.shadowColor = color;
      c2.shadowBlur = 8 + flash * 16 + (cell.prism ? 6 : 0);
      B.roundRect(c2, rect.x, rect.y, rect.w, rect.h, 4);
      c2.fillStyle = flash > 0.04 ? mix(color, "#ffffff", flash) : color;
      c2.globalAlpha = 0.9;
      c2.fill();

      if (cell.prism) {
        // a white facet so prisms read as special
        c2.globalAlpha = 0.85 + 0.15 * Math.sin(now * 6);
        c2.fillStyle = "#ffffff";
        var mx = rect.x + rect.w / 2, my = rect.y + rect.h / 2;
        var d = Math.min(rect.w, rect.h) * 0.26;
        c2.beginPath();
        c2.moveTo(mx, my - d); c2.lineTo(mx + d, my);
        c2.lineTo(mx, my + d); c2.lineTo(mx - d, my);
        c2.closePath(); c2.fill();
      }
      c2.restore();
    });

    // HUD
    var totalW = grid.cols * (grid.cellW + grid.gap) - grid.gap;
    B.glowText(ctx, "SPECTRUM " + grid.count(), grid.x + totalW, 40, ACCENT, 14, "right");
    B.glowText(ctx, "tune by glancing off mismatched bricks", grid.x, 40, g.theme.dim, 12, "left");

    this.paddle.render(ctx);

    // the armed photon glows on the paddle as a "loaded colour" cue
    if (this.armed) this.armed.render(ctx);
    for (var i = 0; i < this.photons.length; i++) this.photons[i].render(ctx);
  };

  function mix(a, b, t) {
    var A = B.hexToRgb(a), C = B.hexToRgb(b);
    return "rgb(" + Math.round(B.lerp(A.r, C.r, t)) + "," +
      Math.round(B.lerp(A.g, C.g, t)) + "," + Math.round(B.lerp(A.b, C.b, t)) + ")";
  }

  B.registerMode({
    id: "prism", title: "Prism", rule: "the ball is light",
    tagline: "Your ball is a photon. Tune its colour by refracting, then shatter the wall.",
    help: "Move: mouse / ←→ · Launch: click / Space · tune your colour by glancing off mismatched bricks",
    accent: ACCENT,
    create: function (game) { return new Prism(game); }
  });
})(window.Brick || (window.Brick = {}));

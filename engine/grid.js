/* brick-innit — BrickGrid: a reusable grid of bricks.
 *
 * A cell is any object the mode likes (commonly {hp, color}); `null` means
 * empty. The grid knows where each cell lives on screen, how to test a ball
 * against the wall, and how to draw itself — but it is deliberately agnostic
 * about *why* a cell exists, so Lifebreaker (cells governed by Conway's rules)
 * and Pulse (cells that only break on the beat) can share exactly this code.
 */
(function (B) {
  "use strict";

  function BrickGrid(opts) {
    opts = opts || {};
    this.cols = opts.cols || 12;
    this.rows = opts.rows || 10;
    this.x = opts.x || 0;
    this.y = opts.y || 0;
    this.cellW = opts.cellW || 48;
    this.cellH = opts.cellH || 22;
    this.gap = opts.gap == null ? 4 : opts.gap;
    this.cells = [];
    for (var r = 0; r < this.rows; r++) {
      var row = [];
      for (var c = 0; c < this.cols; c++) row.push(null);
      this.cells.push(row);
    }
  }
  BrickGrid.prototype.inBounds = function (c, r) {
    return c >= 0 && c < this.cols && r >= 0 && r < this.rows;
  };
  BrickGrid.prototype.get = function (c, r) {
    return this.inBounds(c, r) ? this.cells[r][c] : null;
  };
  BrickGrid.prototype.set = function (c, r, cell) {
    if (this.inBounds(c, r)) this.cells[r][c] = cell || null;
    return cell;
  };
  BrickGrid.prototype.rectFor = function (c, r) {
    return {
      x: this.x + c * (this.cellW + this.gap),
      y: this.y + r * (this.cellH + this.gap),
      w: this.cellW, h: this.cellH
    };
  };
  BrickGrid.prototype.count = function () {
    var n = 0;
    for (var r = 0; r < this.rows; r++)
      for (var c = 0; c < this.cols; c++) if (this.cells[r][c]) n++;
    return n;
  };
  BrickGrid.prototype.forEach = function (fn) {
    for (var r = 0; r < this.rows; r++)
      for (var c = 0; c < this.cols; c++)
        if (this.cells[r][c]) fn(this.cells[r][c], c, r);
  };
  BrickGrid.prototype.colRowAt = function (px, py) {
    var c = Math.floor((px - this.x) / (this.cellW + this.gap));
    var r = Math.floor((py - this.y) / (this.cellH + this.gap));
    return { c: c, r: r };
  };

  // Bounce `ball` off the nearest overlapping live cell. Returns the hit
  // {c,r,cell,nx,ny} (cell NOT removed — the caller decides what a hit means)
  // or null. Only scans the cells under the ball's bounding box.
  BrickGrid.prototype.collide = function (ball) {
    var step = { c: this.cellW + this.gap, r: this.cellH + this.gap };
    var c0 = Math.floor((ball.x - ball.r - this.x) / step.c) - 1;
    var c1 = Math.floor((ball.x + ball.r - this.x) / step.c) + 1;
    var r0 = Math.floor((ball.y - ball.r - this.y) / step.r) - 1;
    var r1 = Math.floor((ball.y + ball.r - this.y) / step.r) + 1;
    var best = null;
    for (var r = r0; r <= r1; r++) {
      for (var c = c0; c <= c1; c++) {
        if (!this.inBounds(c, r) || !this.cells[r][c]) continue;
        var rect = this.rectFor(c, r);
        var hit = B.circleRect(ball.x, ball.y, ball.r, rect.x, rect.y, rect.w, rect.h);
        if (hit && (!best || hit.depth > best.hit.depth)) {
          best = { c: c, r: r, cell: this.cells[r][c], hit: hit };
        }
      }
    }
    if (!best) return null;
    var ref = B.reflect(ball.vx, ball.vy, best.hit.nx, best.hit.ny, 1);
    ball.vx = ref.vx; ball.vy = ref.vy;
    ball.x += best.hit.nx * best.hit.depth;
    ball.y += best.hit.ny * best.hit.depth;
    return { c: best.c, r: best.r, cell: best.cell, nx: best.hit.nx, ny: best.hit.ny };
  };

  // Default renderer; pass a drawCell(ctx, cell, rect, c, r) to customise.
  BrickGrid.prototype.render = function (ctx, drawCell) {
    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        var cell = this.cells[r][c];
        if (!cell) continue;
        var rect = this.rectFor(c, r);
        if (drawCell) { drawCell(ctx, cell, rect, c, r); continue; }
        var col = cell.color || "#6ea8fe";
        ctx.save();
        ctx.shadowColor = col; ctx.shadowBlur = 8;
        B.roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 4);
        ctx.fillStyle = col; ctx.fill();
        ctx.restore();
      }
    }
  };
  B.BrickGrid = BrickGrid;
})(window.Brick || (window.Brick = {}));

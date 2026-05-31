/* brick-innit — unified input: mouse, touch, keyboard.
 *
 * Normalises pointer position into canvas coordinates and exposes a tiny,
 * polled interface (x, y, down, left, right, consumeLaunch) so modes never
 * touch a DOM event. One launch action is shared by click, tap and Space.
 */
(function (B) {
  "use strict";

  function Input(canvas) {
    this.canvas = canvas;
    this.x = canvas.width / 2; this.y = canvas.height / 2;
    this.down = false; this.pointerActive = false;
    this.left = false; this.right = false; this.up = false; this.down_ = false;
    this._launch = false;       // edge-triggered, cleared by consumeLaunch()
    this._pause = false;
    var self = this;

    function pos(e) {
      var rect = canvas.getBoundingClientRect();
      var src = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      self.x = (src.clientX - rect.left) / rect.width * canvas.width;
      self.y = (src.clientY - rect.top) / rect.height * canvas.height;
      self.pointerActive = true;
    }
    canvas.addEventListener("mousemove", pos);
    canvas.addEventListener("mousedown", function (e) { pos(e); self.down = true; self._launch = true; });
    window.addEventListener("mouseup", function () { self.down = false; });
    canvas.addEventListener("touchstart", function (e) { pos(e); self.down = true; self._launch = true; e.preventDefault(); }, { passive: false });
    canvas.addEventListener("touchmove", function (e) { pos(e); e.preventDefault(); }, { passive: false });
    window.addEventListener("touchend", function () { self.down = false; });

    window.addEventListener("keydown", function (e) {
      switch (e.key) {
        case "ArrowLeft": case "a": case "A": self.left = true; break;
        case "ArrowRight": case "d": case "D": self.right = true; break;
        case "ArrowUp": case "w": case "W": self.up = true; break;
        case "ArrowDown": case "s": case "S": self.down_ = true; break;
        case " ": case "Enter": self._launch = true; e.preventDefault(); break;
        case "p": case "P": case "Escape": self._pause = true; break;
      }
    });
    window.addEventListener("keyup", function (e) {
      switch (e.key) {
        case "ArrowLeft": case "a": case "A": self.left = false; break;
        case "ArrowRight": case "d": case "D": self.right = false; break;
        case "ArrowUp": case "w": case "W": self.up = false; break;
        case "ArrowDown": case "s": case "S": self.down_ = false; break;
      }
    });
  }
  Input.prototype.consumeLaunch = function () {
    var v = this._launch; this._launch = false; return v;
  };
  Input.prototype.consumePause = function () {
    var v = this._pause; this._pause = false; return v;
  };
  // keyboard horizontal axis (-1..1), for modes that prefer keys over pointer
  Input.prototype.axisX = function () {
    return (this.right ? 1 : 0) - (this.left ? 1 : 0);
  };
  B.Input = Input;
})(window.Brick || (window.Brick = {}));

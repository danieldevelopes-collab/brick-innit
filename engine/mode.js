/* brick-innit — the mode registry.
 *
 * Each of the five games registers itself with a small descriptor and a
 * factory. The shell (main.js) reads this list to build the menu and to spin
 * a mode up on demand. This is the seam that lets five completely different
 * games share one engine: implement setup/update/render, get Ball, Paddle,
 * BrickGrid, collide, ParticleField, Synth, RNG and the juice layer for free.
 *
 * A mode descriptor:
 *   {
 *     id:      "lifebreaker",            // unique slug
 *     title:   "Lifebreaker",
 *     tagline: "The wall is alive.",     // one line for the menu card
 *     rule:    "Conway's Game of Life",  // what genre rule it breaks
 *     help:    "Move: mouse / ←→ · Launch: click / Space",
 *     accent:  "#39d98a",                // theme colour
 *     create(game) { return modeInstance; }
 *   }
 *
 * A mode instance:
 *   setup()            build a fresh round
 *   update(dt)         advance the simulation (dt seconds, fixed step)
 *   render(ctx)        draw the field + ball(s); the shell draws the HUD
 *   onResize(W, H)?    optional
 *   teardown()?        optional cleanup
 */
(function (B) {
  "use strict";
  B.modes = [];
  B.registerMode = function (def) {
    if (!def || !def.id || typeof def.create !== "function") {
      throw new Error("registerMode: need {id, create}");
    }
    B.modes.push(def);
    return def;
  };
  B.getMode = function (id) {
    for (var i = 0; i < B.modes.length; i++) if (B.modes[i].id === id) return B.modes[i];
    return null;
  };
})(window.Brick || (window.Brick = {}));

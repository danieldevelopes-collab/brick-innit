# brick-innit

> One engine. **Five** brick-breakers — and each one breaks a rule the genre
> spent fifty years assuming you couldn't. The wall comes alive. The ball turns
> to light. Gravity bends every shot. You take a single planned shot. You can
> only break a brick *on the beat*.

**By Daniel Bratcher · [@danieldevelopes-collab](https://github.com/danieldevelopes-collab)**
· MIT licensed · vanilla HTML + JavaScript · no build step · 100% offline

![The brick-innit menu — five mode cards, each in its own accent colour](docs/menu.png)

**Play it:** just open `index.html` in any browser. No install, no server, no
build. (Or serve the folder with `python3 -m http.server` and visit the URL.)

---

## The idea

The brick-breaker is one of gaming's oldest forms — **Breakout**, 1976 — and in
half a century of sequels and clones the genre has tried almost everything:
power-ups, physics balls, force fields, RPG wrappers, idle mechanics, ball
swarms, boss fights. (I surveyed ~100 of them to be sure.) But underneath every
single one, the same assumptions held: *the wall is a passive obstacle, the ball
is a ball, it travels in straight lines, it's about reflexes, and timing doesn't
matter.*

brick-innit is five games, each built to **break one of those assumptions** —
all sharing a single reusable engine. The whole point is the contrast: one set
of components (`Ball`, `Paddle`, `BrickGrid`, collision, particles, a Web-Audio
`Synth`) composed five completely different ways.

---

## The five games

### 🟢 Lifebreaker — *the wall is alive*
The bricks are **Conway's Game of Life**. Every few seconds the whole wall
evolves a generation: lonely bricks die, crowded bricks die, and empty cells
with exactly three neighbours are **born**. The wall heals, pulses, forms
gliders that drift toward you, and grows downward. Your ball is the only thing
that can perturb it faster than it regrows. **Win by driving it to extinction.**

### 🟣 Prism — *the ball is light*
The ball is a **photon** that carries a colour. It only shatters bricks of its
own colour; striking a *different* colour **refracts** the beam and re-tints it.
So you "tune" your light by glancing off the wall until it matches your target —
and prism bricks **split** the photon into two. Clear the spectrum.

### 🟡 One Shot — *it's not about reflexes*
No paddle. A sealed arena. You **aim one shot**, and a dotted line **predicts
the ricochet** because the physics is perfectly deterministic. Fire, and a
single ball tears around the room elastically, smashing everything in its
planned path. **Clear the board in as few shots as you can** — it's billiards,
not reflexes.

### 🔵 Gravity — *the ball goes straight*
A **star** sits in the arena and pulls on the ball every frame (a softened
inverse-square law). Bricks ride in **orbital rings**. Straight launches bend
into arcs; you **slingshot** around the star to reach the far side — and the
star will happily swallow a careless ball. Demolish the rings.

### 🔴 Pulse — *timing doesn't matter*
A **108-BPM metronome** runs the wall. Bricks are armoured: a hit only shatters
them **on the beat** (±0.1 s). Off-beat hits just bounce. On-beat breaks chain a
**combo** and walk up a pentatonic scale, so clearing the board **composes a
rising melody.** It's a rhythm game wearing a brick-breaker's coat.

---

## How it's built — one engine, five games

Plain classic-script JavaScript on a `window.Brick` namespace (so it runs from a
`file://` double-click, no modules, no bundler). The reusable engine:

```
engine/core.js      Vec, seedable RNG, math, circle-vs-rect collision + reflection
engine/entities.js  Ball (trail, launch, integrate), Paddle (angle-curved bounce)
engine/grid.js      BrickGrid — a grid of arbitrary cells with hit-testing
engine/fx.js        ParticleField, screen-shake/flash Camera, glow/roundRect helpers
engine/synth.js     a tiny Web-Audio Synth — every sound is generated live, no files
engine/input.js     unified mouse / touch / keyboard
engine/mode.js      the mode registry (the seam the five games plug into)
main.js             the shell: menu, fixed-timestep loop, HUD, win/lose, theming
modes/*.js          the five games — each ~one file, each composes the engine differently
```

A **mode** implements `setup() / update(dt) / render(ctx)` and registers itself.
It receives one `game` context — the shared services (input, particles, synth,
rng, camera, theme) and round services (score, lives, win/lose, toast) — and
builds whatever it likes from the component classes. That single seam is why
five wildly different games share ~600 lines of engine.

A headless harness (`node test/smoke.js`) loads the engine + all five modes with
a stubbed canvas and runs each through `setup()` + 600 physics steps + a render,
catching the integration bugs that matter when five games share one engine.

---

## A short history & the gap it found

- **1970 — the Game of Life.** Mathematician **John Horton Conway** devised his
  cellular automaton; **Martin Gardner** made it famous in *Scientific American*.
  It stands on earlier cellular-automata work by **John von Neumann** and
  **Stanisław Ulam**. Lifebreaker is a love letter to it.
- **1976 — Breakout.** Conceived at **Atari** by **Nolan Bushnell** and **Steve
  Bristow**; the prototype was famously engineered by **Steve Wozniak**, with
  **Steve Jobs** as the in-house contact. The entire genre descends from it.
- **1986 — Arkanoid.** **Taito** added the power-ups, the Vaus, and boss DOH that
  define what most people picture as a brick-breaker.
- The genre then explored physics (BreakQuest, Shatter), descent (Holedown),
  idle (Idle Breakout), ball-swarms (Swipe Brick Breaker) and much more — but
  always with a *passive* wall and a *ballistic* ball. brick-innit takes the five
  assumptions nobody questioned and questions them.

---

## Credits & acknowledgements

This project stands on a lot of other people's ideas. Where a name or date is
imperfect, corrections are genuinely welcome — these are sincere thanks.

- **John Horton Conway** — the Game of Life (1970), the soul of *Lifebreaker*;
  and **von Neumann** & **Ulam** for cellular automata before it.
- **Nolan Bushnell, Steve Bristow, Steve Wozniak & Steve Jobs** — *Breakout*
  (Atari, 1976), the origin of everything here.
- **Taito** — *Arkanoid* (1986), the template the whole genre still copies.
- **Sir Isaac Newton** — the law of gravitation behind *Gravity*; with a nod to
  **Atari's Gravitar** (1982) for putting a star in an arcade game.
- The **rhythm-game tradition** (PaRappa, Rez, and Shatter's adaptive score)
  behind *Pulse*; and the **trick-shot / billiards** lineage behind *One Shot*.
- **Brendan Eich** — JavaScript (1995), the entire language this is written in.
- The **HTML5 Canvas** (originated at Apple/WebKit, standardised by the WHATWG —
  **Ian Hickson** et al.) and the **Web Audio API** (originated by **Chris
  Rogers**, standardised at the W3C) — the two browser technologies that let a
  zero-dependency text file become a game on every operating system.

---

## Honesty

- **Everything is real and playable.** Five working modes share one engine; the
  shared-engine claim is literal, not marketing.
- **100% offline.** No network, no analytics, no external assets — every sound is
  synthesised live with the Web Audio API; the only "asset" is an inline SVG icon.
- **Runs identically on macOS, Linux, and Windows** because it's a web page with
  no platform-specific code.
- **What it is *not* (yet):** there are no save files, online leaderboards, or
  hand-authored level campaigns — each mode generates its own field. *Gravity*
  uses a deliberately *softened* inverse-square law (clamped radius, capped
  speed) for stable, fun play rather than literal astrophysics.
- **Verification:** `node test/smoke.js` loads the engine and all five modes and
  runs each through setup + 600 physics steps + a render with no errors. The fun,
  of course, you verify by playing it.

---

## License

[MIT](LICENSE) © 2026 Daniel Bratcher (danieldevelopes-collab).

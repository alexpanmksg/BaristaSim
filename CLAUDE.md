# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install        # once
npm run dev        # Vite dev server (the .claude/launch.json "baristasim" config runs it on port 5173)
npm run build      # production build into dist/
npm run preview    # serve the built dist/
```

There are no tests, linter, or type checker. Verify changes by running the dev server and interacting with the scene. `window.__barista` exposes `{ scene, camera, controls, machine, grinder, cup, state }` for inspecting or driving the scene from the browser console.

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml` (`npm ci && npm run build`, uploads `dist/`). `vite.config.js` uses `base: './'` so the build works under the `/BaristaSim/` sub-path; keep asset paths relative.

## Architecture

A single-page Three.js scene (plain ES modules, no framework, no TypeScript). `index.html` holds the HUD markup and CSS; everything else is in `src/`.

**Units and coordinates:** world units are meters. Y is up, +Z faces the camera. `COUNTER_TOP` (0.9, from `models/counter.js`) is the counter surface height; equipment groups are placed with their origin on it.

**Model factories (`src/models/*.js`)** build procedural geometry only (no loaded assets) and return a handle object, not just a mesh:
- `createEspressoMachine()` → `{ group, parts, trayTop, groupZ, setPanelColor }`. `parts` holds animatable pieces and local-space anchor points (`spouts`, `steamTip`, `waterTip`, `setLever`, `setGauge`, `brewLight`, knobs).
- `createGrinder()` → `{ group, parts }` (shell, lid, mound, stream, `chuteBottom`, ...).
- `createCup()` → `{ group, saucer, setFill, setArt, fill, milk }`. Cup and saucer are separate scene objects.
- `createPitcher()` → `{ group, body, surface, spoutLocal, setMilk, milk }`. `group.rotation.y` is yaw; `body.rotation.z` is the pour tilt.
- Shared materials and `shadowAll()` live in `src/materials.js`. Fill/foam heights are exported constants (`CUP_FILL_MIN/MAX`, `SAUCER_SEAT`, `MILK_COLD/FOAMED`).

Anchor points returned in a model's local space must be converted with `group.localToWorld(v.clone())` before use in world space (`machineLocalToWorld` in `main.js`).

**Interaction (`src/interaction.js`):** clickability is declared by tagging meshes with `userData.action` (e.g. `'grinder'`, `'lever'`, `'steam'`, `'water'`, `'cup'`, `'pitcher'`, `'machine'`). On setup it clones the materials of tagged meshes so hover highlighting (emissive tint) affects only that object; self-lit materials (non-zero base emissive) are left alone. Raycasting stops at the first untagged mesh in front, so decorative meshes block clicks. Meshes that should never block (streams, steam sprites) set `raycast = () => {}`. A click is ignored if the pointer moved > 5 px (so orbit drags don't fire). New actions must also be added to the `isClickable` list in `main.js`. Because materials are cloned at setup, tag meshes before `setupInteraction` runs.

**Simulation (`src/main.js`):** a single `state` object drives a one-action-at-a-time state machine.
- `startAction(action)` validates preconditions (dosed, cup position, milk state, ...), sets `state.busy` and resets `state.t`, and writes HUD text via `say()`.
- `updateSim(dt)` runs the active `busy` branch as a time-scripted animation, then clears `busy` and sets the next status message. Each branch hard-codes its own durations.
- The workflow: grind → pull shot (lever) → optionally steam milk (pitcher to wand, steam knob to start/stop, temperature feedback) → pour latte art → click cup to serve / return a fresh cup.
- Pitcher motion uses `makeRoute`/`followRoute`: a waypoint path that moves out in front of the group, up over the portafilter handle to `ROUTE_Y`, across, then down, staying upright until the final leg. `pourPose(tilt)` pivots the pitcher about its spout over the cup while keeping the base above the drip tray. Any new pitcher movement should go through these to avoid clipping through the machine.
- Liquid streams (coffee, milk, water, grounds) are unit-height cylinders scaled in Y each frame to span from a source point to the current liquid surface.
- Steam is a pooled set of 120 sprites (`emitSteam` / `updateSteam`).

The frame loop clamps `dt` to 50 ms, updates sim, steam and the "Reset view" camera fly-to, then renders. The home camera position is pulled back on narrow/portrait screens (`updateHomePos`).

## Conventions

Equipment is modelled after real products (Rocket Appartamento TCA espresso machine, Varia VS3 grinder). Geometry changes aim for realistic proportions, with comments explaining clearances (e.g. why a route height or pour offset is what it is).

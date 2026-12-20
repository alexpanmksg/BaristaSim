# BaristaSim

An interactive 3D coffee bar in the browser, built with [Three.js](https://threejs.org/) and [Vite](https://vite.dev/). Orbit around a home espresso setup and make a drink step by step: grind, pull a shot, steam milk, pour latte art and serve.

**Live demo:** https://alexpanmksg.github.io/BaristaSim/

## How to play

| Step | Click |
| --- | --- |
| Grind an 18 g dose | the grinder |
| Pull a shot | the group lever (or the machine body) |
| Move the milk pitcher under the steam wand | the pitcher |
| Start / stop steaming (aim for 55–65 °C) | the left (steam) knob |
| Pour the milk | the pitcher, once a shot is in the cup |
| Serve, or bring a fresh cup back | the cup |

The right knob runs hot water, and clicking the steam knob with no pitcher purges the wand. The status line in the top-left tells you what to do next.

**Camera:** drag to orbit, scroll to zoom, right-drag to pan. **Reset view** flies the camera back home; **Panels** switches the machine's side panels between white and copper.

## Running locally

Requires Node.js 20 or later.

```bash
npm install
npm run dev       # start the dev server at http://localhost:5173
npm run build     # build the static site into dist/
npm run preview   # serve the build locally
```

## Project layout

```
index.html              HUD markup and styles
src/main.js             renderer, camera, scene setup, drink-making state machine, frame loop
src/interaction.js      hover highlighting and click picking
src/lighting.js         lights and environment
src/materials.js        shared materials
src/models/             procedural models: espresso machine, grinder, cup, pitcher, counter
```

All geometry is built in code; there are no external model or texture files.

## Deployment

Every push to `main` builds the site and publishes it to GitHub Pages using `.github/workflows/deploy.yml`.

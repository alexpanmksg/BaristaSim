import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { setupLighting } from './lighting.js';
import { createCounter, COUNTER_TOP } from './models/counter.js';
import { createEspressoMachine } from './models/espressoMachine.js';
import { createGrinder } from './models/grinder.js';
import { createCup, CUP_FILL_MIN, CUP_FILL_MAX, SAUCER_SEAT } from './models/cup.js';
import { createPitcher, MILK_COLD, MILK_FOAMED } from './models/pitcher.js';
import { setupInteraction } from './interaction.js';

// ---------- Renderer / scene / camera
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1512);
scene.fog = new THREE.Fog(0x1b1512, 4, 9);

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.01, 30);
const BASE_HOME_POS = new THREE.Vector3(0.5, 1.3, 0.95);
const HOME_TARGET = new THREE.Vector3(0.08, 1.06, 0.02);
const HOME_POS = new THREE.Vector3();
// Pull the camera back on narrow (portrait) screens so both machines fit
function updateHomePos() {
  const aspect = window.innerWidth / window.innerHeight;
  const k = aspect < 1.3 ? Math.min(2.6, 1.3 / aspect) : 1;
  HOME_POS.copy(BASE_HOME_POS).sub(HOME_TARGET).multiplyScalar(k).add(HOME_TARGET);
}
updateHomePos();
camera.position.copy(HOME_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.22;
controls.maxDistance = 3;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minAzimuthAngle = -1.05; // keep the camera in front of the back wall
controls.maxAzimuthAngle = 1.05;
controls.update();

setupLighting(scene, renderer);
scene.add(createCounter());

// ---------- Equipment
const machine = createEspressoMachine();
machine.group.position.set(0, COUNTER_TOP, -0.06);
scene.add(machine.group);

const grinder = createGrinder();
grinder.group.position.set(0.34, COUNTER_TOP, -0.03);
grinder.group.rotation.y = -0.25;
scene.add(grinder.group);

const cup = createCup();
const cupAtMachine = new THREE.Vector3(0, COUNTER_TOP + machine.trayTop, -0.06 + machine.groupZ);
// The saucer waits on the counter; the cup alone goes on the drip tray and lands on the saucer when served.
const saucerSpot = new THREE.Vector3(-0.27, COUNTER_TOP, 0.16);
const cupAtServe = saucerSpot.clone().add(new THREE.Vector3(0, SAUCER_SEAT, 0));
cup.group.position.copy(cupAtMachine);
cup.group.traverse((o) => { o.userData.action = 'cup'; });
scene.add(cup.group);
cup.saucer.position.copy(saucerSpot);
cup.saucer.traverse((o) => { o.userData.action = 'cup'; });
scene.add(cup.saucer);

// Milk pitcher: rests on the counter between the machine and the grinder
machine.group.updateMatrixWorld(true);
const pitcher = createPitcher();
scene.add(pitcher.group);
const AX_Y = new THREE.Vector3(0, 1, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);
const PITCHER_REST = { pos: new THREE.Vector3(0.215, COUNTER_TOP, 0.15), yaw: Math.PI - 0.5, tilt: 0 }; // handle toward the front-right
// Held under the steam wand, spout toward the cup, wand tip in the milk
const pitcherWandPose = () => ({
  pos: machine.group.localToWorld(new THREE.Vector3(-0.11, machine.trayTop + 0.004, 0.18)),
  yaw: 0,
  tilt: 0,
});
// Pouring: the pitcher pivots about its spout, which hangs over the cup
const POUR_YAW = 2.55; // approach from the front-right, well clear of the portafilter handle
const PITCHER_BASE_R = 0.037; // radius of the pitcher's base rim
function pourPose(tilt) {
  const off = pitcher.spoutLocal.clone().applyAxisAngle(AX_Z, tilt).applyAxisAngle(AX_Y, POUR_YAW);
  // Spout height above the cup's base: start high and come down as the pitcher tips,
  // never closer than 1.3 cm over the rim, and never letting the tilted base dip into the
  // surface the cup stands on (the drip tray reaches out under the pour).
  const keepBaseUp = 0.005 + off.y - PITCHER_BASE_R * Math.sin(tilt);
  const target = cup.group.position.clone().add(new THREE.Vector3(0, Math.max(0.065, keepBaseUp), 0.022));
  return { pos: target.sub(off), yaw: POUR_YAW, tilt };
}
function applyPose(pose) {
  pitcher.group.position.copy(pose.pos);
  pitcher.group.rotation.y = pose.yaw;
  pitcher.body.rotation.z = pose.tilt;
}
function currentPose() {
  return { pos: pitcher.group.position.clone(), yaw: pitcher.group.rotation.y, tilt: pitcher.body.rotation.z };
}
// Collision-free route between two pitcher poses: ease out in front of the group,
// rise above the portafilter handle and collar, cross over, then come down and in.
const ROUTE_Z = machine.group.localToWorld(new THREE.Vector3(0, 0, machine.groupZ + 0.115)).z; // in front of the collar
const ROUTE_Y = COUNTER_TOP + 0.235; // pitcher base clears the handle and collar
function makeRoute(from, to) {
  const out = (p, tilt) => ({ pos: new THREE.Vector3(p.pos.x, p.pos.y + 0.012, Math.max(p.pos.z, ROUTE_Z)), yaw: p.yaw, tilt });
  const high = (p) => ({ pos: new THREE.Vector3(p.pos.x, ROUTE_Y, Math.max(p.pos.z, ROUTE_Z)), yaw: p.yaw, tilt: 0 });
  // Stay upright until the last leg, so a tilted rim never swings over the handle
  const pts = [from, out(from, 0), high(from), high(to), out(to, 0), to];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i].pos.distanceTo(pts[i - 1].pos) + 0.03 * Math.abs(pts[i].yaw - pts[i - 1].yaw);
    cum.push(cum[i - 1] + Math.max(d, 1e-4));
  }
  return { pts, cum };
}
function followRoute(route, k) {
  const { pts, cum } = route;
  const s = ease(Math.min(1, Math.max(0, k))) * cum[cum.length - 1];
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i];
  const e = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
  applyPose({
    pos: a.pos.clone().lerp(b.pos, e),
    yaw: THREE.MathUtils.lerp(a.yaw, b.yaw, e),
    tilt: THREE.MathUtils.lerp(a.tilt, b.tilt, e),
  });
}
applyPose(PITCHER_REST);

const milkStream = new THREE.Mesh(
  new THREE.CylinderGeometry(0.0022, 0.0028, 1, 10, 1, true),
  new THREE.MeshStandardMaterial({ color: 0xf6efe4, roughness: 0.4 }),
);
milkStream.visible = false;
milkStream.raycast = () => {};
scene.add(milkStream);

// Coffee streams from the two portafilter spouts
const streamMat = new THREE.MeshStandardMaterial({ color: 0x4a2612, roughness: 0.2, transparent: true, opacity: 0.92 });
const streams = machine.parts.spouts.map((local) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0016, 1, 8, 1, true), streamMat);
  m.userData.local = local;
  m.visible = false;
  m.raycast = () => {};
  scene.add(m);
  return m;
});

// Hot water stream from the right wand
const waterStream = new THREE.Mesh(
  new THREE.CylinderGeometry(0.0018, 0.0022, 1, 8, 1, true),
  new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, transmission: 0.6, roughness: 0.1, transparent: true, opacity: 0.55 }),
);
waterStream.visible = false;
waterStream.raycast = () => {};
scene.add(waterStream);

// ---------- Steam particles
const steamTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const steamPool = [];
for (let i = 0; i < 120; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }));
  s.visible = false;
  s.raycast = () => {};
  s.userData = { life: 0, max: 1, vel: new THREE.Vector3() };
  scene.add(s);
  steamPool.push(s);
}
function emitSteam(worldPos) {
  const s = steamPool.find((p) => !p.visible);
  if (!s) return;
  s.visible = true;
  s.position.copy(worldPos);
  s.userData.life = 0;
  s.userData.max = 0.9 + Math.random() * 0.8;
  s.userData.vel.set((Math.random() - 0.5) * 0.06, 0.12 + Math.random() * 0.1, 0.03 + Math.random() * 0.05);
  s.scale.setScalar(0.01);
}
function updateSteam(dt) {
  for (const s of steamPool) {
    if (!s.visible) continue;
    const u = s.userData;
    u.life += dt;
    const t = u.life / u.max;
    if (t >= 1) { s.visible = false; continue; }
    s.position.addScaledVector(u.vel, dt);
    u.vel.multiplyScalar(0.985);
    s.scale.setScalar(0.015 + t * 0.09);
    s.material.opacity = Math.sin(Math.PI * t) * 0.8;
  }
}

// ---------- HUD
const statusEl = document.getElementById('status');
function say(msg) { statusEl.textContent = msg; }

const panelBtn = document.getElementById('panels');
let panelKind = 'white';
panelBtn.addEventListener('click', () => {
  panelKind = panelKind === 'white' ? 'copper' : 'white';
  machine.setPanelColor(panelKind);
  panelBtn.textContent = `Panels: ${panelKind}`;
});
document.getElementById('reset').addEventListener('click', () => {
  flyTo = { from: camera.position.clone(), fromT: controls.target.clone(), t: 0 };
});
let flyTo = null;

// ---------- Simulation state
const state = {
  busy: null,       // 'brew' | 'grind' | 'steam' | 'water' | 'cup' | 'pitcher' | 'milk' | 'pour' | null
  t: 0,
  pitcherAt: 'rest', // 'rest' | 'wand'
  milk: 'cold',      // 'cold' | 'steamed'
  milkTemp: 5,
  dosed: false,     // ground coffee waiting in the dosing cup
  cupAt: 'machine', // 'machine' | 'serve'
  shots: 0,
};

const machineLocalToWorld = (v) => machine.group.localToWorld(v.clone());

function startAction(action) {
  if (state.busy === 'milk' && (action === 'steam' || action === 'pitcher')) {
    if (state.milkStopAt == null) state.milkStopAt = state.t;
    return;
  }
  if (state.busy) {
    say('One thing at a time…');
    return;
  }
  switch (action) {
    case 'grinder':
      if (state.dosed) { say('Dose is ground and ready. Pull the lever on the group.'); return; }
      state.busy = 'grind'; state.t = 0;
      say('Grinding 18 g…');
      break;
    case 'lever':
    case 'machine':
      if (state.cupAt !== 'machine') { say('Put a cup under the group first. Click the cup on the counter.'); return; }
      if (cup.fill > 0.05) { say('That cup is already full. Click it to serve.'); return; }
      if (!state.dosed) { say('No coffee in the portafilter. Click the grinder first.'); return; }
      state.busy = 'brew'; state.t = 0; state.dosed = false;
      grinder.parts.mound.visible = false;
      say('Tamped and locked in. Pulling a shot…');
      break;
    case 'steam':
      if (state.pitcherAt === 'wand' && state.milk === 'cold') {
        state.busy = 'milk'; state.t = 0; state.milkTemp = 5; state.milkStopAt = null;
        say('Steaming… 5°C. Click the knob again to stop at 55–65°C.');
        break;
      }
      if (state.pitcherAt === 'wand') { say('That milk is already steamed. Click the pitcher to pour.'); return; }
      state.busy = 'steam'; state.t = 0;
      say('Purging the steam wand. Psssh!');
      break;
    case 'pitcher': {
      const canPour = cup.fill > 0.9 && cup.milk === 0;
      state.t = 0;
      state.poseFrom = currentPose();
      if (state.milk === 'steamed') {
        if (!canPour) {
          if (state.pitcherAt === 'wand') {
            state.busy = 'pitcher'; state.poseTo = PITCHER_REST; state.pitcherTo = 'rest';
            say('Milk is ready. Pull a shot, then click the pitcher to pour.');
          } else {
            say(cup.milk > 0 ? 'That cup already has milk. Serve it and pull another shot.' : 'Pull a shot first, then click the pitcher to pour.');
          }
          return;
        }
        state.busy = 'pour';
        say('Pouring…');
      } else if (state.pitcherAt === 'rest') {
        state.busy = 'pitcher'; state.poseTo = pitcherWandPose(); state.pitcherTo = 'wand';
        say('Pitcher under the wand. Click the steam knob to start steaming.');
      } else {
        state.busy = 'pitcher'; state.poseTo = PITCHER_REST; state.pitcherTo = 'rest';
        say('Pitcher back on the counter.');
      }
      break;
    }
    case 'water':
      state.busy = 'water'; state.t = 0;
      say('Hot water on.');
      break;
    case 'cup':
      if (state.cupAt === 'machine' && cup.fill < 0.05) { say('The cup is empty. Grind, then pull a shot.'); return; }
      state.busy = 'cup'; state.t = 0;
      state.cupFrom = cup.group.position.clone();
      state.cupTo = state.cupAt === 'machine' ? cupAtServe : cupAtMachine;
      if (state.cupAt === 'serve') cup.setFill(0);
      break;
  }
}

const ease = (t) => t * t * (3 - 2 * t);

function updateSim(dt) {
  if (!state.busy) return;
  state.t += dt;
  const t = state.t;
  const p = machine.parts;

  if (state.busy === 'grind') {
    const dur = 2.6;
    const shell = grinder.parts.shell;
    shell.position.set((Math.random() - 0.5) * 0.0012, (Math.random() - 0.5) * 0.0008, (Math.random() - 0.5) * 0.0012);
    grinder.parts.button.material.emissiveIntensity = 1.5;
    grinder.parts.lid.position.y = grinder.parts.lidRestY + Math.abs(Math.sin(t * 40)) * 0.0012;
    // Falling grounds + growing mound
    const mound = grinder.parts.mound;
    mound.visible = true;
    const fill = Math.min(1, t / dur);
    mound.scale.y = Math.max(0.001, 0.75 * fill);
    const chute = grinder.group.localToWorld(grinder.parts.chuteBottom.clone());
    const moundTop = grinder.group.localToWorld(new THREE.Vector3(0, 0.016 + 0.004 + 0.023 * mound.scale.y, grinder.parts.chuteBottom.z));
    const s = grinder.parts.stream;
    s.visible = t < dur - 0.15;
    const len = Math.max(0.001, chute.y - moundTop.y);
    s.scale.set(1 + Math.random() * 0.4, len, 1 + Math.random() * 0.4);
    s.position.set(chute.x, chute.y - len / 2, chute.z);
    if (t >= dur) {
      shell.position.set(0, 0, 0);
      grinder.parts.lid.position.y = grinder.parts.lidRestY;
      grinder.parts.button.material.emissiveIntensity = 0;
      s.visible = false;
      state.dosed = true;
      state.busy = null;
      say('Dose ready. Now click the group lever to pull a shot.');
    }
  }

  if (state.busy === 'brew') {
    const leverUpT = 0.35, flowStart = 1.1, flowEnd = 4.4, done = 5.0;
    // Lever
    const lu = Math.min(1, t / leverUpT);
    const ld = t > flowEnd ? Math.min(1, (t - flowEnd) / 0.35) : 0;
    p.setLever(ease(lu) * (1 - ease(ld)));
    p.brewLight.material.emissiveIntensity = t < flowEnd ? 2.5 : 0;
    p.setGauge(1.2 - 0.25 * Math.sin(Math.min(1, t / done) * Math.PI));
    // Flow
    const flowing = t > flowStart && t < flowEnd;
    const fillT = Math.min(1, Math.max(0, (t - flowStart) / (flowEnd - flowStart)));
    cup.setFill(ease(fillT));
    if (t > flowStart && t < flowStart + 0.1) say('Pre-infusion… and there is the crema.');
    const surfaceY = cup.group.position.y + CUP_FILL_MIN + (CUP_FILL_MAX - CUP_FILL_MIN) * cup.fill;
    for (const s of streams) {
      const top = machineLocalToWorld(s.userData.local);
      const len = Math.max(0.001, top.y - surfaceY);
      s.visible = flowing;
      // Streams thin out and wobble a little toward the end of the shot
      const thin = 1 - 0.5 * fillT;
      s.scale.set(thin * (1 + Math.sin(t * 30) * 0.1), len, thin);
      s.position.set(top.x, top.y - len / 2, top.z);
    }
    if (t >= done) {
      state.busy = null;
      state.shots += 1;
      say(state.milk === 'steamed'
        ? `Shot #${state.shots} pulled. Click the pitcher to pour the milk.`
        : `Shot #${state.shots} pulled. Serve it as is, or steam some milk (click the pitcher).`);
    }
  }

  if (state.busy === 'steam') {
    const dur = 2.4;
    p.steamKnob.rotation.z = -ease(Math.min(1, t / 0.4)) * Math.PI * (t > dur - 0.4 ? 1 - ease((t - (dur - 0.4)) / 0.4) : 1);
    if (t > 0.25 && t < dur - 0.3) {
      const tip = machineLocalToWorld(p.steamTip);
      for (let i = 0; i < 4; i++) emitSteam(tip);
    }
    if (t >= dur) { p.steamKnob.rotation.z = 0; state.busy = null; say('Wand purged. Nice and dry.'); }
  }

  if (state.busy === 'water') {
    const dur = 2.0;
    p.waterKnob.rotation.z = ease(Math.min(1, t / 0.4)) * Math.PI * (t > dur - 0.4 ? 1 - ease((t - (dur - 0.4)) / 0.4) : 1);
    const tip = machineLocalToWorld(p.waterTip);
    const trayY = COUNTER_TOP + machine.trayTop;
    const len = tip.y - trayY;
    waterStream.visible = t > 0.3 && t < dur - 0.3;
    waterStream.scale.set(1, len, 1);
    waterStream.position.set(tip.x, tip.y - len / 2, tip.z);
    if (t > 0.3 && t < dur - 0.3 && Math.random() < 0.5) emitSteam(new THREE.Vector3(tip.x, trayY + 0.01, tip.z));
    if (t >= dur) { waterStream.visible = false; p.waterKnob.rotation.z = 0; state.busy = null; say('Hot water off.'); }
  }

  if (state.busy === 'pitcher') {
    const dur = 1.3;
    if (!state.route) state.route = makeRoute(state.poseFrom, state.poseTo);
    followRoute(state.route, t / dur);
    if (t >= dur) { state.route = null; state.pitcherAt = state.pitcherTo; state.busy = null; }
  }

  if (state.busy === 'milk') {
    // Knob opens, milk stretches (foam) for ~2 s then textures while it heats.
    const stopAt = state.milkStopAt;
    const closing = stopAt != null ? Math.min(1, (t - stopAt) / 0.4) : 0;
    p.steamKnob.rotation.z = -ease(Math.min(1, t / 0.4)) * Math.PI * (1 - ease(closing));
    const on = t > 0.3 && stopAt == null;
    if (on) {
      state.milkTemp += dt * 14;
      pitcher.setMilk(THREE.MathUtils.lerp(MILK_COLD, MILK_FOAMED, ease(Math.min(1, (t - 0.3) / 2.2))));
      pitcher.surface.rotation.z -= dt * 14; // whirlpool
      const wp = pitcherWandPose();
      wp.pos.x += (Math.random() - 0.5) * 0.0012;
      wp.pos.z += (Math.random() - 0.5) * 0.0012;
      applyPose(wp);
      // A little steam escaping at the milk surface by the wand
      if (Math.random() < 0.6) {
        const tip = machineLocalToWorld(p.steamTip);
        tip.y = pitcher.group.position.y + 0.004 + pitcher.milk + 0.004;
        emitSteam(tip);
      }
      const shown = Math.round(state.milkTemp);
      if (shown !== state.shownTemp) {
        state.shownTemp = shown;
        const hint = shown < 55 ? 'Click the knob again to stop at 55–65°C.' : shown <= 65 ? 'Sweet spot! Stop now.' : 'Getting too hot!';
        say(`Steaming… ${shown}°C. ${hint}`);
      }
      if (state.milkTemp >= 80) state.milkStopAt = t; // auto shut-off
    }
    if (stopAt != null && t - stopAt >= 0.4) {
      applyPose(pitcherWandPose());
      p.steamKnob.rotation.z = 0;
      state.busy = null;
      state.milk = 'steamed';
      const temp = Math.round(state.milkTemp);
      state.lastMilkTemp = temp;
      const verdict = temp < 50 ? `A bit cool at ${temp}°C, but it'll do.`
        : temp <= 65 ? `Silky microfoam at ${temp}°C. Perfect.`
        : `Scalded at ${temp}°C. It'll taste flat, but let's pour.`;
      const next = cup.fill > 0.9 && cup.milk === 0 ? 'Click the pitcher to pour.' : 'Pull a shot, then click the pitcher to pour.';
      say(`${verdict} ${next}`);
    }
  }

  if (state.busy === 'pour') {
    const moveIn = 1.3, pourEnd = 3.9, back = 5.2;
    if (t < moveIn) {
      if (!state.route) state.route = makeRoute(state.poseFrom, pourPose(-0.35));
      followRoute(state.route, t / moveIn);
    } else if (t < pourEnd) {
      state.route = null;
      const k = (t - moveIn) / (pourEnd - moveIn);
      const pose = pourPose(THREE.MathUtils.lerp(-0.35, -1.0, ease(k)));
      // Wiggle side to side while the heart forms, then pull through
      if (k > 0.45 && k < 0.85) pose.pos.x += Math.sin(t * 28) * 0.003;
      applyPose(pose);
      const flowK = THREE.MathUtils.clamp((t - moveIn - 0.2) / (pourEnd - moveIn - 0.45), 0, 1);
      cup.setArt(ease(flowK), THREE.MathUtils.clamp((k - 0.4) / 0.45, 0, 1));
      pitcher.setMilk(THREE.MathUtils.lerp(MILK_FOAMED, 0.004, ease(flowK)));
      // Milk stream from the spout to the cup's surface
      const flowing = flowK > 0 && flowK < 1;
      milkStream.visible = flowing;
      if (flowing) {
        pitcher.body.updateMatrixWorld(true);
        const spout = pitcher.body.localToWorld(pitcher.spoutLocal.clone());
        const surfaceY = cup.group.position.y + 0.033 + 0.015 * cup.milk;
        const len = Math.max(0.002, spout.y - surfaceY);
        milkStream.scale.set(1, len, 1);
        milkStream.position.set(spout.x, spout.y - len / 2, spout.z);
      }
    } else if (t < back) {
      milkStream.visible = false;
      if (!state.route) state.route = makeRoute(currentPose(), PITCHER_REST);
      followRoute(state.route, (t - pourEnd) / (back - pourEnd));
    } else {
      applyPose(PITCHER_REST);
      state.route = null;
      pitcher.setMilk(MILK_COLD); // refilled from the fridge
      state.milk = 'cold';
      state.pitcherAt = 'rest';
      state.busy = null;
      cup.setArt(1, 1);
      say(state.lastMilkTemp >= 50 && state.lastMilkTemp <= 65
        ? 'Cortado with a heart. Beautiful! Click the cup to serve.'
        : 'Cortado poured. Click the cup to serve.');
    }
  }

  if (state.busy === 'cup') {
    const dur = 0.9;
    const k = ease(Math.min(1, t / dur));
    cup.group.position.lerpVectors(state.cupFrom, state.cupTo, k);
    // Lift it up and over the drip tray lip
    cup.group.position.y += Math.sin(k * Math.PI) * 0.06;
    // ...and swing it forward so it clears the steam wand
    cup.group.position.z += Math.sin(k * Math.PI) * 0.1;
    if (t >= dur) {
      cup.group.position.copy(state.cupTo);
      state.cupAt = state.cupAt === 'machine' ? 'serve' : 'machine';
      state.busy = null;
      say(state.cupAt === 'serve'
        ? 'Order up! ☕  Click the cup again for a fresh one under the group.'
        : 'Fresh cup under the group. Click the grinder to start the next shot.');
    }
  }
}

setupInteraction({
  scene,
  camera,
  dom: renderer.domElement,
  onAction: startAction,
  isClickable: (a) => ['lever', 'machine', 'steam', 'water', 'grinder', 'cup', 'pitcher'].includes(a),
});

say('Machine is warm. Click the grinder to grind a dose.');

// ---------- Loop
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  updateSim(dt);
  updateSteam(dt);
  if (flyTo) {
    flyTo.t += dt / 0.8;
    const k = ease(Math.min(1, flyTo.t));
    camera.position.lerpVectors(flyTo.from, HOME_POS, k);
    controls.target.lerpVectors(flyTo.fromT, HOME_TARGET, k);
    if (flyTo.t >= 1) flyTo = null;
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  updateHomePos();
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Handy for debugging from the console
window.__barista = { scene, camera, controls, machine, grinder, cup, state };

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mats, shadowAll } from '../materials.js';

// Compact E61 heat-exchanger machine modelled on the Rocket Appartamento TCA
// (front-on reference photo). Footprint 274 mm W x 425 mm D x 360 mm H.
// Units are metres. Origin = centre of the footprint at counter level; +Z is the front.

const W = 0.274;
const D = 0.425;
const FEET = 0.018;
const BODY_TOP = 0.325; // cup tray level
const SIDE_TOP = 0.36; // side panels rise above the cup tray
const FRONT = 0.13; // z of the front face
const BACK = -D / 2;
const TRAY_TOP = 0.065;
const GROUP_Z = 0.205; // E61 axis, ~7.5 cm proud of the face
const TRAY_FRONT = GROUP_Z + 0.076; // reaches about half-way along the portafilter handle
const TRAY_BACK = FRONT - 0.02; // tucked under the face so there is no gap
const PIPE_Z = FRONT + 0.032; // plane the wands run in

const polished = new THREE.MeshStandardMaterial({ color: 0xdfe2e6, metalness: 1, roughness: 0.1 });
const gunmetal = new THREE.MeshStandardMaterial({ color: 0x3b3e43, metalness: 0.65, roughness: 0.32 });
const knobRubber = new THREE.MeshStandardMaterial({ color: 0x161618, metalness: 0.05, roughness: 0.55 });

function tag(obj, action) {
  obj.traverse((o) => { o.userData.action = action; });
  return obj;
}

function sidePanelGeometry() {
  // Rounded rectangle plate with a 3 x 4 grid of circular cut-outs.
  const z0 = BACK + 0.012, z1 = FRONT + 0.004;
  const y0 = FEET + 0.002, y1 = SIDE_TOP;
  const r = 0.008;
  const s = new THREE.Shape();
  s.moveTo(z0 + r, y0);
  s.lineTo(z1 - r, y0);
  s.quadraticCurveTo(z1, y0, z1, y0 + r);
  s.lineTo(z1, y1 - r);
  s.quadraticCurveTo(z1, y1, z1 - r, y1);
  s.lineTo(z0 + r, y1);
  s.quadraticCurveTo(z0, y1, z0, y1 - r);
  s.lineTo(z0, y0 + r);
  s.quadraticCurveTo(z0, y0, z0 + r, y0);

  const cz = (z0 + z1) / 2;
  const cy = (y0 + y1) / 2;
  for (let col = -1; col <= 1; col++) {
    for (let row = 0; row < 4; row++) {
      const h = new THREE.Path();
      h.absarc(cz + col * 0.072, cy + (row - 1.5) * 0.068, 0.026, 0, Math.PI * 2, true);
      s.holes.push(h);
    }
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.0016, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 32,
  });
  // Shape x -> world z, shape y -> world y, extrusion -> world -x
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function knobGeometry() {
  // Ten-sided rubber knob with softened corners.
  const n = 10, R = 0.031;
  const s = new THREE.Shape();
  const steps = 200;
  const seg = (Math.PI * 2) / n;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const local = ((a % seg) + seg) % seg - seg / 2;
    const poly = (R * Math.cos(seg / 2)) / Math.cos(local);
    const r = THREE.MathUtils.lerp(poly, R * 0.975, 0.45);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.018, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.0035, bevelSegments: 5, curveSegments: 4,
  });
}

function gaugeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const C = 256;
  g.fillStyle = '#0b0b0c';
  g.beginPath(); g.arc(C, C, 256, 0, Math.PI * 2); g.fill();
  const start = Math.PI * 0.75, end = Math.PI * 2.25;
  const at = (bar) => start + (end - start) * (bar / 3);
  // Green working band
  g.lineWidth = 22;
  g.strokeStyle = '#2fa24c';
  g.beginPath(); g.arc(C, C, 196, at(0.8), at(1.4)); g.stroke();
  // Ticks every 0.1 bar, major every 0.5
  g.strokeStyle = '#f0f0f0';
  for (let i = 0; i <= 30; i++) {
    const a = at(i / 10);
    const major = i % 5 === 0;
    g.lineWidth = major ? 6 : 3;
    const inner = major ? 170 : 186;
    g.beginPath();
    g.moveTo(C + Math.cos(a) * inner, C + Math.sin(a) * inner);
    g.lineTo(C + Math.cos(a) * 214, C + Math.sin(a) * 214);
    g.stroke();
  }
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ['0', '0.5', '1', '1.5', '2', '2.5', '3'].forEach((txt, i) => {
    const a = at(i * 0.5);
    g.fillStyle = txt === '1.5' ? '#d83a2c' : '#f0f0f0';
    g.fillText(txt, C + Math.cos(a) * 130, C + Math.sin(a) * 130);
  });
  g.fillStyle = '#f0f0f0';
  g.font = '34px sans-serif';
  g.fillText('bar', C, C - 70);
  // Three small brass rivets near the bottom
  g.fillStyle = '#b9933f';
  for (const dx of [-36, 0, 36]) { g.beginPath(); g.arc(C + dx, C + 118, 7, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function grateTexture(wM, dM) {
  // Polished plate with a staggered grid of round holes.
  const px = 1200;
  const w = 1024, h = Math.round((1024 * dM) / wM);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#f1f3f5'); grd.addColorStop(0.5, '#cfd3d7'); grd.addColorStop(1, '#eef0f2');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  const pitch = 0.0105 * (w / wM);
  const rad = 0.0036 * (w / wM);
  const rowH = pitch * 0.866;
  g.fillStyle = '#141414';
  for (let row = 0, y = rowH * 0.9; y < h - rowH * 0.5; row++, y += rowH) {
    for (let x = pitch * (row % 2 ? 1.1 : 0.6); x < w - pitch * 0.5; x += pitch) {
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }
  void px;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function iconTexture() {
  // Drop / waves / bolt pictograms above the indicator light.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1c1e';
  g.strokeStyle = '#1c1c1e';
  g.lineWidth = 5;
  // drop
  g.beginPath(); g.moveTo(40, 12); g.quadraticCurveTo(58, 36, 52, 46); g.arc(40, 42, 13, 0.3, Math.PI - 0.3); g.quadraticCurveTo(22, 36, 40, 12); g.fill();
  // waves
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    for (let x = 0; x <= 40; x += 2) {
      const y = 20 + i * 12 + Math.sin(x / 40 * Math.PI * 2) * 4;
      if (x === 0) g.moveTo(108 + x, y); else g.lineTo(108 + x, y);
    }
    g.stroke();
  }
  // bolt
  g.beginPath(); g.moveTo(212, 8); g.lineTo(196, 36); g.lineTo(208, 36); g.lineTo(200, 58); g.lineTo(222, 26); g.lineTo(210, 26); g.lineTo(220, 8); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plateTexture() {
  // Black badge with neutral rules (no maker's lettering).
  const c = document.createElement('canvas');
  c.width = 512; c.height = 210;
  const g = c.getContext('2d');
  g.fillStyle = '#0c0c0d';
  g.fillRect(0, 0, 512, 210);
  g.strokeStyle = '#d9dcdf';
  g.lineWidth = 6;
  g.beginPath(); g.arc(70, 66, 34, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#d9dcdf';
  g.fillRect(124, 48, 300, 20);
  g.fillRect(124, 84, 220, 8);
  g.fillRect(40, 140, 400, 16);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lathe(profile, segments = 32) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

function steamWand() {
  // Valve fitting under the left knob, an S-bend outward, then a long straight wand to a rounded tip.
  const g = new THREE.Group();
  const sx = -0.096, wx = -0.106;
  const fitting = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.03, 20), mats.chrome);
  fitting.position.set(sx, 0.274, PIPE_Z);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sx, 0.262, PIPE_Z),
    new THREE.Vector3(sx, 0.24, PIPE_Z),
    new THREE.Vector3(sx - 0.002, 0.231, PIPE_Z),
    new THREE.Vector3(wx + 0.003, 0.22, PIPE_Z),
    new THREE.Vector3(wx, 0.208, PIPE_Z),
    new THREE.Vector3(wx, 0.19, PIPE_Z),
    new THREE.Vector3(wx, 0.104, PIPE_Z),
  ], false, 'centripetal');
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(path, 90, 0.0042, 14), mats.chrome);
  const clip = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.009, 0.016, 2, 0.002), mats.rubber);
  clip.position.set(wx - 0.004, 0.181, PIPE_Z);
  const nozzle = new THREE.Mesh(lathe([
    [0, 0.106], [0.0045, 0.106], [0.0058, 0.1], [0.0058, 0.092], [0.0045, 0.0875], [0.002, 0.0862], [0, 0.086],
  ], 24), mats.chrome);
  nozzle.position.set(wx, 0, PIPE_Z);
  g.add(fitting, pipe, clip, nozzle);
  return { group: g, tipPoint: new THREE.Vector3(wx, 0.086, PIPE_Z) };
}

function waterWand() {
  // Valve fitting under the right knob, a swan-neck out to the side, a rubber collar and a wide spout.
  const g = new THREE.Group();
  const px = 0.096, wx = 0.131;
  const fitting = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.03, 20), mats.chrome);
  fitting.position.set(px, 0.274, PIPE_Z);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(px, 0.262, PIPE_Z),
    new THREE.Vector3(px, 0.232, PIPE_Z),
    new THREE.Vector3(px + 0.003, 0.222, PIPE_Z),
    new THREE.Vector3(px + 0.012, 0.217, PIPE_Z),
    new THREE.Vector3(wx - 0.009, 0.215, PIPE_Z),
    new THREE.Vector3(wx - 0.002, 0.21, PIPE_Z),
    new THREE.Vector3(wx, 0.2, PIPE_Z),
    new THREE.Vector3(wx, 0.18, PIPE_Z),
  ], false, 'centripetal');
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(path, 80, 0.0042, 14), mats.chrome);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0088, 0.0088, 0.009, 24), mats.rubber);
  collar.position.set(wx, 0.197, PIPE_Z);
  const spout = new THREE.Mesh(lathe([
    [0, 0.183], [0.0045, 0.183], [0.0052, 0.174], [0.0085, 0.165], [0.0088, 0.145], [0.0075, 0.139], [0.004, 0.1365], [0, 0.136],
  ], 28), mats.chrome);
  spout.position.set(wx, 0, PIPE_Z);
  g.add(fitting, pipe, collar, spout);
  return { group: g, tipPoint: new THREE.Vector3(wx, 0.135, PIPE_Z) };
}

export function createEspressoMachine() {
  const group = new THREE.Group();
  group.name = 'espressoMachine';
  const parts = {};

  // ---- Feet: wide, low aluminium pucks
  for (const fx of [-0.098, 0.098]) {
    for (const fz of [-0.15, 0.2]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.032, FEET, 40), mats.aluminum);
      foot.position.set(fx, FEET / 2, fz);
      group.add(foot);
    }
  }

  // ---- Body: mirror-polished shell; the face comes right down to the drip tray.
  const upperH = BODY_TOP - TRAY_TOP;
  const upper = new THREE.Mesh(new RoundedBoxGeometry(W - 0.008, upperH, FRONT - BACK, 3, 0.003), polished);
  upper.position.set(0, TRAY_TOP + upperH / 2, (FRONT + BACK) / 2);
  group.add(tag(upper, 'machine'));
  const lowerH = TRAY_TOP - FEET;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(W - 0.008, lowerH, TRAY_BACK - BACK), polished);
  lower.position.set(0, FEET + lowerH / 2, (TRAY_BACK + BACK) / 2);
  group.add(tag(lower, 'machine'));
  // Chrome trim where the face meets the grate
  const faceLip = new THREE.Mesh(new RoundedBoxGeometry(W - 0.02, 0.005, 0.006, 2, 0.002), mats.chrome);
  faceLip.position.set(0, TRAY_TOP + 0.0025, FRONT + 0.001);
  group.add(tag(faceLip, 'machine'));

  // ---- Side panels (round cut-outs, coloured inserts) rising above the cup tray
  const panelGeo = sidePanelGeometry();
  const insertMat = mats.insertWhite.clone();
  parts.insertMat = insertMat;
  const panelH = SIDE_TOP - FEET;
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, polished);
    panel.position.x = side > 0 ? W / 2 : -W / 2 + 0.0024;
    group.add(tag(panel, 'machine'));
    const insert = new THREE.Mesh(new THREE.PlaneGeometry(FRONT - BACK - 0.03, panelH - 0.02), insertMat);
    insert.rotation.y = side * Math.PI / 2;
    insert.position.set(side * (W / 2 - 0.0026), FEET + panelH / 2, (FRONT + BACK) / 2);
    group.add(tag(insert, 'machine'));
    // Folded front edge of the side panel, visible as a bright frame from the front
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.011, SIDE_TOP - TRAY_TOP, 0.003), polished);
    flange.position.set(side * (W / 2 - 0.0045), (SIDE_TOP + TRAY_TOP) / 2, FRONT + 0.0035);
    group.add(tag(flange, 'machine'));
    // Black end cap on top of each panel
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, FRONT - BACK - 0.02), mats.blackMatte);
    cap.position.set(side * (W / 2 - 0.0012), SIDE_TOP + 0.0015, (FRONT + BACK) / 2 + 0.004);
    group.add(tag(cap, 'machine'));
  }

  // ---- Top: recessed cup tray, raised back wall, low front lip
  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(W - 0.012, 0.003, FRONT - BACK - 0.012), mats.stainless);
  topPlate.position.set(0, BODY_TOP + 0.0015, (FRONT + BACK) / 2);
  group.add(tag(topPlate, 'machine'));
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W - 0.006, SIDE_TOP - 0.004 - BODY_TOP, 0.004), polished);
  backWall.position.set(0, (BODY_TOP + SIDE_TOP - 0.004) / 2, BACK + 0.008);
  group.add(tag(backWall, 'machine'));
  const frontLip = new THREE.Mesh(new RoundedBoxGeometry(W - 0.01, 0.01, 0.006, 2, 0.002), mats.chrome);
  frontLip.position.set(0, BODY_TOP + 0.004, FRONT - 0.003);
  group.add(tag(frontLip, 'machine'));

  // ---- Drip tray: deep polished box running back under the group, round-hole grate
  const trayDepth = TRAY_FRONT - TRAY_BACK;
  const tray = new THREE.Mesh(new RoundedBoxGeometry(W + 0.004, TRAY_TOP - FEET, trayDepth, 3, 0.004), polished);
  tray.position.set(0, FEET + (TRAY_TOP - FEET) / 2, TRAY_FRONT - trayDepth / 2);
  group.add(tag(tray, 'machine'));
  const grateW = W - 0.018, grateD = TRAY_FRONT - 0.006 - FRONT;
  const grate = new THREE.Mesh(
    new THREE.PlaneGeometry(grateW, grateD),
    new THREE.MeshStandardMaterial({ map: grateTexture(grateW, grateD), metalness: 0.9, roughness: 0.2 }),
  );
  grate.rotation.x = -Math.PI / 2;
  grate.position.set(0, TRAY_TOP + 0.0008, FRONT + grateD / 2);
  group.add(tag(grate, 'machine'));

  // ---- Steam (left) and hot water (right) knobs: big ten-sided rubber knobs with mirror faces
  const knobGeo = knobGeometry();
  const makeKnob = (x, action, arcSide) => {
    const k = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.036, 24), mats.chrome);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.018;
    const knob = new THREE.Mesh(knobGeo, knobRubber);
    knob.position.z = 0.036;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0245, 0.003, 48), mats.chrome);
    face.rotation.x = Math.PI / 2;
    face.position.z = 0.0595;
    // Small black arc indicator printed on the face
    const arcLen = 1.1;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0012, 6, 24, arcLen), knobRubber);
    arc.rotation.z = Math.PI / 2 + arcSide * 0.35 - arcLen / 2;
    arc.position.z = 0.0612;
    k.add(stem, knob, face, arc);
    k.position.set(x, 0.305, FRONT);
    return tag(k, action);
  };
  parts.steamKnob = makeKnob(-0.102, 'steam', 1);
  parts.waterKnob = makeKnob(0.102, 'water', -1);
  group.add(parts.steamKnob, parts.waterKnob);

  // ---- Wands
  const sw = steamWand();
  const ww = waterWand();
  group.add(tag(sw.group, 'steam'), tag(ww.group, 'water'));
  parts.steamTip = sw.tipPoint;
  parts.waterTip = ww.tipPoint;

  // ---- E61 group head
  const e61 = new THREE.Group();
  // Wide collar that the portafilter locks into
  e61.add(new THREE.Mesh(lathe([
    [0, 0.211], [0.037, 0.211], [0.046, 0.213], [0.051, 0.217], [0.0515, 0.238], [0.049, 0.244], [0.03, 0.247], [0, 0.247],
  ], 56), mats.chrome));
  // Tapered "wing" housing above the collar
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.022, 0.256);
  wingShape.lineTo(0.022, 0.256);
  wingShape.lineTo(0.038, 0.302);
  wingShape.lineTo(-0.038, 0.302);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.036, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 6,
  });
  wingGeo.translate(0, 0, -0.018);
  const wings = new THREE.Mesh(wingGeo, mats.chrome);
  wings.position.z = -0.006;
  e61.add(wings);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.06, 32), mats.chrome);
  core.position.set(0, 0.277, -0.01);
  e61.add(core);
  // Vertical front column with its screw
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.012, 0.064, 24), mats.chrome);
  column.position.set(0, 0.278, 0.021);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 12), mats.chrome);
  screw.rotation.x = Math.PI / 2;
  screw.position.set(0, 0.266, 0.0325);
  e61.add(column, screw);
  // Stacked hex nuts and cap on top
  const hexBig = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.011, 6), mats.chrome);
  hexBig.position.y = 0.3155;
  const hexSmall = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.01, 6), mats.chrome);
  hexSmall.position.y = 0.326;
  const capTop = new THREE.Mesh(lathe([[0, 0.335], [0.006, 0.3345], [0.0095, 0.332], [0.0095, 0.331], [0, 0.331]], 24), mats.chrome);
  e61.add(hexBig, hexSmall, capTop);
  // Neck back into the body
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, GROUP_Z - FRONT + 0.01, 32), mats.chrome);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, 0.275, -(GROUP_Z - FRONT) / 2 - 0.005);
  e61.add(neck);
  // Arm out to the lever housing on the right
  const leverArmOut = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.036, 20), mats.chrome);
  leverArmOut.rotation.z = Math.PI / 2;
  leverArmOut.position.set(0.064, 0.228, 0.004);
  const leverBlock = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.032, 0.026, 2, 0.003), mats.chrome);
  leverBlock.position.set(0.088, 0.228, 0.006);
  e61.add(leverArmOut, leverBlock);
  e61.position.z = GROUP_Z;
  group.add(tag(e61, 'lever'));

  // Lever: pivots on the outer face of the housing about the X axis.
  // Hangs straight down at rest; lifts forward to lie level with the portafilter to brew.
  // (Rod and grip are built along -Y, so rotation.x = -PI/2 points them forward.)
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.103, 0.228, GROUP_Z + 0.006);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.008, 16), mats.chrome);
  hub.rotation.z = Math.PI / 2;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0046, 0.06, 14), mats.chrome);
  rod.position.y = -0.03;
  const grip = new THREE.Mesh(lathe([
    [0, -0.049], [0.0052, -0.049], [0.0068, -0.058], [0.0082, -0.078], [0.008, -0.086], [0.006, -0.0905], [0, -0.0915],
  ], 24), knobRubber);
  grip.scale.x = 0.8;
  leverPivot.add(hub, rod, grip);
  parts.leverRest = 0; // hanging straight down
  parts.leverUp = -Math.PI / 2; // lifted forward, parallel to the handle
  parts.setLever = (k) => {
    leverPivot.rotation.x = THREE.MathUtils.lerp(parts.leverRest, parts.leverUp, k);
  };
  parts.setLever(0);
  group.add(tag(leverPivot, 'lever'));
  parts.leverPivot = leverPivot;

  // ---- Portafilter: rounded bowl, short stem and a curved double ("whale-tail") spout,
  // gunmetal handle pointing straight out.
  const pfY = 0.211;
  const pf = new THREE.Group();
  const bowl = new THREE.Mesh(lathe([
    [0, -0.0005], [0.0365, -0.0005], [0.0378, -0.002], [0.0378, -0.009], [0.0368, -0.015],
    [0.0335, -0.022], [0.0275, -0.0275], [0.019, -0.031], [0.009, -0.0325], [0, -0.0328],
  ], 48), mats.chrome);
  const ears = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.005, 0.011), mats.chrome);
  ears.position.y = -0.004;
  // Short stem with a rounded bottom
  const stem = new THREE.Mesh(lathe([
    [0, -0.03], [0.0085, -0.03], [0.0085, -0.041], [0.0075, -0.0445], [0.0048, -0.0472], [0, -0.048],
  ], 28), mats.chrome);
  pf.add(bowl, ears, stem);
  // Two short arms sweep out and down from the stem to the pour points (well inside the cup rim)
  const SPOUT_X = 0.0125, SPOUT_TIP_Y = -0.055;
  const spoutXs = [-SPOUT_X, SPOUT_X];
  for (const sx of spoutXs) {
    const s = Math.sign(sx);
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.003, -0.0395, 0),
      new THREE.Vector3(s * 0.0072, -0.0435, 0),
      new THREE.Vector3(s * 0.0103, -0.0478, 0),
      new THREE.Vector3(s * 0.012, -0.0515, 0),
      new THREE.Vector3(sx, SPOUT_TIP_Y + 0.0015, 0),
    ], false, 'centripetal');
    const armMesh = new THREE.Mesh(new THREE.TubeGeometry(arm, 24, 0.0042, 14), mats.chrome);
    armMesh.scale.z = 1.25; // slightly flattened blade, wider front-to-back
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0037, 0.003, 14), mats.chrome);
    tip.position.set(sx, SPOUT_TIP_Y + 0.0015, 0);
    tip.scale.z = 1.25;
    pf.add(armMesh, tip);
  }
  const handle = new THREE.Group();
  const hNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.0095, 0.03, 16), mats.chrome);
  hNeck.rotation.x = Math.PI / 2;
  hNeck.position.z = 0.048;
  const hGrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0118, 0.07, 6, 24), gunmetal);
  hGrip.rotation.x = Math.PI / 2;
  hGrip.position.z = 0.105;
  const hCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0118, 0.0118, 0.006, 28), mats.chrome);
  hCap.rotation.x = Math.PI / 2;
  hCap.position.z = 0.148;
  handle.add(hNeck, hGrip, hCap);
  handle.position.y = -0.008;
  handle.rotation.x = 0; // level with the counter
  handle.rotation.y = -0.05;
  pf.add(handle);
  pf.position.set(0, pfY, GROUP_Z);
  group.add(tag(pf, 'lever'));
  parts.spoutBottomY = pfY + SPOUT_TIP_Y;
  parts.spouts = spoutXs.map((sx) => new THREE.Vector3(sx, parts.spoutBottomY, GROUP_Z));

  // ---- Boiler pressure gauge (lower right): black dial, 0-3 bar
  const GR = 0.03;
  const gauge = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(GR, 0.004, 14, 56), mats.chrome);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(GR, 56),
    new THREE.MeshStandardMaterial({ map: gaugeTexture(), roughness: 0.3 }),
  );
  const glassDome = new THREE.Mesh(new THREE.SphereGeometry(GR + 0.001, 32, 12, 0, Math.PI * 2, 0, 1.25), mats.glass);
  glassDome.rotation.x = Math.PI / 2;
  glassDome.position.z = -0.009;
  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.0016, 0.024, 0.0008),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4 }),
  );
  needle.geometry.translate(0, 0.01, 0);
  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.002, 16), mats.chrome);
  hubCap.rotation.x = Math.PI / 2;
  hubCap.position.z = 0.0015;
  const needlePivot = new THREE.Group();
  needlePivot.position.z = 0.0012;
  needlePivot.add(needle);
  gauge.add(face, bezel, needlePivot, hubCap, glassDome);
  gauge.position.set(0.079, 0.13, FRONT + 0.004);
  group.add(tag(gauge, 'machine'));
  parts.gaugeNeedle = needlePivot;
  parts.setGauge = (bar) => {
    const t = Math.max(0, Math.min(1, bar / 3));
    // canvas angles run clockwise from +x; three's z-rotation runs counter-clockwise from +y
    const canvasA = Math.PI * 0.75 + t * Math.PI * 1.5;
    needlePivot.rotation.z = -(canvasA + Math.PI / 2);
  };
  parts.setGauge(1.2);

  // ---- Controls (lower left): toggle switch, pictograms, indicator light, badge
  const toggleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 20), mats.chrome);
  toggleBase.rotation.x = Math.PI / 2;
  toggleBase.position.set(-0.099, 0.146, FRONT + 0.002);
  const toggle = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0022, 0.012, 12), mats.chrome);
  toggle.rotation.x = Math.PI / 2 - 0.45;
  toggle.position.set(-0.099, 0.1485, FRONT + 0.008);
  group.add(tag(toggleBase, 'machine'), tag(toggle, 'machine'));

  const icons = new THREE.Mesh(
    new THREE.PlaneGeometry(0.03, 0.0075),
    new THREE.MeshStandardMaterial({ map: iconTexture(), transparent: true, roughness: 0.5 }),
  );
  icons.position.set(-0.068, 0.135, FRONT + 0.0006);
  group.add(tag(icons, 'machine'));

  const lightBezel = new THREE.Mesh(new THREE.TorusGeometry(0.0062, 0.0016, 10, 28), mats.chrome);
  lightBezel.position.set(-0.066, 0.147, FRONT + 0.0015);
  const powerLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.0038, 16, 10),
    new THREE.MeshStandardMaterial({ color: 0x332a1c, emissive: 0xfff0d2, emissiveIntensity: 0.7 }),
  );
  powerLight.scale.z = 0.5;
  powerLight.position.set(-0.066, 0.147, FRONT + 0.0015);
  const brewLight = new THREE.Mesh(
    new THREE.TorusGeometry(0.0046, 0.0008, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0x002208, emissive: 0x22ff66, emissiveIntensity: 0 }),
  );
  brewLight.position.set(-0.066, 0.147, FRONT + 0.0028);
  group.add(tag(lightBezel, 'machine'), tag(powerLight, 'machine'), tag(brewLight, 'machine'));
  parts.brewLight = brewLight;

  const badgeFrame = new THREE.Mesh(new RoundedBoxGeometry(0.066, 0.028, 0.002, 2, 0.0008), mats.chrome);
  badgeFrame.position.set(-0.068, 0.112, FRONT + 0.001);
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.062, 0.024),
    new THREE.MeshStandardMaterial({ map: plateTexture(), metalness: 0.3, roughness: 0.35 }),
  );
  badge.position.set(-0.068, 0.112, FRONT + 0.0021);
  group.add(tag(badgeFrame, 'machine'), tag(badge, 'machine'));
  for (const bx of [-0.0985, -0.0375]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 10, 8), mats.chrome);
    rivet.position.set(bx, 0.112, FRONT + 0.0022);
    group.add(tag(rivet, 'machine'));
  }

  shadowAll(group);
  return {
    group,
    parts,
    trayTop: TRAY_TOP,
    groupZ: GROUP_Z,
    setPanelColor(kind) {
      const src = kind === 'copper' ? mats.insertCopper : mats.insertWhite;
      insertMat.copy(src);
    },
  };
}

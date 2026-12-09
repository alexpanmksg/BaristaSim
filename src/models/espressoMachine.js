import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mats, shadowAll } from '../materials.js';

// Compact E61 heat-exchanger machine inspired by the Rocket Appartamento.
// Real-world footprint: 274 mm W x 425 mm D x 360 mm H. Units are metres.
// Origin = centre of the footprint at counter level; +Z is the front.

const W = 0.274;
const D = 0.425;
const FEET = 0.025;
const BODY_TOP = 0.325;
const FRONT = 0.13; // z of the front face
const BACK = -D / 2;
const TRAY_TOP = 0.065;
const GROUP_Z = 0.172;

function tag(obj, action) {
  obj.traverse((o) => { o.userData.action = action; });
  return obj;
}

function sidePanelGeometry() {
  // Rounded rectangle plate with a 3 x 4 grid of circular cut-outs.
  const z0 = BACK + 0.012, z1 = FRONT - 0.006;
  const y0 = FEET + 0.006, y1 = BODY_TOP - 0.006;
  const r = 0.01;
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
  const holeR = 0.025;
  for (let col = -1; col <= 1; col++) {
    for (let row = 0; row < 4; row++) {
      const h = new THREE.Path();
      h.absarc(cz + col * 0.072, cy + (row - 1.5) * 0.064, holeR, 0, Math.PI * 2, true);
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

function starKnobGeometry() {
  // Scalloped "flower" knob like the Appartamento's steam / water knobs.
  const lobes = 8;
  const rOuter = 0.032, rInner = 0.026;
  const s = new THREE.Shape();
  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const k = 0.5 + 0.5 * Math.cos(a * lobes);
    const r = rInner + (rOuter - rInner) * Math.pow(k, 0.6);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 4, curveSegments: 4,
  });
  return geo; // extrudes along +z (towards the front)
}

function gaugeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0c0c0c';
  g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  const start = Math.PI * 0.75, end = Math.PI * 2.25;
  // Green "operating" zone and red zone
  g.lineWidth = 14;
  g.strokeStyle = '#2fa84f';
  g.beginPath(); g.arc(128, 128, 98, start + (end - start) * 0.42, start + (end - start) * 0.62); g.stroke();
  g.strokeStyle = '#c63a2b';
  g.beginPath(); g.arc(128, 128, 98, start + (end - start) * 0.82, end); g.stroke();
  // Ticks
  g.strokeStyle = '#f2f2f2';
  for (let i = 0; i <= 20; i++) {
    const a = start + (end - start) * (i / 20);
    const inner = i % 5 === 0 ? 78 : 88;
    g.lineWidth = i % 5 === 0 ? 4 : 2;
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
    g.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    g.stroke();
  }
  g.fillStyle = '#f2f2f2';
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ['0', '1', '2', '3', '4'].forEach((t, i) => {
    const a = start + (end - start) * (i / 4);
    g.fillText(t, 128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60);
  });
  g.font = '16px sans-serif';
  g.fillText('BAR', 128, 175);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grateTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e6e8ea';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#1a1a1a';
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 14; col++) {
      const x = 22 + col * 34, y = 26 + row * 44;
      g.beginPath();
      g.roundRect(x, y, 22, 32, 10);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wand(x, flip) {
  // Articulated wand: out of the face, ball joint, then down with a rubber grip.
  const g = new THREE.Group();
  const jointY = 0.222;
  const outPath = new THREE.LineCurve3(
    new THREE.Vector3(x, jointY, FRONT - 0.005),
    new THREE.Vector3(x, jointY, FRONT + 0.028),
  );
  const arm = new THREE.Mesh(new THREE.TubeGeometry(outPath, 4, 0.0065, 16), mats.chrome);
  const joint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 20, 14), mats.chrome);
  joint.position.set(x, jointY, FRONT + 0.03);
  const down = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, jointY, FRONT + 0.03),
    new THREE.Vector3(x + flip * 0.004, jointY - 0.05, FRONT + 0.034),
    new THREE.Vector3(x + flip * 0.012, jointY - 0.11, FRONT + 0.04),
    new THREE.Vector3(x + flip * 0.016, 0.098, FRONT + 0.044),
  ]);
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(down, 40, 0.0045, 12), mats.chrome);
  // Cool-touch grip
  const gripCurve = new THREE.CatmullRomCurve3(down.getPoints(40).slice(8, 22));
  const grip = new THREE.Mesh(new THREE.TubeGeometry(gripCurve, 20, 0.0072, 16), mats.rubber);
  const end = down.getPoint(1);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0035, 0.012, 12), mats.chrome);
  tip.position.copy(end).add(new THREE.Vector3(0, -0.005, 0));
  g.add(arm, joint, pipe, grip, tip);
  const tipPoint = end.clone().add(new THREE.Vector3(0, -0.012, 0));
  return { group: g, tipPoint };
}

export function createEspressoMachine() {
  const group = new THREE.Group();
  group.name = 'espressoMachine';
  const parts = {};

  // ---- Feet (big round chrome pucks)
  for (const fx of [-0.095, 0.095]) {
    for (const fz of [-0.15, 0.15]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, FEET, 32), mats.chrome);
      foot.position.set(fx, FEET / 2, fz);
      group.add(foot);
    }
  }

  // ---- Main body shell (slightly narrower; side panels sit on top of it)
  const bodyH = BODY_TOP - FEET;
  const bodyD = FRONT - BACK;
  const body = new THREE.Mesh(new RoundedBoxGeometry(W - 0.008, bodyH, bodyD, 3, 0.006), mats.stainless);
  body.position.set(0, FEET + bodyH / 2, (FRONT + BACK) / 2);
  group.add(tag(body, 'machine'));

  // ---- Side panels with circular cut-outs and coloured inserts behind them
  const panelGeo = sidePanelGeometry();
  const insertMat = mats.insertWhite.clone();
  parts.insertMat = insertMat;
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, mats.stainless);
    panel.position.x = side > 0 ? W / 2 : -W / 2 + 0.0024;
    group.add(tag(panel, 'machine'));
    const insert = new THREE.Mesh(
      new THREE.PlaneGeometry(FRONT - BACK - 0.03, bodyH - 0.02),
      insertMat,
    );
    insert.rotation.y = side * Math.PI / 2;
    insert.position.set(side * (W / 2 - 0.0026), FEET + bodyH / 2, (FRONT + BACK) / 2);
    group.add(tag(insert, 'machine'));
  }

  // ---- Top: recessed cup tray + rail
  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.003, bodyD - 0.03), mats.stainless);
  topPlate.position.set(0, BODY_TOP + 0.0015, (FRONT + BACK) / 2);
  group.add(tag(topPlate, 'machine'));
  const railY = BODY_TOP + 0.032;
  const rx = W / 2 - 0.008, rz0 = BACK + 0.01, rz1 = FRONT - 0.008;
  const railPts = [
    [-rx, rz0], [rx, rz0], [rx, rz1], [-rx, rz1], [-rx, rz0],
  ];
  for (let i = 0; i < 4; i++) {
    const a = new THREE.Vector3(railPts[i][0], railY, railPts[i][1]);
    const b = new THREE.Vector3(railPts[i + 1][0], railY, railPts[i + 1][1]);
    const seg = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, 0.004, 10), mats.chrome);
    group.add(tag(seg, 'machine'));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, railY - BODY_TOP, 10), mats.chrome);
    post.position.set(railPts[i][0], BODY_TOP + (railY - BODY_TOP) / 2, railPts[i][1]);
    group.add(tag(post, 'machine'));
  }

  // ---- Drip tray (full width, protruding) with a slotted grate
  const trayDepth = 0.2125 - 0.04;
  const tray = new THREE.Mesh(
    new RoundedBoxGeometry(W + 0.002, TRAY_TOP - FEET, trayDepth, 3, 0.004),
    mats.stainless,
  );
  tray.position.set(0, FEET + (TRAY_TOP - FEET) / 2, 0.2125 - trayDepth / 2);
  group.add(tag(tray, 'machine'));
  const grate = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.02, 0.2125 - FRONT - 0.012),
    new THREE.MeshStandardMaterial({ map: grateTexture(), metalness: 0.9, roughness: 0.25 }),
  );
  grate.rotation.x = -Math.PI / 2;
  grate.position.set(0, TRAY_TOP + 0.0008, (FRONT + 0.2125) / 2);
  group.add(tag(grate, 'machine'));

  // ---- Steam (left) and hot water (right) knobs on the upper front corners
  const knobGeo = starKnobGeometry();
  const makeKnob = (x, action) => {
    const k = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.018, 20), mats.chrome);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.009;
    const knob = new THREE.Mesh(knobGeo, mats.blackGloss);
    knob.position.z = 0.016;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 32), mats.chrome);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.044;
    k.add(stem, knob, cap);
    k.position.set(x, 0.272, FRONT);
    return tag(k, action);
  };
  parts.steamKnob = makeKnob(-0.092, 'steam');
  parts.waterKnob = makeKnob(0.092, 'water');
  group.add(parts.steamKnob, parts.waterKnob);

  // ---- Wands
  const steamWand = wand(-0.1, -1);
  const waterWand = wand(0.1, 1);
  group.add(tag(steamWand.group, 'steam'), tag(waterWand.group, 'water'));
  parts.steamTip = steamWand.tipPoint;
  parts.waterTip = waterWand.tipPoint;

  // ---- E61 group head
  const e61 = new THREE.Group();
  const e61Profile = [
    [0, 0.166], [0.04, 0.166], [0.046, 0.17], [0.046, 0.186], [0.04, 0.19], [0.034, 0.196],
    [0.031, 0.212], [0.035, 0.22], [0.036, 0.226], [0.033, 0.232], [0.036, 0.238], [0.036, 0.268],
    [0.033, 0.284], [0.026, 0.296], [0.016, 0.302], [0.012, 0.304], [0.012, 0.318],
    [0.009, 0.321], [0, 0.321],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const column = new THREE.Mesh(new THREE.LatheGeometry(e61Profile, 48), mats.chrome);
  e61.add(column);
  // Neck into the body
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, GROUP_Z - FRONT + 0.01, 32), mats.chrome);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, 0.252, -(GROUP_Z - FRONT) / 2 - 0.005);
  e61.add(neck);
  // Small pre-infusion side bolts
  for (const s of [-1, 1]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 16), mats.chrome);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(s * 0.04, 0.255, 0);
    e61.add(bolt);
  }
  e61.position.z = GROUP_Z;
  group.add(tag(e61, 'lever'));

  // Lever: pivots at the top right of the group, swings up to brew
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.018, 0.3, GROUP_Z);
  const pivotHub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 16), mats.chrome);
  pivotHub.rotation.x = Math.PI / 2;
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.075, 12), mats.chrome);
  leverArm.position.y = -0.0375;
  const leverBall = new THREE.Mesh(new THREE.SphereGeometry(0.011, 20, 14), mats.blackGloss);
  leverBall.position.y = -0.078;
  leverPivot.add(pivotHub, leverArm, leverBall);
  leverPivot.rotation.z = 0.55; // resting down-right
  group.add(tag(leverPivot, 'lever'));
  parts.leverPivot = leverPivot;
  parts.leverRest = 0.55;
  parts.leverUp = Math.PI - 0.75;

  // ---- Portafilter (locked in, handle angled slightly to the left)
  const pf = new THREE.Group();
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.02, 40), mats.chrome);
  basket.position.y = -0.01;
  const ears = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.005, 0.012), mats.chrome);
  ears.position.y = -0.003;
  const spoutBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.012, 20), mats.chrome);
  spoutBlock.position.y = -0.026;
  pf.add(basket, ears, spoutBlock);
  const spoutXs = [-0.009, 0.009];
  for (const sx of spoutXs) {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.004, 0.014, 12), mats.chrome);
    spout.position.set(sx, -0.036, 0);
    pf.add(spout);
  }
  const handle = new THREE.Group();
  const hNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.035, 16), mats.chrome);
  hNeck.rotation.x = Math.PI / 2;
  hNeck.position.z = 0.05;
  const hGrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.075, 6, 20), mats.blackGloss);
  hGrip.rotation.x = Math.PI / 2;
  hGrip.position.z = 0.115;
  handle.add(hNeck, hGrip);
  handle.rotation.y = -0.35;
  handle.rotation.x = 0.12;
  pf.add(handle);
  pf.position.set(0, 0.166, GROUP_Z);
  group.add(tag(pf, 'lever'));
  parts.spoutBottomY = 0.166 - 0.043;
  parts.spouts = spoutXs.map((sx) => new THREE.Vector3(sx, parts.spoutBottomY, GROUP_Z));

  // ---- Pressure gauge (lower right) and controls plate (lower left)
  const gauge = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0035, 12, 48), mats.chrome);
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.026, 48),
    new THREE.MeshStandardMaterial({ map: gaugeTexture(), roughness: 0.3 }),
  );
  const glassDome = new THREE.Mesh(new THREE.SphereGeometry(0.027, 32, 12, 0, Math.PI * 2, 0, 1.25), mats.glass);
  glassDome.rotation.x = Math.PI / 2;
  glassDome.position.z = -0.008;
  glassDome.castShadow = false;
  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.0014, 0.02, 0.0008),
    new THREE.MeshStandardMaterial({ color: 0xff3b2f, roughness: 0.4 }),
  );
  needle.geometry.translate(0, 0.009, 0);
  const needlePivot = new THREE.Group();
  needlePivot.position.z = 0.0012;
  needlePivot.add(needle);
  gauge.add(face, bezel, needlePivot, glassDome);
  gauge.position.set(0.072, 0.128, FRONT + 0.004);
  group.add(tag(gauge, 'machine'));
  parts.gaugeNeedle = needlePivot;
  // gauge needle angle: 0 bar -> 135deg on canvas; map to rotation
  parts.setGauge = (bar) => {
    const t = Math.max(0, Math.min(1, bar / 4));
    // canvas angles run clockwise from +x; three's z-rotation runs counter-clockwise from +y
    const canvasA = Math.PI * 0.75 + t * Math.PI * 1.5;
    needlePivot.rotation.z = -(canvasA + Math.PI / 2);
  };
  parts.setGauge(1.2);

  const plate = new THREE.Mesh(
    new RoundedBoxGeometry(0.06, 0.04, 0.003, 2, 0.0012),
    new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0.4, roughness: 0.4 }),
  );
  plate.position.set(-0.072, 0.128, FRONT + 0.0015);
  group.add(tag(plate, 'machine'));
  const switchBody = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.018, 0.008, 2, 0.002), mats.blackMatte);
  switchBody.position.set(-0.088, 0.128, FRONT + 0.005);
  switchBody.rotation.x = 0.15;
  group.add(tag(switchBody, 'machine'));
  const powerLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.0035, 16, 10),
    new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff8a1f, emissiveIntensity: 1.2 }),
  );
  powerLight.position.set(-0.062, 0.135, FRONT + 0.004);
  group.add(tag(powerLight, 'machine'));
  const brewLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.0035, 16, 10),
    new THREE.MeshStandardMaterial({ color: 0x002208, emissive: 0x22ff66, emissiveIntensity: 0 }),
  );
  brewLight.position.set(-0.052, 0.135, FRONT + 0.004);
  group.add(tag(brewLight, 'machine'));
  parts.brewLight = brewLight;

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

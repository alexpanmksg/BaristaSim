import * as THREE from 'three';
import { mats, shadowAll } from '../materials.js';

// 350 ml stainless milk pitcher. Origin = bottom centre; the spout points +X.
// Structure: group (position + yaw) -> body (tilt about Z) -> meshes.

const H = 0.095;
export const MILK_COLD = 0.034;  // milk depth before steaming
export const MILK_FOAMED = 0.052; // after stretching

function swirlTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f1e8';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(205,190,165,0.55)';
  g.lineWidth = 3;
  g.beginPath();
  for (let a = 0; a < Math.PI * 10; a += 0.05) {
    const r = 6 + a * 3.8;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createPitcher() {
  const group = new THREE.Group();
  group.name = 'pitcher';
  const body = new THREE.Group();
  group.add(body);

  // Lathe shell: outer wall up, rolled lip, inner wall down
  const profile = [
    [0, 0], [0.034, 0], [0.037, 0.003], [0.038, 0.02], [0.0365, 0.055], [0.0335, 0.085],
    [0.0345, H], [0.0335, H + 0.001], [0.0325, H - 0.002], [0.0315, 0.085], [0.0345, 0.055],
    [0.036, 0.02], [0.035, 0.005], [0, 0.004],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(profile, 64);
  // Pull the rim out into a pouring spout on the +X side
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = Math.hypot(v.x, v.z);
    if (r < 1e-5) continue;
    const a = Math.atan2(v.z, v.x);
    const around = Math.pow(Math.max(0, Math.cos(a)), 8);
    const up = THREE.MathUtils.smoothstep(v.y, 0.055, H);
    const w = around * up;
    const nr = r + w * 0.014;
    v.x *= nr / r;
    v.z *= nr / r;
    v.y += w * 0.008;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const shell = new THREE.Mesh(geo, mats.chrome.clone());
  shell.material.roughness = 0.22;
  shell.material.color.set(0xe4e6e9);
  body.add(shell);

  // Handle on the -X side
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.034, 0.084, 0),
    new THREE.Vector3(-0.058, 0.082, 0),
    new THREE.Vector3(-0.066, 0.055, 0),
    new THREE.Vector3(-0.054, 0.026, 0),
    new THREE.Vector3(-0.037, 0.022, 0),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 32, 0.0042, 12), shell.material);
  handle.scale.z = 1.6; // a flat-ish strap, not a round rod
  body.add(handle);

  // Milk: a column plus a foam surface disc that swirls while steaming
  const milkMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.55 });
  const milk = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.035, 1, 40), milkMat);
  const surface = new THREE.Mesh(
    new THREE.CircleGeometry(0.0336, 40),
    new THREE.MeshStandardMaterial({ map: swirlTexture(), roughness: 0.5 }),
  );
  surface.rotation.x = -Math.PI / 2;
  body.add(milk, surface);

  let level = MILK_COLD;
  function setMilk(depth) {
    level = Math.max(0, depth);
    const visible = level > 0.002;
    milk.visible = surface.visible = visible;
    milk.scale.y = Math.max(0.0005, level);
    milk.position.y = 0.004 + level / 2;
    surface.position.y = 0.004 + level + 0.0003;
    // The wall narrows above ~5.5 cm; keep the foam disc inside it
    surface.scale.setScalar(level > 0.05 ? 0.97 : 1);
  }
  setMilk(MILK_COLD);

  group.traverse((o) => { o.userData.action = 'pitcher'; });
  shadowAll(group);
  return {
    group,
    body,
    surface,
    spoutLocal: new THREE.Vector3(0.049, H + 0.008, 0),
    setMilk,
    get milk() { return level; },
  };
}

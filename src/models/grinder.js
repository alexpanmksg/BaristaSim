import * as THREE from 'three';
import { mats, shadowAll } from '../materials.js';

// Slim single-dose grinder inspired by the Varia VS3.
// Real-world size: 310 mm H x 90 mm W x 147 mm L. Side profile is a "C":
// back column, base plate, and a forward-cantilevered head with a sloped front.
// Origin = centre of the footprint at counter level; +Z is the front.

const W = 0.09;
const L = 0.147;
const BEVEL = 0.003;
const HEAD_TOP = 0.248;
const BURR_Z = 0.024; // z of the burr axis / hopper / chute

function bodyGeometry() {
  const b = BEVEL;
  const z0 = -L / 2 + b, z1 = L / 2 - b;
  const s = new THREE.Shape();
  s.moveTo(z0, b);
  s.lineTo(z1, b);
  s.lineTo(z1, 0.016);
  s.lineTo(-0.024, 0.016);
  s.lineTo(-0.024, 0.166);
  s.lineTo(z1 - 0.022, 0.166);
  s.lineTo(z1, HEAD_TOP - b); // sloped front of the head (~76 deg)
  s.lineTo(z0, HEAD_TOP - b);
  s.lineTo(z0, b);
  const depth = W - 2 * b;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 8,
  });
  geo.rotateY(-Math.PI / 2); // shape x -> world z, extrusion -> world -x
  geo.translate(depth / 2, 0, 0);
  return geo;
}

function dialTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#5d6064';
  g.fillRect(0, 0, 512, 32);
  g.fillStyle = '#e8e8e8';
  for (let i = 0; i < 64; i++) {
    const x = i * 8;
    g.fillRect(x, 0, 1.5, i % 8 === 0 ? 18 : 10);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function createGrinder() {
  const group = new THREE.Group();
  group.name = 'grinder';
  const parts = {};

  // Everything that vibrates while grinding lives in `shell`
  const shell = new THREE.Group();
  group.add(shell);

  const body = new THREE.Mesh(bodyGeometry(), mats.aluminum);
  shell.add(body);

  // Grind-adjust dial ring + single-dose hopper with a lid on top
  const dial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0335, 0.0335, 0.008, 64, 1, true),
    new THREE.MeshStandardMaterial({ map: dialTexture(), metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }),
  );
  dial.position.set(0, HEAD_TOP + 0.004, BURR_Z);
  shell.add(dial);
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.032, 0.046, 48), mats.aluminum);
  hopper.position.set(0, HEAD_TOP + 0.008 + 0.023, BURR_Z);
  shell.add(hopper);
  const lid = new THREE.Group();
  const lidMesh = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0, 0.012), new THREE.Vector2(0.018, 0.0115), new THREE.Vector2(0.027, 0.009),
      new THREE.Vector2(0.0315, 0.004), new THREE.Vector2(0.0315, 0), new THREE.Vector2(0, 0),
    ], 48),
    mats.aluminum,
  );
  lid.add(lidMesh);
  lid.position.set(0, HEAD_TOP + 0.054, BURR_Z);
  shell.add(lid);
  parts.lid = lid;
  parts.lidRestY = lid.position.y;

  // One-button control on the right flank of the head
  const button = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0065, 0.003, 24),
    new THREE.MeshStandardMaterial({ color: 0x2a2c2e, metalness: 0.5, roughness: 0.35, emissive: 0x3fa9ff, emissiveIntensity: 0 }),
  );
  button.rotation.z = Math.PI / 2;
  button.position.set(W / 2 + 0.001, 0.215, -0.01);
  shell.add(button);
  parts.button = button;

  // Chrome chute under the head
  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.07, 32), mats.chrome);
  chute.position.set(0, 0.166 - 0.035, BURR_Z);
  shell.add(chute);
  parts.chuteBottom = new THREE.Vector3(0, 0.096, BURR_Z);

  // Dosing cup sitting on the base plate (stays still while grinding)
  const cupGroup = new THREE.Group();
  const cupProfile = [
    [0, 0], [0.025, 0], [0.026, 0.002], [0.026, 0.088], [0.0245, 0.09], [0.0235, 0.088],
    [0.0235, 0.004], [0, 0.004],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const dosingCup = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 48), mats.stainless);
  cupGroup.add(dosingCup);
  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(0.023, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x5a3720, roughness: 0.95 }),
  );
  mound.scale.set(1, 0.001, 1);
  mound.position.y = 0.004;
  mound.visible = false;
  cupGroup.add(mound);
  cupGroup.position.set(0, 0.016, BURR_Z);
  group.add(cupGroup);
  parts.mound = mound;

  // Falling grounds stream
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.006, 1, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 1, transparent: true, opacity: 0.85 }),
  );
  stream.visible = false;
  stream.raycast = () => {};
  group.add(stream);
  parts.stream = stream;

  shell.traverse((o) => { o.userData.action = 'grinder'; });
  cupGroup.traverse((o) => { o.userData.action = 'grinder'; });
  parts.shell = shell;

  shadowAll(group);
  return { group, parts };
}

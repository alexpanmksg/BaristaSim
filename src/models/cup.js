import * as THREE from 'three';
import { mats, shadowAll } from '../materials.js';

// Espresso demitasse and its saucer, as separate objects.
// Cup origin = bottom of the cup; saucer origin = bottom of the saucer.
export const SAUCER_SEAT = 0.007; // height of the cup's base when it sits on the saucer
export const CUP_FILL_MIN = 0.009; // liquid surface height when empty (just above inner floor)
export const CUP_FILL_MAX = 0.031; // surface after a straight shot
export const CUP_MILK_MAX = 0.0485; // surface once topped up with milk (cortado)

const COFFEE = new THREE.Color(0x3b1f10);
const CORTADO = new THREE.Color(0x8c5a36);

function cremaTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, '#c48a55');
  grd.addColorStop(0.7, '#a8683a');
  grd.addColorStop(1, '#6e3e1e');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(80,40,15,${Math.random() * 0.25})`;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function latteArtTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  // Brown rim of crema, milk-white heart in the middle
  const grd = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  grd.addColorStop(0, '#b07444');
  grd.addColorStop(1, '#6a3a1a');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#f7efe2';
  g.shadowColor = 'rgba(160,110,70,0.9)';
  g.shadowBlur = 10;
  g.beginPath();
  g.moveTo(128, 205);
  g.bezierCurveTo(70, 160, 45, 120, 62, 88);
  g.bezierCurveTo(80, 56, 120, 62, 128, 96);
  g.bezierCurveTo(136, 62, 176, 56, 194, 88);
  g.bezierCurveTo(211, 120, 186, 160, 128, 205);
  g.fill();
  // The "pull-through" line at the bottom of the heart
  g.shadowBlur = 0;
  g.strokeStyle = '#f7efe2';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(128, 100);
  g.lineTo(128, 228);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCup() {
  const group = new THREE.Group();
  group.name = 'cup';

  // Saucer
  const saucerProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.03, 0),
    new THREE.Vector2(0.032, 0.002),
    new THREE.Vector2(0.034, 0.004),
    new THREE.Vector2(0.06, 0.008),
    new THREE.Vector2(0.065, 0.012),
    new THREE.Vector2(0.063, 0.013),
    new THREE.Vector2(0.04, 0.008),
    new THREE.Vector2(0, 0.007),
  ];
  const saucer = new THREE.Group();
  saucer.name = 'saucer';
  saucer.add(new THREE.Mesh(new THREE.LatheGeometry(saucerProfile, 48), mats.ceramic));

  // Cup body: outer wall up, lip, inner wall down (thick-walled demitasse)
  const cupProfile = [
    new THREE.Vector2(0, 0.0),
    new THREE.Vector2(0.018, 0.0),
    new THREE.Vector2(0.02, 0.002),
    new THREE.Vector2(0.026, 0.009),
    new THREE.Vector2(0.03, 0.023),
    new THREE.Vector2(0.032, 0.041),
    new THREE.Vector2(0.033, 0.051),
    new THREE.Vector2(0.031, 0.0525),
    new THREE.Vector2(0.027, 0.05),
    new THREE.Vector2(0.025, 0.033),
    new THREE.Vector2(0.021, 0.015),
    new THREE.Vector2(0.015, 0.0075),
    new THREE.Vector2(0, 0.007),
  ];
  const cupBody = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 48), mats.ceramic);
  group.add(cupBody);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 12, 24, Math.PI * 1.3), mats.ceramic);
  handle.rotation.z = -Math.PI * 0.65;
  handle.position.set(0.037, 0.029, 0);
  group.add(handle);

  // Liquid: a cone-ish frustum whose top radius follows the inner wall.
  const liquid = new THREE.Group();
  liquid.name = 'liquid';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40), mats.coffee);
  const crema = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40),
    new THREE.MeshStandardMaterial({ map: cremaTexture(), roughness: 0.45 }),
  );
  crema.rotation.x = -Math.PI / 2;
  const art = new THREE.Mesh(
    new THREE.CircleGeometry(1, 40),
    new THREE.MeshStandardMaterial({ map: latteArtTexture(), roughness: 0.4, transparent: true, opacity: 0 }),
  );
  art.rotation.x = -Math.PI / 2;
  art.rotation.z = Math.PI / 2; // heart points away from the handle
  liquid.add(body, crema, art);
  group.add(liquid);

  // Inner radius at a given height (linear interpolation of the inner wall)
  const inner = [
    [0.007, 0.015], [0.0075, 0.015], [0.015, 0.021], [0.033, 0.025], [0.05, 0.027],
  ];
  function innerRadius(h) {
    for (let i = 1; i < inner.length; i++) {
      if (h <= inner[i][0]) {
        const [h0, r0] = inner[i - 1];
        const [h1, r1] = inner[i];
        return r0 + ((h - h0) / (h1 - h0)) * (r1 - r0);
      }
    }
    return inner[inner.length - 1][1];
  }

  let level = 0;
  let milk = 0;
  function update() {
    const h = CUP_FILL_MIN + (CUP_FILL_MAX - CUP_FILL_MIN) * level + (CUP_MILK_MAX - CUP_FILL_MAX) * milk;
    const base = 0.0072;
    const height = Math.max(0.0005, h - base);
    const rTop = innerRadius(h) - 0.0005;
    body.geometry.dispose();
    body.geometry = new THREE.CylinderGeometry(rTop, 0.0148, height, 40);
    body.position.y = base + height / 2;
    crema.scale.setScalar(rTop);
    crema.position.y = h + 0.0002;
    art.scale.setScalar(rTop);
    art.position.y = h + 0.0004;
    liquid.visible = level > 0.01;
    // body/art materials are looked up live: the interaction layer swaps in copies
    body.material.color.lerpColors(COFFEE, CORTADO, milk);
  }
  function setFill(t) {
    level = Math.max(0, Math.min(1, t));
    if (level === 0) setArt(0, 0);
    update();
  }
  // milkT: how far the milk has topped the cup up; artT: how visible the heart is
  function setArt(milkT, artT) {
    milk = Math.max(0, Math.min(1, milkT));
    art.material.opacity = Math.max(0, Math.min(1, artT));
    art.visible = art.material.opacity > 0.01;
    update();
  }
  setFill(0);

  shadowAll(group);
  shadowAll(saucer);
  return {
    group,
    saucer,
    setFill,
    setArt,
    get fill() { return level; },
    get milk() { return milk; },
    rimHeight: 0.0525,
  };
}

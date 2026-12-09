import * as THREE from 'three';

// Brushed-metal look: a subtle streaked roughness map generated on a canvas.
function brushedTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#9a9a9a';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const y = Math.random() * 256;
    const v = 120 + Math.random() * 90;
    g.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    g.lineWidth = Math.random() * 1.2;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + (Math.random() - 0.5) * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const brushed = brushedTexture();

export const mats = {
  stainless: new THREE.MeshStandardMaterial({
    color: 0xd9dbde, metalness: 0.95, roughness: 0.32, roughnessMap: brushed,
  }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 1, roughness: 0.08 }),
  blackGloss: new THREE.MeshStandardMaterial({ color: 0x0e0e10, metalness: 0.1, roughness: 0.25 }),
  blackMatte: new THREE.MeshStandardMaterial({ color: 0x151517, metalness: 0.2, roughness: 0.6 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.9 }),
  insertWhite: new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.35 }),
  insertCopper: new THREE.MeshStandardMaterial({ color: 0xb8734a, metalness: 0.85, roughness: 0.3 }),
  aluminum: new THREE.MeshStandardMaterial({
    color: 0xb9bcc0, metalness: 0.7, roughness: 0.55, roughnessMap: brushed,
  }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.18 }),
  coffee: new THREE.MeshStandardMaterial({ color: 0x3b1f10, roughness: 0.25 }),
  crema: new THREE.MeshStandardMaterial({ color: 0xa8683a, roughness: 0.5 }),
  bean: new THREE.MeshStandardMaterial({ color: 0x4a2a17, roughness: 0.45 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.05, transmission: 0.9, thickness: 0.004,
    transparent: true, opacity: 0.35,
  }),
};

// Turn on shadows for every mesh in a group (transparent parts don't cast).
export function shadowAll(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = !o.material.transparent;
      o.receiveShadow = true;
    }
  });
  return obj;
}

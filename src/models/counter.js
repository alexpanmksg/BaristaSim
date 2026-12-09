import * as THREE from 'three';

export const COUNTER_TOP = 0.9;

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#7a4b2a';
  g.fillRect(0, 0, c.width, c.height);
  // Planks
  const plankH = 64;
  for (let p = 0; p < 4; p++) {
    const tint = 0.9 + Math.random() * 0.2;
    g.fillStyle = `rgba(${Math.floor(122 * tint)},${Math.floor(76 * tint)},${Math.floor(43 * tint)},1)`;
    g.fillRect(0, p * plankH, c.width, plankH);
    for (let i = 0; i < 60; i++) {
      const y = p * plankH + Math.random() * plankH;
      g.strokeStyle = `rgba(50,28,12,${0.08 + Math.random() * 0.15})`;
      g.lineWidth = 0.5 + Math.random() * 1.5;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= c.width; x += 64) {
        g.lineTo(x, y + Math.sin(x * 0.01 + i) * 2);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(30,15,5,0.6)';
    g.fillRect(0, p * plankH, c.width, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function tileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#d8d2c8';
  g.fillRect(0, 0, 512, 512);
  const tw = 128, th = 64;
  for (let row = 0; row < 512 / th; row++) {
    const off = (row % 2) * (tw / 2);
    for (let col = -1; col < 512 / tw + 1; col++) {
      const v = 225 + Math.random() * 20;
      g.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      g.fillRect(col * tw + off + 2, row * th + 2, tw - 4, th - 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 2);
  return t;
}

export function createCounter() {
  const group = new THREE.Group();

  const top = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.04, 0.7),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55 }),
  );
  top.position.set(0, COUNTER_TOP - 0.02, -0.02);
  top.receiveShadow = true;
  top.castShadow = true;

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(2.36, COUNTER_TOP - 0.04 - 0.1, 0.64),
    new THREE.MeshStandardMaterial({ color: 0x2e3b36, roughness: 0.7 }),
  );
  cabinet.position.set(0, 0.1 + (COUNTER_TOP - 0.14) / 2, -0.04);
  cabinet.receiveShadow = true;

  // Cabinet door seams + handles
  for (let i = -1; i <= 1; i++) {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(0.004, COUNTER_TOP - 0.2, 0.005),
      new THREE.MeshStandardMaterial({ color: 0x1a2320 }),
    );
    seam.position.set(i * 0.6, 0.1 + (COUNTER_TOP - 0.14) / 2, 0.282);
    group.add(seam);
  }
  for (let i = 0; i < 4; i++) {
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0xc9a66b, metalness: 0.9, roughness: 0.3 }),
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(-0.9 + i * 0.6, COUNTER_TOP - 0.12, 0.295);
    group.add(handle);
  }

  const kick = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.1, 0.58),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }),
  );
  kick.position.set(0, 0.05, -0.07);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 3.2),
    new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.4 }),
  );
  wall.position.set(0, 1.6, -0.37);
  wall.receiveShadow = true;

  // Simple floating shelf with a few jars on the wall
  const shelf = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.03, 0.2),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.6 }),
  );
  shelf.position.set(-0.55, 1.45, -0.27);
  shelf.castShadow = shelf.receiveShadow = true;
  group.add(shelf);
  const jarColors = [0x5b3a24, 0x2f1d12, 0x7d5536];
  jarColors.forEach((col, i) => {
    const jar = new THREE.Group();
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.14, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.85, roughness: 0.08, thickness: 0.01, transparent: true, opacity: 0.45 }),
    );
    const fill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.09, 20),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }),
    );
    fill.position.y = -0.02;
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.047, 0.047, 0.02, 24),
      new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.6 }),
    );
    lid.position.y = 0.08;
    jar.add(glass, fill, lid);
    jar.position.set(-0.95 + i * 0.14, 1.465 + 0.07, -0.27);
    jar.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(jar);
  });

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b2f27, roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  group.add(top, cabinet, kick, wall, floor);
  return group;
}

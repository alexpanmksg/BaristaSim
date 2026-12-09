import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function setupLighting(scene, renderer) {
  // Image-based lighting so chrome and stainless have something to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0xfff1e0, 0x3a2a20, 0.6);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff0dc, 2.2);
  key.position.set(1.2, 2.6, 1.6);
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -1.2;
  key.shadow.camera.right = 1.2;
  key.shadow.camera.top = 1.2;
  key.shadow.camera.bottom = -1.2;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 6;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  key.shadow.radius = 4;
  scene.add(key, key.target);

  // Warm pendant lamp over the bar.
  const lampGroup = new THREE.Group();
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.18, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x1f1a17, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }),
  );
  shade.position.y = 0.09;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc070, emissiveIntensity: 3 }),
  );
  bulb.position.y = 0.02;
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x111111 }),
  );
  cord.position.y = 0.78;
  const lampLight = new THREE.PointLight(0xffb866, 1.6, 3, 1.6);
  lampLight.position.y = -0.02;
  lampGroup.add(shade, bulb, cord, lampLight);
  lampGroup.position.set(0.1, 1.85, 0);
  scene.add(lampGroup);
}

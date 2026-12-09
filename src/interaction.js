import * as THREE from 'three';

// Hover highlight + click routing based on `userData.action` tags on meshes.
// Clickable meshes get their own material copies so a highlight only tints
// the hovered object rather than every object sharing that material.

const HIGHLIGHT = new THREE.Color(0x3a2410);
// Hovering the machine body hints at the lever, since that is what it triggers.
const HIGHLIGHT_ALIAS = { machine: 'lever' };

export function setupInteraction({ scene, camera, dom, onAction, isClickable }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const byAction = new Map(); // action -> Set(material)

  const cloneCache = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || !o.userData.action || o.userData.action === 'machine') return;
    const key = `${o.userData.action}:${o.material.uuid}`;
    if (!cloneCache.has(key)) {
      const m = o.material.clone();
      m.userData.baseEmissive = m.emissive ? m.emissive.clone() : null;
      cloneCache.set(key, m);
    }
    o.material = cloneCache.get(key);
    if (!byAction.has(o.userData.action)) byAction.set(o.userData.action, new Set());
    byAction.get(o.userData.action).add(o.material);
  });

  let hovered = null;
  function setHighlight(action, on) {
    const set = byAction.get(HIGHLIGHT_ALIAS[action] || action);
    if (!set) return;
    for (const m of set) {
      if (!m.emissive || !m.userData.baseEmissive) continue;
      // Leave self-lit parts (indicator lights, buttons) alone
      if (m.userData.baseEmissive.getHex() !== 0) continue;
      m.emissive.copy(on ? HIGHLIGHT : m.userData.baseEmissive);
    }
  }

  function pick(ev) {
    const r = dom.getBoundingClientRect();
    pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      const a = h.object.userData.action;
      if (a && isClickable(a)) return a;
      if (!a) return null; // something non-interactive is in front
    }
    return null;
  }

  dom.addEventListener('pointermove', (ev) => {
    const a = pick(ev);
    if (a !== hovered) {
      if (hovered) setHighlight(hovered, false);
      hovered = a;
      if (hovered) setHighlight(hovered, true);
      dom.style.cursor = hovered ? 'pointer' : '';
    }
  });

  // Only treat it as a click if the pointer barely moved (so orbit drags don't fire)
  let down = null;
  dom.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY }; });
  dom.addEventListener('pointerup', (ev) => {
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
    down = null;
    if (moved > 5) return;
    const a = pick(ev);
    if (a) onAction(a);
  });

  return {
    refreshHover() {
      if (hovered) setHighlight(hovered, true);
    },
  };
}

import * as THREE from '../../vendor/three.module.min.js';

let cachedTextures = null;

export function getCarTextures() {
  if (cachedTextures) return cachedTextures;

  // 1. Carbon-Fibre Twill Weave Texture
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 64;
  cfCanvas.height = 64;
  const cf = cfCanvas.getContext('2d');
  cf.fillStyle = '#12151c';
  cf.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const shift = (y / 8) % 2 === 0 ? 0 : 4;
      cf.fillStyle = '#242936';
      cf.fillRect((x + shift) % 64, y, 4, 4);
      cf.fillStyle = '#1a1f29';
      cf.fillRect((x + shift + 4) % 64, y + 4, 4, 4);
    }
  }
  const carbonMap = new THREE.CanvasTexture(cfCanvas);
  carbonMap.wrapS = THREE.RepeatWrapping;
  carbonMap.wrapT = THREE.RepeatWrapping;
  carbonMap.repeat.set(6, 6);
  carbonMap.colorSpace = THREE.SRGBColorSpace;

  // 2. Tyre Tread Bump/Pattern Texture (U = around circumference, V = across tread width)
  const trCanvas = document.createElement('canvas');
  trCanvas.width = 128;
  trCanvas.height = 128;
  const tr = trCanvas.getContext('2d');
  tr.fillStyle = '#16191f';
  tr.fillRect(0, 0, 128, 128);
  tr.strokeStyle = '#07080b';
  tr.lineWidth = 4;
  // Circumferential rain grooves along U (horizontal across canvas)
  for (const gy of [30, 64, 98]) {
    tr.beginPath();
    tr.moveTo(0, gy);
    tr.lineTo(128, gy);
    tr.stroke();
  }
  // Angled directional sipes across tread blocks
  tr.lineWidth = 3;
  for (let x = -16; x < 144; x += 16) {
    tr.beginPath();
    tr.moveTo(x, 6);
    tr.lineTo(x + 12, 58);
    tr.moveTo(x, 122);
    tr.lineTo(x + 12, 70);
    tr.stroke();
  }
  const tyreBumpMap = new THREE.CanvasTexture(trCanvas);
  tyreBumpMap.wrapS = THREE.RepeatWrapping;
  tyreBumpMap.wrapT = THREE.RepeatWrapping;
  tyreBumpMap.repeat.set(8, 1);

  // 3. Cross-Drilled Brake Rotor Texture
  const brCanvas = document.createElement('canvas');
  brCanvas.width = 128;
  brCanvas.height = 128;
  const br = brCanvas.getContext('2d');
  br.fillStyle = '#9aa4b2';
  br.fillRect(0, 0, 128, 128);
  const cx = 64, cy = 64;
  br.strokeStyle = '#6f7987';
  br.lineWidth = 1.5;
  for (let r = 24; r < 60; r += 6) {
    br.beginPath();
    br.arc(cx, cy, r, 0, Math.PI * 2);
    br.stroke();
  }
  br.fillStyle = '#1c222d';
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      const r = 26 + k * 8.5;
      const theta = ang + k * 0.11;
      br.beginPath();
      br.arc(cx + Math.cos(theta) * r, cy + Math.sin(theta) * r, 2.1, 0, Math.PI * 2);
      br.fill();
    }
  }
  const brakeDiscMap = new THREE.CanvasTexture(brCanvas);
  brakeDiscMap.colorSpace = THREE.SRGBColorSpace;

  // 4. Honeycomb Front Grille Mesh Texture
  const grCanvas = document.createElement('canvas');
  grCanvas.width = 64;
  grCanvas.height = 64;
  const gr = grCanvas.getContext('2d');
  gr.fillStyle = '#07090d';
  gr.fillRect(0, 0, 64, 64);
  gr.strokeStyle = '#252d3a';
  gr.lineWidth = 2;
  for (let y = 0; y <= 64; y += 8) {
    gr.beginPath();
    gr.moveTo(0, y);
    gr.lineTo(64, y);
    gr.stroke();
  }
  for (let x = 0; x <= 64; x += 8) {
    gr.beginPath();
    gr.moveTo(x, 0);
    gr.lineTo(x, 64);
    gr.stroke();
  }
  const grilleMap = new THREE.CanvasTexture(grCanvas);
  grilleMap.wrapS = THREE.RepeatWrapping;
  grilleMap.wrapT = THREE.RepeatWrapping;
  grilleMap.repeat.set(4, 2);
  grilleMap.colorSpace = THREE.SRGBColorSpace;

  for (const t of [carbonMap, tyreBumpMap, brakeDiscMap, grilleMap]) {
    t.userData = { shared: true };
  }
  cachedTextures = { carbonMap, tyreBumpMap, brakeDiscMap, grilleMap };
  return cachedTextures;
}

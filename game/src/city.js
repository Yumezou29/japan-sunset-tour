// The cities at dusk: blocks of buildings laid on a street grid around each centre, and thousands
// of street and window lights that switch on as the sun goes down, plus a scatter of village
// lights across the farmland. The lights are one additive point cloud, so they cost one draw.
import { CITIES, MAP } from './config.js';
import { createRandom } from './noise.js';

function lightTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,240,210,0.9)');
  grad.addColorStop(0.45, 'rgba(255,180,110,0.25)');
  grad.addColorStop(1, 'rgba(255,150,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Office windows at dusk: a dark facade with a scatter of warm and cool lit panes. */
function windowTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1c1622';
  g.fillRect(0, 0, 64, 128);
  const random = createRandom(5);
  for (let y = 4; y < 124; y += 8) {
    for (let x = 4; x < 60; x += 8) {
      const r = random();
      if (r < 0.45) continue;
      g.fillStyle = r < 0.8 ? 'rgba(255,196,120,0.9)' : r < 0.93 ? 'rgba(255,236,200,0.9)' : 'rgba(150,220,255,0.8)';
      g.fillRect(x, y, 5, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A gaussian-ish sample snapped to a street grid, so the lights fall in lines. */
function streetPoint(random, city) {
  const r = city.radius * Math.sqrt(-Math.log(1 - random() * 0.98)) * 0.42;
  const a = random() * Math.PI * 2;
  let x = city.x + Math.cos(a) * r;
  let z = city.z + Math.sin(a) * r;
  if (random() < 0.5) x = Math.round(x / 60) * 60;
  else z = Math.round(z / 60) * 60;
  return [x, z];
}

const PALETTE = [
  [1.0, 0.72, 0.38],
  [1.0, 0.86, 0.62],
  [0.95, 0.95, 1.0],
  [1.0, 0.62, 0.3],
  [0.6, 0.95, 1.0],
];

export function createCities(THREE, scene, groundHeight) {
  const random = createRandom(20261127);
  const positions = [];
  const colors = [];
  const pushLight = (x, y, z, c, k = 1) => {
    positions.push(x, y, z);
    colors.push(c[0] * k, c[1] * k, c[2] * k);
  };

  const boxes = [];
  for (const city of CITIES) {
    for (let i = 0; i < city.lights; i += 1) {
      const [x, z] = streetPoint(random, city);
      const g = groundHeight(x, z);
      if (g < 1) continue;
      const c = PALETTE[Math.floor(random() * (random() < 0.9 ? 2 : PALETTE.length))];
      pushLight(x, g + 3 + random() * 6, z, c, 0.75 + random() * 0.5);
    }
    const count = Math.round(city.lights * 0.32);
    for (let i = 0; i < count; i += 1) {
      const [x, z] = streetPoint(random, city);
      const g = groundHeight(x, z);
      if (g < 1) continue;
      const near = Math.exp(-(((x - city.x) ** 2 + (z - city.z) ** 2) / (city.radius * city.radius)) * 3);
      // Tokyo and Osaka rise into towers; Kyoto stays low around its temples.
      const tall = city.name === 'TOKYO' || city.name === 'OSAKA' ? 70 : city.name === 'KYOTO' ? 4 : 38;
      const h = (city.name === 'KYOTO' ? 5 : 8) + random() * (city.name === 'KYOTO' ? 7 : 14) + near * random() * tall;
      const w = 14 + random() * 18;
      boxes.push({ x, z, g, h, w, d: 14 + random() * 18 });
      // Window glow on the tallest ones.
      if (h > 30) pushLight(x, g + h * (0.4 + random() * 0.5), z, PALETTE[1], 0.9);
    }
  }
  // Villages and roads strung across the farmland.
  for (let i = 0; i < 2600; i += 1) {
    const x = MAP.minX + random() * (MAP.maxX - MAP.minX);
    const z = MAP.minZ + random() * (MAP.maxZ - MAP.minZ);
    const g = groundHeight(x, z);
    if (g < 3 || g > 320) continue;
    const cluster = random() < 0.7 ? 6 : 1;
    for (let k = 0; k < cluster; k += 1) {
      const lx = x + (random() - 0.5) * 120;
      const lz = z + (random() - 0.5) * 120;
      const lg = groundHeight(lx, lz);
      if (lg > 1) pushLight(lx, lg + 3, lz, PALETTE[0], 0.7);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const lights = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 26,
      map: lightTexture(THREE),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: true,
    }),
  );
  scene.add(lights);

  const buildings = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new THREE.MeshLambertMaterial({ color: 0x8a8098, emissive: 0xffffff, emissiveMap: windowTexture(THREE), emissiveIntensity: 1 }),
    boxes.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const tint = new THREE.Color();
  boxes.forEach((b, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.round(random() * 3) * Math.PI) / 2);
    s.set(b.w, b.h, b.d);
    p.set(b.x, b.g - 1, b.z);
    m.compose(p, q, s);
    buildings.setMatrixAt(i, m);
    tint.setHSL(0.72 + random() * 0.12, 0.08, 0.32 + random() * 0.25);
    buildings.setColorAt(i, tint);
  });
  scene.add(buildings);
  return { lights, buildings };
}

// The miniature island: one height function (coast, bays, the Japanese Alps, Mount Fuji, Lake Biwa,
// flat city plains and two reclaimed runway islands), sampled onto a grid that becomes the terrain
// mesh, its colours and the ground the flight model touches.
import { BAYS, CITIES, FUJI, LAKE_BIWA, MAP, RUNWAYS } from './config.js';
import { clamp, fbm, lerp, ridge, smoothstep, valueNoise } from './noise.js';

/** Signed distance from the edge of an ellipse, roughly in metres (negative inside). */
function ellipseDistance(x, z, e) {
  const nx = (x - e.x) / e.rx;
  const nz = (z - e.z) / e.rz;
  return (Math.sqrt(nx * nx + nz * nz) - 1) * Math.min(e.rx, e.rz);
}

/** Metres inland from the nearest shore; negative out at sea or in Lake Biwa. */
export function landDistance(x, z) {
  const south = 950 + 380 * Math.sin(x / 1900 + 1.3) + 240 * Math.sin(x / 830) + (fbm(x / 1400, 3.1, 4) - 0.5) * 700;
  let d = south - z;
  for (const bay of BAYS) d = Math.min(d, ellipseDistance(x, z, bay));
  const north = -6150 + 320 * Math.sin(x / 1300) + (fbm(x / 1700, 8.4, 4) - 0.5) * 800;
  d = Math.min(d, z - north);
  d = Math.min(d, 8350 + 300 * Math.sin(z / 900) - x, x + 8500 + 300 * Math.cos(z / 700));
  d = Math.min(d, ellipseDistance(x, z, LAKE_BIWA));
  return d;
}

/** How far outside a runway's island rectangle a point is (0 or less inside). */
function islandDistance(x, z, runway) {
  const dx = Math.abs(x - runway.x) - (runway.length / 2 + 170);
  const dz = Math.abs(z - runway.z) - (runway.width / 2 + 110);
  return Math.max(dx, dz);
}

/** How much of a city's flat plain covers this point, 0..1. */
export function cityWeight(x, z) {
  let w = 0;
  for (const city of CITIES) {
    const r2 = ((x - city.x) ** 2 + (z - city.z) ** 2) / (city.radius * city.radius);
    w = Math.max(w, Math.exp(-r2 * 1.6));
  }
  return w;
}

/** Terrain height in metres; sea level is 0. */
export function heightFunction(x, z) {
  const d = landDistance(x, z);
  let h;
  if (d < 0) {
    h = Math.max(-45, d * 0.08) - 2;
  } else {
    const shore = smoothstep(0, 520, d);
    const n = fbm(x / 2500, z / 2500, 5);
    const hills = 20 + 190 * n * n * (0.6 + fbm(x / 700, z / 700, 3));
    const alps = smoothstep(-1300, -3900, z) * (1 - 0.55 * smoothstep(-5200, -6000, z));
    const mountains = ridge(x / 2100, z / 2100, 5) * 980 * alps;
    h = 5 + shore * (hills + mountains);
    const flat = 1 - 0.93 * cityWeight(x, z);
    h = 5 + (h - 5) * flat;
    const fr = Math.hypot(x - FUJI.x, z - FUJI.z);
    h += FUJI.height * Math.exp(-Math.pow(fr / FUJI.radius, 1.42)) - 70 * Math.exp(-((fr / 85) ** 2));
  }
  for (const key of Object.keys(RUNWAYS)) {
    const runway = RUNWAYS[key];
    const m = 1 - smoothstep(0, 160, islandDistance(x, z, runway));
    if (m > 0) h = lerp(h, runway.y, m);
  }
  return h;
}

function srgb(hex) {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map((c) => Math.pow(c, 2.2));
}

const COLORS = {
  seabed: srgb(0x1b2733),
  sand: srgb(0xb59c74),
  paddy: srgb(0x66773a),
  harvest: srgb(0x9c8638),
  field: srgb(0x7d7a42),
  forest: srgb(0x2c4428),
  darkForest: srgb(0x223322),
  rock: srgb(0x6a5848),
  snow: srgb(0xf0e8f2),
  city: srgb(0x4d4855),
  apron: srgb(0x3a3a40),
};

function mix(out, a, b, t) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

/** The ground colour at a point, from its height, slope, shore distance and city cover. */
function groundColour(out, x, z, h, slope) {
  if (h < 0.3) {
    mix(out, COLORS.seabed, COLORS.sand, clamp((h + 6) / 6, 0, 1));
    return;
  }
  const patch = valueNoise(x / 150, z / 150);
  const lowland = patch < 0.4 ? COLORS.paddy : patch < 0.7 ? COLORS.field : COLORS.harvest;
  mix(out, COLORS.sand, lowland, smoothstep(5.5, 14, h));
  mix(out, out, COLORS.forest, smoothstep(40, 110, h) * (0.6 + 0.4 * fbm(x / 400, z / 400, 2)));
  mix(out, out, COLORS.darkForest, smoothstep(200, 420, h));
  mix(out, out, COLORS.rock, clamp(smoothstep(560, 820, h) + smoothstep(0.55, 1.1, slope), 0, 1));
  const snowLine = 860 + (valueNoise(x / 90, z / 90) - 0.5) * 140;
  mix(out, out, COLORS.snow, smoothstep(snowLine, snowLine + 70, h));
  const city = cityWeight(x, z);
  mix(out, out, COLORS.city, smoothstep(0.35, 0.8, city) * (0.7 + 0.3 * patch));
  for (const key of Object.keys(RUNWAYS)) {
    if (islandDistance(x, z, RUNWAYS[key]) < -40) mix(out, out, COLORS.apron, 0.85);
  }
}

/**
 * Sample the island onto the grid and build its mesh. Returns the mesh, the grid heights and
 * groundHeight(x, z), the bilinear height the flight model lands on.
 */
export function createTerrain(THREE) {
  const nx = Math.round((MAP.maxX - MAP.minX) / MAP.cell) + 1;
  const nz = Math.round((MAP.maxZ - MAP.minZ) / MAP.cell) + 1;
  const heights = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      heights[j * nx + i] = heightFunction(MAP.minX + i * MAP.cell, MAP.minZ + j * MAP.cell);
    }
  }

  const positions = new Float32Array(nx * nz * 3);
  const colors = new Float32Array(nx * nz * 3);
  const colour = [0, 0, 0];
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = MAP.minX + i * MAP.cell;
      const z = MAP.minZ + j * MAP.cell;
      const h = heights[k];
      const hx = heights[j * nx + Math.min(nx - 1, i + 1)] - heights[j * nx + Math.max(0, i - 1)];
      const hz = heights[Math.min(nz - 1, j + 1) * nx + i] - heights[Math.max(0, j - 1) * nx + i];
      const slope = Math.hypot(hx, hz) / (2 * MAP.cell);
      positions[k * 3] = x;
      positions[k * 3 + 1] = h;
      positions[k * 3 + 2] = z;
      groundColour(colour, x, z, h, slope);
      const shade = 0.88 + 0.12 * valueNoise(x / 37, z / 37);
      colors[k * 3] = colour[0] * shade;
      colors[k * 3 + 1] = colour[1] * shade;
      colors[k * 3 + 2] = colour[2] * shade;
    }
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let n = 0;
  for (let j = 0; j < nz - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      index[n++] = a; index[n++] = c; index[n++] = b;
      index[n++] = b; index[n++] = c; index[n++] = d;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = false;

  function groundHeight(x, z) {
    const fx = (x - MAP.minX) / MAP.cell;
    const fz = (z - MAP.minZ) / MAP.cell;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return -45;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const a = heights[j * nx + i];
    const b = heights[j * nx + i + 1];
    const c = heights[(j + 1) * nx + i];
    const d = heights[(j + 1) * nx + i + 1];
    // Match the mesh's own triangles (a-c-b and b-c-d) so the wheels meet the ground drawn.
    if (tx + tz <= 1) return a + (b - a) * tx + (c - a) * tz;
    return d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
  }

  return { mesh, heights, nx, nz, groundHeight };
}

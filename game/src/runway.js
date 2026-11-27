// The two island runways: painted asphalt (piano-key thresholds, centreline, touchdown zone and
// the 27 / 09 numbers), white edge lights, green threshold and red end lights, an approach light
// row out over the water with a sequenced strobe, and a four-lamp glide-slope indicator (PAPI)
// that shows red or white by the angle you see it from.
import { RUNWAYS } from './config.js';

function runwayTexture(THREE, runway) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2a30';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 900; i += 1) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 90},${Math.random() < 0.5 ? 0 : 80},90,0.12)`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 6, 2);
  }
  g.fillStyle = '#e8e4dc';
  // Side stripes.
  g.fillRect(0, 4, c.width, 2);
  g.fillRect(0, c.height - 6, c.width, 2);
  // Centreline dashes.
  for (let x = 90; x < c.width - 90; x += 40) g.fillRect(x, c.height / 2 - 1.5, 22, 3);
  // Piano keys at both ends, touchdown zone bars after them.
  for (const end of [0, 1]) {
    const x0 = end === 0 ? 8 : c.width - 8 - 40;
    for (let k = 0; k < 8; k += 1) {
      const y = 12 + k * 9.5;
      if (k === 4) continue;
      g.fillRect(x0, y, 40, 5);
    }
    const tz = end === 0 ? 120 : c.width - 120 - 30;
    for (const y of [22, 30, c.height - 34, c.height - 26]) g.fillRect(tz, y, 30, 4);
    const aim = end === 0 ? 210 : c.width - 210 - 56;
    for (const y of [16, c.height - 26]) g.fillRect(aim, y, 56, 10);
  }
  g.save();
  g.font = 'bold 34px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // "27" read by a pilot landing west (from the east end), "09" from the west end.
  g.translate(c.width - 78, c.height / 2);
  g.rotate(Math.PI / 2);
  g.fillText('27', 0, 0);
  g.restore();
  g.save();
  g.font = 'bold 34px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.translate(78, c.height / 2);
  g.rotate(-Math.PI / 2);
  g.fillText('09', 0, 0);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function dotTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function pointCloud(THREE, positions, colors, size, map) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ size, map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }),
  );
}

/** One runway's paint and lights; returns update(time, aircraftPosition). */
function buildRunway(THREE, scene, runway, dot) {
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(runway.length, runway.width),
    new THREE.MeshLambertMaterial({ map: runwayTexture(THREE, runway) }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(runway.x, runway.y + 0.06, runway.z);
  scene.add(surface);

  const east = runway.x + runway.length / 2;
  const west = runway.x - runway.length / 2;
  const half = runway.width / 2 + 1.5;
  const y = runway.y + 0.6;
  const pos = [];
  const col = [];
  for (let x = west; x <= east + 0.1; x += 60) {
    for (const s of [-1, 1]) {
      pos.push(x, y, runway.z + s * half);
      col.push(1, 0.92, 0.7);
    }
  }
  for (let k = -9; k <= 9; k += 1) {
    pos.push(east + 2, y, runway.z + (k / 9) * half);
    col.push(0.2, 1, 0.45);
    pos.push(west - 2, y, runway.z + (k / 9) * half);
    col.push(1, 0.15, 0.1);
  }
  // Approach light row: 600 m of bars over the water, a crossbar at 300 m.
  for (let d = 60; d <= 600; d += 30) {
    for (let k = -2; k <= 2; k += 1) {
      pos.push(east + d, y + d * 0.004, runway.z + k * 3);
      col.push(1, 0.95, 0.85);
    }
  }
  for (let k = -10; k <= 10; k += 1) {
    pos.push(east + 300, y + 1, runway.z + k * 3.5);
    col.push(1, 0.95, 0.85);
  }
  scene.add(pointCloud(THREE, pos, col, 5, dot));

  const rabbit = pointCloud(THREE, [east + 600, y + 2, runway.z], [1, 1, 1], 30, dot);
  scene.add(rabbit);

  // PAPI: four lamps left of the touchdown zone, inner lamp nearest the runway.
  const papiX = east - 300;
  const papi = [];
  for (let i = 0; i < 4; i += 1) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    lamp.position.set(papiX, y + 0.6, runway.z + half + 14 + i * 9);
    scene.add(lamp);
    papi.push(lamp);
  }
  const PAPI_ANGLES = [3.5, 3.17, 2.83, 2.5];

  return function update(time, aircraft) {
    const phase = (time * 2.2) % 1;
    rabbit.position.x = -phase * 560;
    const dx = aircraft.x - papiX;
    const dy = aircraft.y - y;
    const angle = (Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI;
    for (let i = 0; i < 4; i += 1) papi[i].material.color.setHex(angle > PAPI_ANGLES[i] ? 0xfff6e8 : 0xff2a1a);
  };
}

export function createRunways(THREE, scene) {
  const dot = dotTexture(THREE);
  const updates = Object.keys(RUNWAYS).map((key) => buildRunway(THREE, scene, RUNWAYS[key], dot));
  return {
    update(time, aircraft) {
      for (const update of updates) update(time, aircraft);
    },
  };
}

/** Where the aircraft is on a runway: along (0 at the east threshold, metres west), offset from the centreline. */
export function runwayFrame(runway, x, z) {
  return { along: runway.x + runway.length / 2 - x, offset: z - runway.z };
}

export function onRunway(runway, x, z) {
  return Math.abs(x - runway.x) <= runway.length / 2 && Math.abs(z - runway.z) <= runway.width / 2 + 2;
}

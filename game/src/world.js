// The world in one call: terrain, dusk sky and sea, cities, landmarks and runways, plus the two
// questions the flight model asks of it: how high is the ground here, and what is it.
import { RUNWAYS } from './config.js';
import { createTerrain } from './terrain.js';
import { createSky } from './sky.js';
import { createCities } from './city.js';
import { createLandmarks } from './landmarks.js';
import { createRunways, onRunway } from './runway.js';

export function createWorld(THREE) {
  const scene = new THREE.Scene();
  const terrain = createTerrain(THREE);
  scene.add(terrain.mesh);
  const sky = createSky(THREE, scene);
  createCities(THREE, scene, terrain.groundHeight);
  const landmarks = createLandmarks(THREE, scene, terrain.groundHeight);
  const runways = createRunways(THREE, scene);

  /** 'runway', 'flat' (the paved island round it), 'water' or 'rough'. */
  function surfaceAt(x, z) {
    for (const key of Object.keys(RUNWAYS)) {
      const r = RUNWAYS[key];
      if (onRunway(r, x, z)) return 'runway';
      if (Math.abs(x - r.x) < r.length / 2 + 130 && Math.abs(z - r.z) < r.width / 2 + 70) return 'flat';
    }
    return terrain.groundHeight(x, z) < 0.2 ? 'water' : 'rough';
  }

  return {
    scene,
    terrain,
    groundHeight: terrain.groundHeight,
    surfaceAt,
    update(time, aircraftPosition, cameraPosition) {
      sky.update(time, cameraPosition);
      landmarks.blink(time);
      runways.update(time, aircraftPosition);
    },
  };
}

// A mission's run: its lantern rings (drawn in 3D, flown through in order), the clock, the finish
// (a full stop on the runway, or the last ring) and the debrief: points for time, touchdown,
// centreline, airframe and fuel, and an S to C rank.
import { RING_RADIUS, RUNWAYS, TOUCHDOWN } from './config.js';
import { clamp } from './noise.js';
import { runwayFrame } from './runway.js';

export const PHASE_FLYING = 'flying';
export const PHASE_COMPLETE = 'complete';
export const PHASE_CRASHED = 'crashed';

function ringMaterials(THREE) {
  return {
    next: new THREE.MeshBasicMaterial({ color: 0xffd060 }),
    later: new THREE.MeshBasicMaterial({ color: 0xc0603a, transparent: true, opacity: 0.55 }),
    lantern: new THREE.MeshBasicMaterial({ color: 0xff6a2a }),
    lanternDim: new THREE.MeshBasicMaterial({ color: 0x8a3a24 }),
  };
}

/** Rings face along the route: from the previous ring (or the start) toward the next. */
function buildRings(THREE, scene, mission) {
  const mats = ringMaterials(THREE);
  const rings = [];
  let prev = new THREE.Vector3(mission.start.x, mission.start.y, mission.start.z);
  mission.rings.forEach((spec, i) => {
    const centre = new THREE.Vector3(spec.x, spec.y, spec.z);
    const after = mission.rings[i + 1];
    const toward = after ? new THREE.Vector3(after.x, after.y, after.z) : centre.clone().add(centre.clone().sub(prev));
    const normal = toward.clone().sub(prev).setY(0).normalize();
    const group = new THREE.Group();
    group.position.copy(centre);
    group.lookAt(centre.clone().add(normal));
    const torus = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 2.2, 8, 48), mats.later);
    group.add(torus);
    const lanterns = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 5, 8), mats.lanternDim);
      lantern.position.set(Math.cos(a) * (RING_RADIUS + 4), Math.sin(a) * (RING_RADIUS + 4), 0);
      group.add(lantern);
      lanterns.push(lantern);
    }
    scene.add(group);
    rings.push({ spec, centre, normal, group, torus, lanterns });
    prev = centre;
  });
  return { rings, mats };
}

export function createMissionRun(THREE, scene, mission) {
  const { rings, mats } = buildRings(THREE, scene, mission);
  const run = {
    mission,
    phase: PHASE_FLYING,
    ringIndex: 0,
    time: 0,
    lastSide: null,
    result: null,
    message: null,
    rings,
  };

  function paint(time) {
    rings.forEach((ring, i) => {
      const passed = i < run.ringIndex;
      ring.group.visible = !passed;
      const next = i === run.ringIndex;
      ring.torus.material = next ? mats.next : mats.later;
      for (const l of ring.lanterns) l.material = next ? mats.lantern : mats.lanternDim;
      if (next) ring.group.scale.setScalar(1 + Math.sin(time * 4) * 0.03);
      else ring.group.scale.setScalar(1);
    });
  }
  paint(0);

  /** The point the pilot should fly at next: a ring, or the runway threshold. */
  function target() {
    if (run.ringIndex < rings.length) return rings[run.ringIndex].centre;
    if (mission.finish === 'land') {
      const r = RUNWAYS[mission.runway];
      return new THREE.Vector3(r.x + r.length / 2, r.y, r.z);
    }
    return null;
  }

  /** Advance the clock and check rings; returns a short message when something happened. */
  function update(state, dt, time) {
    paint(time);
    if (run.phase !== PHASE_FLYING) return null;
    run.time += dt;
    if (state.crashed) {
      run.phase = PHASE_CRASHED;
      run.result = { crashed: true, reason: state.crashReason };
      return state.crashReason;
    }
    let said = null;
    if (run.ringIndex < rings.length) {
      const ring = rings[run.ringIndex];
      const rel = state.position.clone().sub(ring.centre);
      const side = rel.dot(ring.normal);
      if (run.lastSide !== null && run.lastSide < 0 && side >= 0) {
        const radial = rel.addScaledVector(ring.normal, -side).length();
        if (radial <= RING_RADIUS + 2) {
          run.ringIndex += 1;
          run.lastSide = null;
          said = `RING ${run.ringIndex}/${rings.length}  ${ring.spec.label}`;
          if (run.ringIndex === rings.length && mission.finish === 'ring') finish(state);
          else if (run.ringIndex === rings.length) said += '  ·  LAND ON RUNWAY 27';
          return said;
        }
        said = 'MISSED, COME ROUND AGAIN';
      }
      run.lastSide = side;
    } else if (mission.finish === 'land' && state.onGround) {
      const ground = Math.hypot(state.velocity.x, state.velocity.z);
      if (ground < 1.5) finish(state);
    }
    return said;
  }

  function finish(state) {
    run.phase = PHASE_COMPLETE;
    const par = mission.par;
    const timePts = Math.round(220 * clamp((par * 1.5 - run.time) / (par * 0.75), 0, 1));
    const hullPts = Math.round(100 * Math.max(0, state.hull) / 100);
    const fuelPts = Math.round(80 * state.fuel / mission.fuel);
    let landingPts = 0;
    let touchdown = null;
    if (mission.finish === 'land' && state.touchdown) {
      const runway = RUNWAYS[mission.runway];
      const frame = runwayFrame(runway, state.touchdown.x, state.touchdown.z);
      const sink = state.touchdown.sink;
      const softness = sink <= TOUCHDOWN.soft ? 1 : sink <= TOUCHDOWN.firm ? 0.7 : sink <= TOUCHDOWN.hard ? 0.4 : 0.15;
      const centre = 1 - clamp(Math.abs(frame.offset) / (runway.width / 2), 0, 1) * 0.6;
      const zone = frame.along > 150 && frame.along < 600 ? 1 : 0.75;
      landingPts = Math.round(250 * softness * centre * zone);
      touchdown = { sink, offset: frame.offset, along: frame.along };
    } else if (mission.finish === 'ring') {
      landingPts = Math.round(150 * state.fuel / mission.fuel) + 100;
    }
    const total = 350 + timePts + landingPts + hullPts + fuelPts;
    const rank = total >= 900 ? 'S' : total >= 780 ? 'A' : total >= 620 ? 'B' : 'C';
    run.result = { crashed: false, time: run.time, timePts, landingPts, hullPts, fuelPts, total, rank, touchdown };
  }

  function dispose() {
    for (const ring of rings) scene.remove(ring.group);
  }

  return { run, update, target, dispose };
}

/** Clock text m:ss.t */
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// The screenshot scenes behind ?shot=NAME: each puts the aircraft at a real moment of a mission
// (its position, attitude, speed and the ring it is flying to), picks the view, then lets the
// flight model run for a second so the controls, propeller and camera settle as in play.
import { MISSIONS } from './config.js';

export const SHOTS = {
  skytree: { mission: 'tour', ring: 0, view: 'chase', x: 7080, z: -60, y: 232, heading: 0.22, pitch: 0.02, bank: -0.18, speed: 62, throttle: 0.72, orbit: 0.42, distance: 19, message: 'RING 1/8 AHEAD · SKYTREE' },
  fuji: { mission: 'tour', ring: 3, view: 'cockpit', x: 5000, z: -250, y: 700, heading: 0.28, pitch: 0.02, bank: 0.08, speed: 70, throttle: 0.7, message: 'FUJI SOUTH AHEAD · KEEP 620 m' },
  kyoto: { mission: 'tour', ring: 6, view: 'chase', x: -3080, z: -1600, y: 190, heading: 0.02, pitch: -0.1, bank: 0.1, speed: 62, throttle: 0.55, orbit: 0.0, distance: 30, height: 0.5, message: null },
  osaka: { mission: 'tour', ring: 8, view: 'chase', x: -3700, z: 1450, y: 118, heading: 0.0, pitch: -0.03, bank: 0.0, speed: 38, throttle: 0.32, flaps: 1, orbit: -0.55, distance: 22, height: 0.18, message: 'FINAL · RUNWAY 27 · 2.2 km · ON GLIDE PATH' },
};

/** Set the aircraft state to a shot's pose. */
export function stageShot(THREE, name, state) {
  const shot = SHOTS[name] ?? SHOTS.skytree;
  const q = new THREE.Quaternion();
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - shot.heading);
  const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), shot.pitch);
  const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -shot.bank);
  q.copy(yaw).multiply(pitch).multiply(roll);
  state.quaternion.copy(q);
  state.position.set(shot.x, shot.y, shot.z);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  state.velocity.copy(forward).multiplyScalar(shot.speed);
  state.throttle = shot.throttle;
  state.rpm = shot.throttle;
  state.flaps = shot.flaps ?? 0;
  state.onGround = false;
  state.fuel = name === 'osaka' ? 41 : name === 'kyoto' ? 52 : name === 'fuji' ? 74 : 93;
  return shot;
}

export function shotMissionIndex(name) {
  const shot = SHOTS[name] ?? SHOTS.skytree;
  return MISSIONS.findIndex((m) => m.id === shot.mission);
}

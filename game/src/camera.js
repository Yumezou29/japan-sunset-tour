// Two views. Chase: a camera on a soft spring behind and above the aircraft that lags a little in
// turns, leans only part of the way into a bank (so the horizon stays readable) and never dips
// under the ground. Cockpit: the pilot's eye under the canopy, the cowl and wings in view.
import { clamp } from './noise.js';

export const VIEW_CHASE = 'chase';
export const VIEW_COCKPIT = 'cockpit';

export function createCameraRig(THREE, camera, groundHeight) {
  const forward = new THREE.Vector3();
  const up = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();
  const smoothLook = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const eye = new THREE.Vector3(0, 0.95, -0.35);
  let view = VIEW_CHASE;
  let primed = false;

  return {
    get view() {
      return view;
    },
    setView(next) {
      view = next;
      primed = false;
    },
    toggle() {
      this.setView(view === VIEW_CHASE ? VIEW_COCKPIT : VIEW_CHASE);
    },
    /** Place the camera for this frame. `orbit` swings a chase camera around (title screen, shots). */
    update(state, aircraft, dt, orbit = 0, distance = 24, height = 0.26) {
      forward.set(0, 0, -1).applyQuaternion(state.quaternion);
      up.set(0, 1, 0).applyQuaternion(state.quaternion);
      if (view === VIEW_COCKPIT) {
        camera.position.copy(eye).applyQuaternion(state.quaternion).add(state.position);
        camera.quaternion.copy(state.quaternion);
        camera.fov = 68;
        camera.updateProjectionMatrix();
        aircraft.root.visible = true;
        return;
      }
      camera.fov = 58;
      camera.updateProjectionMatrix();
      const flat = forward.clone().setY(forward.y * 0.5).normalize();
      if (orbit !== 0) flat.applyAxisAngle(worldUp, orbit);
      desired.copy(state.position).addScaledVector(flat, -distance).addScaledVector(worldUp, distance * height).addScaledVector(up, 1.5);
      const floor = groundHeight(desired.x, desired.z);
      desired.y = Math.max(desired.y, Math.max(floor, 0) + 3);
      const k = primed ? 1 - Math.exp(-dt * 5.5) : 1;
      camera.position.lerp(desired, k);
      look.copy(state.position).addScaledVector(forward, 14).addScaledVector(worldUp, 1.5);
      if (!primed) smoothLook.copy(look);
      smoothLook.lerp(look, primed ? 1 - Math.exp(-dt * 9) : 1);
      camera.up.copy(worldUp).lerp(up, clamp(0.3, 0, 1)).normalize();
      camera.lookAt(smoothLook);
      primed = true;
      aircraft.root.visible = true;
    },
  };
}

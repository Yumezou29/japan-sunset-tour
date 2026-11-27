// The flight model: lift from angle of attack (with a stall past the critical angle), induced and
// parasite drag, thrust from the throttle while there is fuel, wind with gusts, weathervane
// stability, control authority that fades with airspeed, and the wheels: rolling, braking,
// touchdown grading and the crash and damage rules. One fixed step at a time, no rendering here.
import { PLANE, TOUCHDOWN } from './config.js';
import { clamp, valueNoise } from './noise.js';

export const EVENT_TOUCHDOWN = 1;
export const EVENT_CRASH = 2;
export const EVENT_STALL = 4;
export const EVENT_FUEL_OUT = 8;
export const EVENT_DAMAGE = 16;

const G = 9.81;

/** A fresh aircraft state from a mission start. */
export function createFlightState(THREE, start, fuel) {
  // Heading 0 points west (-x) and positive turns north: the model's nose is -z, so turn it left.
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - start.heading);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  return {
    position: new THREE.Vector3(start.x, start.y, start.z),
    velocity: forward.clone().multiplyScalar(start.speed),
    quaternion: q,
    throttle: start.throttle,
    rpm: start.throttle,
    fuel,
    hull: 100,
    flaps: start.onGround ? 0.5 : 0,
    brakes: false,
    onGround: start.onGround,
    crashed: false,
    stalled: false,
    alpha: 0,
    gForce: 1,
    verticalSpeed: 0,
    touchdown: null,
    lastSink: 0,
    controls: { pitch: 0, roll: 0, yaw: 0 },
  };
}

/** Scratch vectors, so a step allocates nothing. */
function scratch(THREE) {
  return {
    forward: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    air: new THREE.Vector3(),
    airHat: new THREE.Vector3(),
    lift: new THREE.Vector3(),
    force: new THREE.Vector3(),
    tmp: new THREE.Vector3(),
    inv: new THREE.Quaternion(),
    dq: new THREE.Quaternion(),
    axis: new THREE.Vector3(),
    local: new THREE.Vector3(),
  };
}

export function createFlightModel(THREE, world) {
  const s = scratch(THREE);

  /**
   * Advance one step. `input` holds pitch, roll, yaw (-1..1), throttle 0..1 and brakes. `wind` is
   * the mission's wind {x, z, gust}. Returns event bits.
   */
  function step(state, input, wind, dt, time) {
    if (state.crashed) return 0;
    let events = 0;
    const { forward, up, right, air, airHat, lift, force, tmp } = s;
    forward.set(0, 0, -1).applyQuaternion(state.quaternion);
    up.set(0, 1, 0).applyQuaternion(state.quaternion);
    right.set(1, 0, 0).applyQuaternion(state.quaternion);

    // Air relative to the aircraft: its velocity minus the wind, gusts from slow noise.
    const gx = (valueNoise(time * 0.35, 3.7) - 0.5) * 2 * wind.gust;
    const gz = (valueNoise(time * 0.31, 9.2) - 0.5) * 2 * wind.gust;
    const gy = (valueNoise(time * 0.5, 1.3) - 0.5) * wind.gust * 0.6;
    const windScale = state.onGround ? 0.3 : clamp((state.position.y - world.groundHeight(state.position.x, state.position.z)) / 40, 0.3, 1);
    air.copy(state.velocity).sub(tmp.set((wind.x + gx) * windScale, gy * windScale, (wind.z + gz) * windScale));
    const speed = air.length();
    airHat.copy(air).multiplyScalar(speed > 0.01 ? 1 / speed : 0);

    // Angle of attack and sideslip in the body frame.
    s.inv.copy(state.quaternion).invert();
    s.local.copy(air).applyQuaternion(s.inv);
    const alpha = Math.atan2(-s.local.y, -s.local.z);
    const beta = Math.atan2(s.local.x, -s.local.z);
    state.alpha = alpha;

    const q = 0.5 * PLANE.airDensity * speed * speed;
    let cl;
    const a = Math.abs(alpha);
    if (a < PLANE.stallAlpha) cl = PLANE.liftSlope * alpha;
    else cl = Math.sign(alpha) * PLANE.liftSlope * PLANE.stallAlpha * Math.max(0.35, 1 - (a - PLANE.stallAlpha) * 3.2);
    cl += state.flaps * PLANE.flapLift * (a < PLANE.stallAlpha + 0.05 ? 1 : 0.4);
    const wasStalled = state.stalled;
    state.stalled = !state.onGround && a > PLANE.stallAlpha && speed > 8;
    if (state.stalled && !wasStalled) events |= EVENT_STALL;

    // Lift perpendicular to the airflow, in the plane of the wings' up.
    lift.copy(up).addScaledVector(airHat, -up.dot(airHat));
    if (lift.lengthSq() > 1e-6) lift.normalize();
    force.set(0, -PLANE.mass * G, 0);
    force.addScaledVector(lift, q * PLANE.wingArea * cl);
    const cd = PLANE.cd0 + PLANE.induced * cl * cl + state.flaps * PLANE.flapDrag + (state.stalled ? 0.12 : 0);
    force.addScaledVector(airHat, -q * PLANE.wingArea * cd);
    // Side force from sideslip: the fuselage pushes the air back into line.
    force.addScaledVector(right, -q * 2.4 * Math.sin(beta));

    // Engine.
    const hullFactor = 0.55 + 0.45 * (state.hull / 100);
    const throttle = state.fuel > 0 ? input.throttle : 0;
    state.throttle = input.throttle;
    state.rpm += (throttle - state.rpm) * Math.min(1, dt * 1.8);
    const propEfficiency = clamp(1 - speed / 170, 0.2, 1);
    force.addScaledVector(forward, PLANE.maxThrust * state.rpm * propEfficiency * hullFactor * (1 + 0.35 * (1 - propEfficiency)));
    if (state.fuel > 0) {
      state.fuel = Math.max(0, state.fuel - PLANE.fuelBurn * (0.08 + state.rpm) * dt);
      if (state.fuel === 0) events |= EVENT_FUEL_OUT;
    }

    // Ground: wheels roll along the runway, brakes and rolling friction slow them.
    if (state.onGround) {
      const normalLoad = Math.max(0, PLANE.mass * G - Math.max(0, q * PLANE.wingArea * cl));
      force.y += Math.max(0, -force.y);
      const along = tmp.set(state.velocity.x, 0, state.velocity.z);
      const groundSpeed = along.length();
      if (groundSpeed > 0.05) {
        const decel = (input.brakes ? PLANE.brake : 0.25) * (normalLoad / (PLANE.mass * G) + 0.15);
        force.addScaledVector(along.normalize(), -Math.min(decel * PLANE.mass, (groundSpeed / dt) * PLANE.mass));
      }
      // Wheels resist sideways slip strongly.
      const side = state.velocity.dot(right);
      force.addScaledVector(right, -side * PLANE.mass * 4);
    }

    state.velocity.addScaledVector(force, dt / PLANE.mass);
    // Load factor: the non-gravity force along the aircraft's up, in g (the wheels carry 1 g).
    state.gForce = state.onGround ? 1 : (force.dot(up) + PLANE.mass * G * up.y) / (PLANE.mass * G);

    // Rotation: pilot rates scaled by authority, plus the airframe's own urge to point into the wind.
    const authority = clamp((speed - 12) / 38, 0.08, 1) * (0.6 + 0.4 * state.hull / 100);
    const pitchIn = input.pitch * PLANE.pitchRate * authority;
    let rollFix = 0;
    const rollIn = input.roll * PLANE.rollRate * authority;
    let yawIn = input.yaw * PLANE.yawRate * authority;
    let pitchRate = pitchIn;
    if (!state.onGround) {
      // Auto-trim: hands off, the nose settles at the angle of attack that holds level flight at
      // this speed (never past 85% of the stall), so the stick commands changes, not the hold.
      const needed = (1.05 * PLANE.mass * G) / Math.max(q * PLANE.wingArea, 1) - state.flaps * PLANE.flapLift;
      const trimAlpha = clamp(needed / PLANE.liftSlope, -0.02, PLANE.stallAlpha * 0.85);
      pitchRate += -(alpha - trimAlpha) * clamp(speed / 30, 0, 2.2) * 0.9;
      yawIn += beta * clamp(speed / 30, 0, 2.2) * 1.1;
      // Bank turns the nose with the lift; a slight roll-off near the stall.
      if (state.stalled) pitchRate -= 0.35;
      // Gentle spiral stability: with the stick centred, a moderate bank eases back toward level.
      const bank = getBank(state, s);
      if (Math.abs(input.roll) < 0.05 && Math.abs(bank) < 1.3) rollFix = -bank * 0.3;
      // With the stick centred and the wings roughly level, the path eases back to level flight.
      if (Math.abs(input.pitch) < 0.05 && Math.abs(bank) < 1.0 && !state.stalled) {
        const path = Math.asin(clamp(state.velocity.y / Math.max(speed, 1), -1, 1));
        pitchRate += -path * 1.1 * Math.cos(bank);
      }
    } else {
      // Nose wheel steering and the tail resting until rotation speed.
      yawIn = input.yaw * 0.6 + input.roll * 0.25;
      if (speed < 26) pitchRate = Math.min(pitchRate, 0) - getPitch(state, s) * 2;
    }
    state.controls.pitch = input.pitch;
    state.controls.roll = input.roll;
    state.controls.yaw = input.yaw;
    s.axis.set(pitchRate, -yawIn, -(rollIn + rollFix));
    const angle = s.axis.length() * dt;
    if (angle > 0) {
      s.dq.setFromAxisAngle(s.axis.normalize(), angle);
      state.quaternion.multiply(s.dq).normalize();
    }
    if (state.onGround) levelWings(state, s, dt);

    state.position.addScaledVector(state.velocity, dt);
    state.verticalSpeed = state.velocity.y;

    // Contact.
    const nowGround = world.groundHeight(state.position.x, state.position.z);
    const clearance = state.position.y - PLANE.gearHeight - nowGround;
    if (nowGround < 0.2 && state.position.y < 0.6) {
      return events | crash(state, 'Ditched in the sea');
    }
    if (clearance <= 0) {
      const surface = world.surfaceAt(state.position.x, state.position.z);
      const sink = -state.velocity.y;
      const pitch = getPitch(state, s);
      const bank = getBank(state, s);
      if (!state.onGround) {
        state.lastSink = sink;
        if (surface === 'runway' || surface === 'flat') {
          if (sink > TOUCHDOWN.hard * 1.6 || Math.abs(bank) > 0.5 || pitch < -0.18) return events | crash(state, 'Crashed on landing');
          if (sink > TOUCHDOWN.hard) {
            state.hull -= 35;
            events |= EVENT_DAMAGE;
          } else if (sink > TOUCHDOWN.firm) {
            state.hull -= 12;
            events |= EVENT_DAMAGE;
          }
          state.onGround = true;
          state.touchdown = { sink, surface, x: state.position.x, z: state.position.z, speed, bank };
          events |= EVENT_TOUCHDOWN;
        } else {
          return events | crash(state, surface === 'water' ? 'Ditched in the sea' : 'Flew into the ground');
        }
      }
      state.position.y = nowGround + PLANE.gearHeight;
      if (state.velocity.y < 0) state.velocity.y = 0;
      if (state.hull <= 0) return events | crash(state, 'Airframe failed');
    } else if (state.onGround && clearance > 0.4) {
      state.onGround = false;
    }
    if (state.onGround && world.surfaceAt(state.position.x, state.position.z) === 'rough' && Math.hypot(state.velocity.x, state.velocity.z) > 12) {
      return events | crash(state, 'Ran off into rough ground');
    }

    if (speed > PLANE.neverExceed) {
      state.hull -= (speed - PLANE.neverExceed) * 0.6 * dt;
      events |= EVENT_DAMAGE;
      if (state.hull <= 0) return events | crash(state, 'Overspeed: the wings came off');
    }
    if (Math.abs(state.gForce) > 6.5) {
      state.hull -= (Math.abs(state.gForce) - 6.5) * 8 * dt;
      events |= EVENT_DAMAGE;
    }
    return events;
  }

  function crash(state, reason) {
    state.crashed = true;
    state.crashReason = reason;
    state.velocity.set(0, 0, 0);
    state.rpm = 0;
    return EVENT_CRASH;
  }

  return { step };
}

/** Nose angle above the horizon, radians. */
export function getPitch(state, s) {
  const f = s.tmp.set(0, 0, -1).applyQuaternion(state.quaternion);
  return Math.asin(clamp(f.y, -1, 1));
}

/** Bank angle, radians, positive right wing down. */
export function getBank(state, s) {
  const r = s.axis.set(1, 0, 0).applyQuaternion(state.quaternion);
  const u = s.local.set(0, 1, 0).applyQuaternion(state.quaternion);
  return Math.atan2(-r.y, u.y);
}

/** Compass heading in degrees, 0 = north, 90 = east, 270 = west. */
export function getHeading(THREE, quaternion) {
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(quaternion);
  const deg = (Math.atan2(f.x, -f.z) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** On the wheels the wings settle level. */
function levelWings(state, s, dt) {
  const bank = getBank(state, s);
  const f = s.forward.set(0, 0, -1).applyQuaternion(state.quaternion);
  s.dq.setFromAxisAngle(f, -bank * Math.min(1, dt * 6));
  state.quaternion.premultiply(s.dq).normalize();
}

export { G };

// Boot and the one loop. The world is built once; a mission run (rings, clock, result) and an
// aircraft state are made fresh for each flight. The game moves between four screens: title
// (mission select over a live fly-by), flying, paused and debrief. Physics runs in fixed 1/60 s
// steps; the renderer draws the 3D view and the HUD canvas paints over it.
//
// ?shot=skytree|fuji|kyoto|osaka stages that screenshot scene, then sets window.__shotReady.
import { BEST_KEY, MISSIONS, STEP } from './config.js';
import { createWorld } from './world.js';
import { createAircraft } from './aircraft.js';
import { createFlightModel, createFlightState, EVENT_CRASH, EVENT_DAMAGE, EVENT_STALL, EVENT_TOUCHDOWN, EVENT_FUEL_OUT } from './flight.js';
import { createCameraRig, VIEW_CHASE, VIEW_COCKPIT } from './camera.js';
import { createMissionRun, PHASE_COMPLETE, PHASE_CRASHED } from './mission.js';
import { buildMapImage, drawFlightHud, readout } from './hud.js';
import { drawDebrief, drawPause, drawTitle } from './screens.js';
import { createAudio } from './audio.js';
import { ACTION_CAMERA, ACTION_CONFIRM, ACTION_DOWN, ACTION_FLAPS, ACTION_MENU, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_UP, createInput } from './input.js';
import { SHOTS, shotMissionIndex, stageShot } from './shots.js';

const THREE = window.THREE;
const SCREEN_TITLE = 'title';
const SCREEN_FLYING = 'flying';
const SCREEN_PAUSED = 'paused';
const SCREEN_DEBRIEF = 'debrief';
const MAX_FRAME = 0.25;

const canvas = document.getElementById('view');
const hudCanvas = document.getElementById('hud');
const status = document.getElementById('status');
const hud = hudCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 40000);

const world = createWorld(THREE);
const aircraft = createAircraft(THREE);
world.scene.add(aircraft.root);
const flight = createFlightModel(THREE, world);
const rig = createCameraRig(THREE, camera, world.groundHeight);
const mapImage = buildMapImage(world.terrain);
const audio = createAudio();

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const dpr = Math.min(window.devicePixelRatio, 2);
  hudCanvas.width = Math.round(w * dpr);
  hudCanvas.height = Math.round(h * dpr);
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off (private windows): bests then last this visit only.
  }
}

let missionRun = null;
let state = null;

/** Start a fresh flight of mission `index`. */
function beginMission(index) {
  if (missionRun) missionRun.dispose();
  const mission = MISSIONS[index];
  missionRun = createMissionRun(THREE, world.scene, mission);
  state = createFlightState(THREE, mission.start, mission.fuel);
  return mission;
}

function syncAircraft(dt, time) {
  aircraft.root.position.copy(state.position);
  aircraft.root.quaternion.copy(state.quaternion);
  aircraft.update(dt, time, state.controls, state.rpm, rig.view === VIEW_COCKPIT);
}

function render(time, view, message) {
  world.update(time, state.position, camera.position);
  renderer.render(world.scene, camera);
  const W = window.innerWidth;
  const H = window.innerHeight;
  hud.clearRect(0, 0, W, H);
  return { W, H, readout: () => readout(THREE, state, missionRun, camera, view, world, message) };
}

function runShot(name) {
  const index = shotMissionIndex(name);
  beginMission(index);
  const shot = stageShot(THREE, name, state);
  missionRun.run.ringIndex = shot.ring;
  missionRun.run.time = { skytree: 21.4, fuji: 96.8, kyoto: 201.3, osaka: 262.7 }[name] ?? 0;
  rig.setView(shot.view === 'cockpit' ? VIEW_COCKPIT : VIEW_CHASE);
  const wind = { x: 0, z: 0, gust: 0 };
  const input = { pitch: 0, roll: 0, yaw: 0, throttle: shot.throttle, brakes: false };
  // Hold the pose for a moment: the camera settles and the propeller turns; the attitude is reset each step.
  const pose = { q: state.quaternion.clone(), v: state.velocity.clone(), p: state.position.clone() };
  let time = 30;
  for (let i = 0; i < 60; i += 1) {
    flight.step(state, input, wind, STEP, time);
    state.quaternion.copy(pose.q);
    state.velocity.copy(pose.v);
    state.position.copy(pose.p);
    state.controls.roll = shot.bank > 0 ? 0.25 : shot.bank < 0 ? -0.25 : 0;
    state.controls.pitch = 0.1;
    syncAircraft(STEP, time);
    rig.update(state, aircraft, STEP, shot.orbit ?? 0, shot.distance ?? 24, shot.height ?? 0.26);
    time += STEP;
  }
  state.stalled = false;
  state.gForce = 1 + Math.abs(shot.bank) * 0.3;
  let painted = 0;
  function paint() {
    const frame = render(time, rig.view, shot.message);
    drawFlightHud(hud, frame.W, frame.H, frame.readout(), mapImage, time);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(hudCanvas);
  let screen = SCREEN_TITLE;
  let selected = 0;
  let missionIndex = 0;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let message = null;
  let messageUntil = 0;
  let endAt = 0;
  let titleClock = 0;

  const announce = (m) => {
    status.textContent = m;
  };
  const say = (m, seconds = 3) => {
    message = m;
    messageUntil = time + seconds;
    announce(m);
  };

  function titleFlyby() {
    // A fly-by past the broadcast tower with the sun behind: the plane cruises, the camera circles.
    beginMission(0);
    stageShot(THREE, 'skytree', state);
    rig.setView(VIEW_CHASE);
    titleClock = 0;
  }

  function startFlight(index) {
    missionIndex = index;
    const mission = beginMission(index);
    input.setThrottle(mission.start.throttle);
    rig.setView(VIEW_CHASE);
    accumulator = 0;
    screen = SCREEN_FLYING;
    say(mission.start.onGround ? `${mission.jp} · Full throttle (R), lift off at 110 km/h (S)` : `${mission.jp} · ${mission.brief}`, 6);
  }

  function endFlight() {
    const result = missionRun.run.result;
    if (result && !result.crashed) {
      const id = missionRun.run.mission.id;
      if (!best[id] || result.total > best[id].total) {
        best[id] = { total: result.total, rank: result.rank, time: result.time };
        saveBest(best);
      }
      audio.complete();
    }
    screen = SCREEN_DEBRIEF;
    announce(result.crashed ? `Mission failed: ${result.reason}` : `Complete. Rank ${result.rank}, ${result.total} points.`);
  }

  function handleActions() {
    const a = input.takeActions();
    if (a) audio.start();
    if (a & ACTION_MUTE) audio.toggleMute();
    if (screen === SCREEN_TITLE) {
      if (a & ACTION_UP) selected = (selected + MISSIONS.length - 1) % MISSIONS.length;
      if (a & ACTION_DOWN) selected = (selected + 1) % MISSIONS.length;
      if (a & ACTION_CONFIRM) startFlight(selected);
      return;
    }
    if (a & ACTION_MENU && screen !== SCREEN_FLYING) {
      screen = SCREEN_TITLE;
      titleFlyby();
      return;
    }
    if (a & ACTION_RESTART) {
      startFlight(missionIndex);
      return;
    }
    if (screen === SCREEN_FLYING) {
      if (a & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
      if (a & ACTION_CAMERA) rig.toggle();
      if (a & ACTION_FLAPS) {
        state.flaps = state.flaps >= 1 ? 0 : state.flaps + 0.5;
        say(state.flaps === 0 ? 'FLAPS UP' : state.flaps === 0.5 ? 'FLAPS HALF' : 'FLAPS FULL', 1.5);
      }
    } else if (screen === SCREEN_PAUSED && a & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_FLYING;
      announce('Flying.');
    }
  }

  window.addEventListener('keydown', (e) => {
    if (screen !== SCREEN_TITLE) return;
    const n = Number.parseInt(e.key, 10);
    if (n >= 1 && n <= MISSIONS.length) {
      selected = n - 1;
      audio.start();
      startFlight(selected);
    }
  });

  function stepFlight() {
    const controls = input.read(STEP);
    const events = flight.step(state, controls, missionRun.run.mission.wind, STEP, time);
    if (events & EVENT_STALL) {
      audio.stall();
      say('STALL · push the nose down', 2);
    }
    if (events & EVENT_TOUCHDOWN) {
      audio.touchdown(state.touchdown.sink);
      const sink = state.touchdown.sink;
      say(`TOUCHDOWN ${sink.toFixed(1)} m/s · ${sink < 1.2 ? 'BUTTER' : sink < 2.6 ? 'FIRM' : 'HARD'}${state.touchdown.surface === 'runway' ? '' : ' · OFF THE RUNWAY'} · brake with B`, 4);
    }
    if (events & EVENT_FUEL_OUT) say('ENGINE OUT · NO FUEL · GLIDE IT IN', 4);
    if (events & EVENT_DAMAGE && state.hull < 60 && state.hull > 0 && !(events & EVENT_TOUCHDOWN)) say(`AIRFRAME ${Math.round(state.hull)}%`, 1.5);
    if (events & EVENT_CRASH) audio.crash();
    const said = missionRun.update(state, STEP, time);
    if (said) {
      if (said.startsWith('RING')) audio.ring();
      say(said, 3);
    }
    const phase = missionRun.run.phase;
    if ((phase === PHASE_COMPLETE || phase === PHASE_CRASHED) && endAt === 0) endAt = time + (phase === PHASE_CRASHED ? 2.2 : 1.2);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_FLYING) {
      accumulator += dt;
      while (accumulator >= STEP) {
        stepFlight();
        time += STEP;
        accumulator -= STEP;
      }
      if (endAt && time >= endAt) {
        endAt = 0;
        endFlight();
      }
    } else if (screen === SCREEN_TITLE) {
      time += dt;
      titleClock += dt;
      state.position.addScaledVector(state.velocity, dt);
      if (titleClock > 26) titleFlyby();
    } else {
      time += screen === SCREEN_DEBRIEF ? dt : 0;
    }
    if (message && time > messageUntil) message = null;
    syncAircraft(dt, time);
    const orbit = screen === SCREEN_TITLE ? 0.9 + titleClock * 0.06 : screen === SCREEN_DEBRIEF ? time * 0.15 : 0;
    rig.update(state, aircraft, dt, orbit, screen === SCREEN_TITLE ? 30 : 24);
    audio.update(state.rpm, state.velocity.length(), screen === SCREEN_FLYING && !state.crashed);
    const f = render(time, rig.view, message);
    if (screen === SCREEN_TITLE) drawTitle(hud, f.W, f.H, selected, best);
    else {
      if (screen !== SCREEN_DEBRIEF) drawFlightHud(hud, f.W, f.H, f.readout(), mapImage, time);
      if (screen === SCREEN_PAUSED) drawPause(hud, f.W, f.H);
      if (screen === SCREEN_DEBRIEF) drawDebrief(hud, f.W, f.H, missionRun.run.mission, missionRun.run.result);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_FLYING) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  titleFlyby();
  announce('Japan Sunset Tour. Choose a mission with 1 to 3, or press Enter.');
  requestAnimationFrame(frame);
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot && SHOTS[shot]) runShot(shot);
else runGame();

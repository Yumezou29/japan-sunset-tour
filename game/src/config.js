// Every fixed number of the game in one place: the miniature map of Japan (metres, x runs east,
// z runs south, y is up), its cities and landmarks, the two runways, the aircraft's numbers and
// the three missions. Nothing here changes while the game runs.

/** Fixed physics step, seconds. */
export const STEP = 1 / 60;

/** The map's extent and the terrain grid's spacing. */
export const MAP = {
  minX: -8800,
  maxX: 8800,
  minZ: -6800,
  maxZ: 3200,
  cell: 50,
};

/** Low sun in the west-south-west, a hand above the horizon: the whole tour flies toward it. */
export const SUN = { x: -0.93, y: 0.085, z: 0.36 };

/** Cities flatten the hills around them and fill with lit streets at dusk. */
export const CITIES = [
  { name: 'TOKYO', jp: '東京', x: 6400, z: -100, radius: 1500, lights: 2600 },
  { name: 'YOKOHAMA', jp: '横浜', x: 6200, z: 900, radius: 700, lights: 700 },
  { name: 'NAGOYA', jp: '名古屋', x: 200, z: -200, radius: 900, lights: 1100 },
  { name: 'KYOTO', jp: '京都', x: -3600, z: -1500, radius: 900, lights: 900 },
  { name: 'OSAKA', jp: '大阪', x: -5700, z: -200, radius: 1300, lights: 2200 },
  { name: 'KOBE', jp: '神戸', x: -7200, z: -300, radius: 600, lights: 600 },
];

/** Bays cut into the southern coast: Tokyo Bay, Ise Bay, Osaka Bay. */
export const BAYS = [
  { x: 6900, z: 1250, rx: 900, rz: 1300 },
  { x: 300, z: 900, rx: 650, rz: 900 },
  { x: -6500, z: 1000, rx: 1250, rz: 1250 },
];

export const FUJI = { x: 2600, z: -1700, height: 1050, radius: 1000 };
export const LAKE_BIWA = { x: -2700, z: -3000, rx: 520, rz: 1250 };

/** Runways sit on reclaimed islands in the two big bays; both run east-west. */
export const RUNWAYS = {
  tokyo: { name: 'HANEDA-BAY 27', x: 7050, z: 1350, length: 1500, width: 46, y: 4 },
  osaka: { name: 'KANSAI-BAY 27', x: -6650, z: 1450, length: 1600, width: 46, y: 4 },
};

export const LANDMARKS = {
  skytree: { x: 6550, z: -420 },
  tokyoTower: { x: 6050, z: 220 },
  pagoda: { x: -3720, z: -1430 },
  torii: { x: -3420, z: -1640 },
  kinkaku: { x: -3950, z: -1880 },
  castle: { x: -4700, z: 250 },
};

/** The aircraft: a two-seat sport monoplane, about a tonne. */
export const PLANE = {
  mass: 1050,
  wingArea: 16,
  airDensity: 1.0,
  maxThrust: 3300,
  cd0: 0.028,
  induced: 0.055,
  liftSlope: 5.2,
  stallAlpha: 0.27,
  flapLift: 0.45,
  flapDrag: 0.025,
  pitchRate: 0.95,
  rollRate: 2.3,
  yawRate: 0.45,
  gearHeight: 1.7,
  fuelBurn: 0.22, // percent per second at full throttle
  neverExceed: 150, // m/s
  brake: 6.5, // m/s² on the wheels
};

/** Touchdown limits, metres per second of sink. */
export const TOUCHDOWN = { soft: 1.2, firm: 2.6, hard: 4.5 };

/**
 * The three missions. Each lists its start (position, heading in radians, speed, throttle), its
 * fuel, its wind, the rings to fly in order and how it ends: on a landing, or at the last ring.
 * Heading 0 points west (-x), positive turns toward north (-z).
 */
export const MISSIONS = [
  {
    id: 'tour',
    title: 'SUNSET TOUR',
    jp: '夕焼け横断',
    brief: 'Take off from Tokyo Bay, fly west through 8 lantern rings over the lit landmarks, land in Osaka Bay before dark.',
    start: { x: 7700, z: 1350, y: 4 + 1.7, heading: 0, speed: 0, throttle: 0, onGround: true },
    fuel: 100,
    wind: { x: 2, z: -1, gust: 1.5 },
    finish: 'land',
    runway: 'osaka',
    par: 300,
    rings: [
      { x: 6640, z: -230, y: 210, label: 'SKYTREE' },
      { x: 5900, z: 140, y: 170, label: 'TOKYO TOWER' },
      { x: 4300, z: -650, y: 420, label: 'SAGAMI' },
      { x: 2600, z: -500, y: 620, label: 'FUJI SOUTH' },
      { x: 300, z: -450, y: 380, label: 'NAGOYA' },
      { x: -2400, z: -1700, y: 330, label: 'BIWA SHORE' },
      { x: -3580, z: -1560, y: 190, label: 'KYOTO GATE' },
      { x: -4250, z: 880, y: 175, label: 'OSAKA CASTLE' },
    ],
  },
  {
    id: 'fuji',
    title: 'FUJI CIRCUIT',
    jp: '富士一周',
    brief: 'One lap of Mount Fuji through 6 rings on 35% fuel. Climbing burns fuel; diving is free. Beat 2:00.',
    start: { x: 4300, z: -900, y: 520, heading: -0.4, speed: 72, throttle: 0.75, onGround: false },
    fuel: 35,
    wind: { x: -3, z: 2, gust: 3 },
    finish: 'ring',
    par: 120,
    rings: [
      { x: 3000, z: -300, y: 560, label: 'SOUTH FACE' },
      { x: 1500, z: -1100, y: 760, label: 'WEST RIDGE' },
      { x: 1600, z: -2600, y: 940, label: 'NORTH WIND' },
      { x: 2800, z: -3150, y: 820, label: 'FIVE LAKES' },
      { x: 3900, z: -2200, y: 980, label: 'SUMMIT EAST' },
      { x: 3500, z: -900, y: 500, label: 'HOME GATE' },
    ],
  },
  {
    id: 'final',
    title: 'KANSAI FINAL',
    jp: '関西最終進入',
    brief: 'Gusty crosswind, 4 km out. Fly the approach rings, put it on the centreline and stop on the runway.',
    start: { x: -2300, z: 900, y: 330, heading: -0.25, speed: 58, throttle: 0.45, onGround: false },
    fuel: 25,
    wind: { x: 0, z: -7, gust: 4 },
    finish: 'land',
    runway: 'osaka',
    par: 110,
    rings: [
      { x: -3700, z: 1300, y: 230, label: 'OUTER MARKER' },
      { x: -4900, z: 1440, y: 130, label: 'INNER MARKER' },
    ],
  },
];

export const RING_RADIUS = 50;
export const BEST_KEY = 'japan-sunset-tour.best';

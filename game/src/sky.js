// Dusk: the sky dome (indigo overhead, a gold-to-rose band at the horizon, the sun's disc in the
// west), the scene's two lights, fog in the horizon's colour, a sea that throws back a path of
// sunlight, and a few flat cloud banks lit pink from below.
import { SUN } from './config.js';
import { createRandom } from './noise.js';

export const FOG_COLOR = 0xd98a6a;

export function sunDirection(THREE) {
  return new THREE.Vector3(SUN.x, SUN.y, SUN.z).normalize();
}

const SKY_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const SKY_FRAGMENT = `
uniform vec3 uSun;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  float toward = dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSun.x, 0.0, uSun.z))) * 0.5 + 0.5;
  vec3 zenith = vec3(0.10, 0.11, 0.30);
  vec3 mid = mix(vec3(0.42, 0.28, 0.52), vec3(0.78, 0.40, 0.42), toward);
  vec3 horizon = mix(vec3(0.85, 0.50, 0.50), vec3(1.0, 0.62, 0.30), toward * toward);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.16, h));
  col = mix(col, zenith, smoothstep(0.12, 0.75, h));
  float s = max(dot(d, uSun), 0.0);
  col += vec3(1.0, 0.55, 0.25) * pow(s, 12.0) * 0.55;
  col += vec3(1.0, 0.75, 0.45) * pow(s, 90.0) * 0.8;
  col += vec3(1.0, 0.85, 0.6) * smoothstep(0.9990, 0.9995, s) * 1.6;
  if (d.y < 0.0) col = mix(col, vec3(0.42, 0.26, 0.30), smoothstep(0.0, -0.15, d.y));
  gl_FragColor = vec4(col, 1.0);
}`;

const SEA_VERTEX = `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SEA_FRAGMENT = `
uniform vec3 uSun;
uniform vec3 uFog;
uniform float uTime;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vWorld;
void main() {
  vec3 v = normalize(vWorld - cameraPosition);
  vec2 p = vWorld.xz;
  float t = uTime;
  vec3 n = normalize(vec3(
    sin(p.x * 0.031 + t * 1.1) * 0.05 + sin(p.x * 0.11 + p.y * 0.07 + t * 1.7) * 0.03,
    1.0,
    sin(p.y * 0.027 + t * 0.9) * 0.05 + sin(p.y * 0.13 - p.x * 0.05 + t * 2.1) * 0.03));
  vec3 r = reflect(v, n);
  float fres = 0.08 + 0.92 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  vec3 deep = vec3(0.07, 0.09, 0.18);
  vec3 sky = mix(vec3(0.85, 0.45, 0.42), vec3(0.30, 0.22, 0.45), clamp(r.y * 3.0, 0.0, 1.0));
  vec3 col = mix(deep, sky, fres);
  float glint = pow(max(dot(r, uSun), 0.0), 220.0);
  col += vec3(1.0, 0.7, 0.4) * glint * 2.2;
  col += vec3(1.0, 0.55, 0.3) * pow(max(dot(r, uSun), 0.0), 18.0) * 0.25;
  float dist = length(vWorld - cameraPosition);
  float f = smoothstep(uFogNear, uFogFar, dist);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

/** Build the sky, lights, fog, sea and clouds; returns what the loop animates each frame. */
export function createSky(THREE, scene) {
  const sun = sunDirection(THREE);
  const fog = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.Fog(fog, 2500, 15000);
  scene.background = fog;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: sun } },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.scale.setScalar(30000);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const sunLight = new THREE.DirectionalLight(0xffa868, 2.3);
  sunLight.position.copy(sun).multiplyScalar(10000);
  scene.add(sunLight);
  scene.add(new THREE.HemisphereLight(0xa08ac8, 0x4a3438, 1.5));

  const seaUniforms = {
    uSun: { value: sun },
    uFog: { value: new THREE.Color(FOG_COLOR).convertLinearToSRGB() },
    uTime: { value: 0 },
    uFogNear: { value: 2500 },
    uFogFar: { value: 15000 },
  };
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000, 1, 1),
    new THREE.ShaderMaterial({ uniforms: seaUniforms, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  scene.add(sea);

  const clouds = createClouds(THREE, scene, sun);

  return {
    sun,
    update(time, cameraPosition) {
      sky.position.copy(cameraPosition);
      seaUniforms.uTime.value = time;
      sea.position.x = Math.round(cameraPosition.x / 1000) * 1000;
      sea.position.z = Math.round(cameraPosition.z / 1000) * 1000;
      clouds.rotation.y = time * 0.0004;
    },
  };
}

/** A soft cloud puff painted on a canvas, lit on its lower, sunward edge. */
function cloudTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const random = createRandom(7);
  for (let i = 0; i < 40; i += 1) {
    const x = 40 + random() * 176;
    const y = 50 + random() * 40 - Math.abs(x - 128) * 0.12;
    const r = 18 + random() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,214,200,0.55)');
    grad.addColorStop(0.6, 'rgba(240,170,170,0.25)');
    grad.addColorStop(1, 'rgba(200,140,160,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClouds(THREE, scene, sun) {
  const group = new THREE.Group();
  const material = new THREE.SpriteMaterial({ map: cloudTexture(THREE), transparent: true, depthWrite: false, fog: true });
  const random = createRandom(11);
  for (let i = 0; i < 70; i += 1) {
    const sprite = new THREE.Sprite(material);
    const x = -9000 + random() * 18000;
    const z = -7000 + random() * 10000;
    sprite.position.set(x, 1300 + random() * 900, z);
    const s = 700 + random() * 1400;
    sprite.scale.set(s, s * 0.32, 1);
    group.add(sprite);
  }
  scene.add(group);
  return group;
}

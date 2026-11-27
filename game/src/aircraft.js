// The aircraft model: "Akane", a two-seat low-wing sport plane in cream with a vermilion sunset
// stripe. Its ailerons, elevator and rudder move with the controls, the propeller spins with the
// engine, and the navigation lights (red left, green right, white tail) and strobes are lit.
// Local axes: forward is -z, up is +y, right is +x; the wheels touch at y = -1.7.

function phong(THREE, color, extra = {}) {
  return new THREE.MeshPhongMaterial({ color, shininess: 45, specular: 0x886655, ...extra });
}

function part(THREE, parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A control surface hinged on its leading edge, so it pivots where a real one does. */
function hinged(THREE, parent, w, h, d, material, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.z = d / 2;
  pivot.add(mesh);
  parent.add(pivot);
  return pivot;
}

export function createAircraft(THREE) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cream = phong(THREE, 0xf2e8d6);
  const red = phong(THREE, 0xd8381c);
  const dark = phong(THREE, 0x26242a);
  const metal = phong(THREE, 0x9a9aa4, { shininess: 90, specular: 0xffffff });
  const glass = new THREE.MeshPhongMaterial({ color: 0x1a1c2a, specular: 0xffc8a0, shininess: 120, transparent: true, opacity: 0.85 });

  // Fuselage: a tapered tube from cowl to tail, nose forward (-z).
  const fuselage = new THREE.CylinderGeometry(0.42, 0.78, 6.4, 14, 1);
  fuselage.rotateX(Math.PI / 2);
  part(THREE, body, fuselage, cream, 0, 0, 0.6);
  const stripe = new THREE.CylinderGeometry(0.5, 0.8, 4.6, 14, 1, true, Math.PI * 0.32, Math.PI * 0.36);
  stripe.rotateX(Math.PI / 2);
  part(THREE, body, stripe, red, 0, 0.01, 0.2).scale.set(1.02, 1.02, 1);
  part(THREE, body, stripe.clone().rotateZ(Math.PI * 0.68 - Math.PI * 0.0), red, 0, 0.01, 0.2).scale.set(1.02, 1.02, 1);
  const cowl = new THREE.CylinderGeometry(0.8, 0.74, 1.3, 16, 1);
  cowl.rotateX(Math.PI / 2);
  part(THREE, body, cowl, red, 0, 0, -3.1);
  const spinner = new THREE.ConeGeometry(0.34, 0.8, 14);
  spinner.rotateX(-Math.PI / 2);
  part(THREE, body, spinner, metal, 0, 0, -4.1);
  const canopy = part(THREE, body, new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0.55, -0.6);
  canopy.scale.set(0.95, 0.9, 2.3);

  // Wings with a little dihedral, red tips, hinged ailerons.
  const ailerons = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.4, -0.38, -0.6);
    wing.rotation.z = side * 0.06;
    body.add(wing);
    part(THREE, wing, new THREE.BoxGeometry(4.9, 0.16, 1.55), cream, side * 2.45, 0, 0);
    part(THREE, wing, new THREE.BoxGeometry(0.9, 0.17, 1.56), red, side * 4.5, 0, 0);
    ailerons.push(hinged(THREE, wing, 1.9, 0.1, 0.42, cream, side * 3.4, 0, 0.78));
  }

  // Tail: stabiliser with elevator, fin with rudder and a red rising-sun stripe.
  const tail = new THREE.Group();
  tail.position.set(0, 0.15, 3.55);
  body.add(tail);
  part(THREE, tail, new THREE.BoxGeometry(3.4, 0.1, 0.75), cream, 0, 0, 0);
  const elevator = hinged(THREE, tail, 3.2, 0.08, 0.45, red, 0, 0, 0.38);
  part(THREE, tail, new THREE.BoxGeometry(0.1, 1.35, 0.95), cream, 0, 0.7, 0.05);
  const rudder = hinged(THREE, tail, 0.08, 1.3, 0.45, red, 0, 0.72, 0.53);

  // Fixed tricycle gear: wheels meet the ground at y = -1.7.
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12);
  wheel.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-1.25, -0.2], [1.25, -0.2], [0, -2.6]]) {
    const strut = part(THREE, body, new THREE.BoxGeometry(0.08, 1.2, 0.12), metal, x * 0.85, -0.95, z);
    strut.rotation.z = x === 0 ? 0 : -Math.sign(x) * 0.18;
    part(THREE, body, wheel, dark, x, -1.36, z);
    part(THREE, body, new THREE.BoxGeometry(0.28, 0.32, 0.7), cream, x, -1.25, z);
  }

  // Propeller: two blades and a faint disc that shows at speed.
  const prop = new THREE.Group();
  prop.position.set(0, 0, -3.85);
  body.add(prop);
  const blades = part(THREE, prop, new THREE.BoxGeometry(0.16, 3.2, 0.05), dark, 0, 0, 0);
  const disc = part(THREE, prop, new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: 0x302a2a, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0.02);

  // Lights.
  const lamp = (color, x, y, z, r = 0.12) => part(THREE, body, new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color }), x, y, z);
  lamp(0xff2a20, -5.05, -0.08, -0.6);
  lamp(0x30ff70, 5.05, -0.08, -0.6);
  lamp(0xffffff, 0, 1.42, 4.05, 0.1);
  const strobes = [lamp(0xffffff, -5.05, -0.08, -0.2, 0.1), lamp(0xffffff, 5.05, -0.08, -0.2, 0.1)];
  const beacon = lamp(0xff3020, 0, -0.82, 0.4, 0.13);
  const glowTex = makeGlowTexture(THREE);
  const halo = (color, x, y, z, s) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(s);
    body.add(sprite);
    return sprite;
  };
  halo(0xff3020, -5.05, -0.08, -0.6, 1.4);
  halo(0x30ff70, 5.05, -0.08, -0.6, 1.4);
  const landingLight = halo(0xfff2d8, 0, -0.45, -1.6, 2.2);
  const strobeHalos = [halo(0xffffff, -5.1, -0.08, -0.2, 3.5), halo(0xffffff, 5.1, -0.08, -0.2, 3.5)];

  let propAngle = 0;
  return {
    root,
    body,
    /** Animate controls, propeller and lights; `controls` are -1..1, `rpm` 0..1; the prop hides from the pilot's seat. */
    update(dt, time, controls, rpm, cockpit = false) {
      propAngle += dt * (8 + rpm * 70);
      prop.rotation.z = propAngle;
      disc.material.opacity = 0.04 + rpm * 0.12;
      blades.visible = rpm < 0.3 && !cockpit;
      disc.visible = !cockpit;
      ailerons[0].rotation.x = controls.roll * 0.35;
      ailerons[1].rotation.x = -controls.roll * 0.35;
      elevator.rotation.x = -controls.pitch * 0.4;
      rudder.rotation.y = controls.yaw * 0.45;
      const flash = time % 1.2 < 0.06;
      for (const s of strobes) s.visible = flash;
      for (const s of strobeHalos) s.visible = flash;
      beacon.visible = time % 1 < 0.5;
      landingLight.visible = true;
    },
  };
}

function makeGlowTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

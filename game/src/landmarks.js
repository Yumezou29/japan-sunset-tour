// The lit landmarks along the route, each a simple model whose silhouette reads at a glance:
// the broadcast tower in Tokyo's east with its violet lattice, the orange lattice tower, Kyoto's
// five-storey pagoda, the great vermilion gate, the gold pavilion on its pond and Osaka's castle.
// Every one is lit for dusk with emissive materials, and each carries a red warning lamp.
import { LANDMARKS } from './config.js';

function mat(THREE, color, emissive = 0x000000, intensity = 1) {
  return new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: intensity });
}

function glow(THREE, color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: true });
}

function add(group, geometry, material, x, y, z, ry = 0) {
  const mesh = new THREE_REF.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  group.add(mesh);
  return mesh;
}

let THREE_REF = null;

/** Red aircraft-warning lamps that blink; collected so the loop can blink them together. */
const warningLamps = [];

function warningLamp(THREE, group, y, size = 3) {
  const lamp = add(group, new THREE.SphereGeometry(size, 8, 6), glow(THREE, 0xff2a1a), 0, y, 0);
  warningLamps.push(lamp);
  return lamp;
}

/** The tall broadcast tower: tapering white shaft, violet LED lattice, two gold-lit decks. */
function broadcastTower(THREE) {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(5, 17, 230, 12, 1), mat(THREE, 0xd8d4e4, 0x3a2a70, 0.6), 0, 115, 0);
  const lattice = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 18, 230, 12, 14), new THREE.MeshBasicMaterial({ color: 0xb08cff, wireframe: true }));
  lattice.position.y = 115;
  g.add(lattice);
  add(g, new THREE.CylinderGeometry(15, 13, 12, 16), mat(THREE, 0x403a50, 0xffc860, 0.9), 0, 150, 0);
  add(g, new THREE.CylinderGeometry(15.5, 15.5, 2, 16), glow(THREE, 0xfff0b0), 0, 156, 0);
  add(g, new THREE.CylinderGeometry(10, 9, 8, 16), mat(THREE, 0x403a50, 0xffd27a, 0.9), 0, 210, 0);
  add(g, new THREE.CylinderGeometry(10.5, 10.5, 1.5, 16), glow(THREE, 0xfff0b0), 0, 214, 0);
  add(g, new THREE.CylinderGeometry(1.4, 4.2, 60, 8), mat(THREE, 0xe8e4f0, 0x6040a0, 0.5), 0, 260, 0);
  warningLamp(THREE, g, 292, 3.2);
  warningLamp(THREE, g, 216, 2.2).position.x = 11;
  return g;
}

/** The orange-and-white lattice tower: four-sided taper, two decks, floodlit. */
function latticeTower(THREE) {
  const g = new THREE.Group();
  const orange = mat(THREE, 0xff6a20, 0xff5a10, 0.75);
  const white = mat(THREE, 0xf4ecdc, 0xffb070, 0.4);
  add(g, new THREE.CylinderGeometry(9, 32, 80, 4, 1), orange, 0, 40, 0, Math.PI / 4);
  add(g, new THREE.CylinderGeometry(4, 9, 60, 4, 1), white, 0, 110, 0, Math.PI / 4);
  add(g, new THREE.CylinderGeometry(1.5, 4, 40, 4, 1), orange, 0, 160, 0, Math.PI / 4);
  const lattice = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 33, 80, 4, 8), new THREE.MeshBasicMaterial({ color: 0xffd08a, wireframe: true }));
  lattice.position.y = 40;
  lattice.rotation.y = Math.PI / 4;
  g.add(lattice);
  add(g, new THREE.BoxGeometry(22, 8, 22), mat(THREE, 0x50342a, 0xffe0a0, 0.9), 0, 82, 0);
  add(g, new THREE.BoxGeometry(12, 5, 12), mat(THREE, 0x50342a, 0xffe0a0, 0.9), 0, 130, 0);
  warningLamp(THREE, g, 182, 2.6);
  return g;
}

/** Five-storey pagoda: dark timber, five wide grey roofs, a gold spire and lantern-lit floors. */
function pagoda(THREE) {
  const g = new THREE.Group();
  const wood = mat(THREE, 0x5a2a1c, 0xff7030, 0.35);
  const roof = mat(THREE, 0x2d2b33, 0x000000);
  const lamp = glow(THREE, 0xffc070);
  add(g, new THREE.BoxGeometry(26, 4, 26), mat(THREE, 0x77706a), 0, 2, 0);
  for (let i = 0; i < 5; i += 1) {
    const w = 15 - i * 1.6;
    const y = 4 + i * 11;
    add(g, new THREE.BoxGeometry(w, 8, w), wood, 0, y + 4, 0);
    add(g, new THREE.BoxGeometry(w + 0.4, 2.2, w + 0.4), lamp, 0, y + 4, 0);
    const eave = new THREE.CylinderGeometry(w * 0.55, w * 0.98, 2.6, 4, 1);
    add(g, eave, roof, 0, y + 9.3, 0, Math.PI / 4);
  }
  add(g, new THREE.CylinderGeometry(0.6, 1.2, 18, 6), mat(THREE, 0xd8a840, 0xd89020, 0.6), 0, 68, 0);
  for (let i = 0; i < 6; i += 1) add(g, new THREE.TorusGeometry(1.8, 0.35, 4, 10), mat(THREE, 0xd8a840, 0xd89020, 0.6), 0, 61 + i * 2.2, 0).rotation.x = Math.PI / 2;
  warningLamp(THREE, g, 78, 1.4);
  return g;
}

/** The great vermilion gate: two pillars, a tie beam and an upswept top beam, uplit. */
function greatGate(THREE) {
  const g = new THREE.Group();
  const red = mat(THREE, 0xe0401c, 0xff3010, 0.55);
  const black = mat(THREE, 0x1a1414);
  for (const side of [-1, 1]) {
    add(g, new THREE.CylinderGeometry(2.4, 2.8, 46, 12), red, side * 17, 23, 0);
    add(g, new THREE.CylinderGeometry(3.2, 3.2, 3, 12), black, side * 17, 1.5, 0);
  }
  add(g, new THREE.BoxGeometry(46, 3, 3.2), red, 0, 36, 0);
  add(g, new THREE.BoxGeometry(4, 9, 2.2), red, 0, 40.5, 0);
  add(g, new THREE.BoxGeometry(54, 3.4, 4.4), red, 0, 45.5, 0);
  add(g, new THREE.BoxGeometry(58, 2.2, 5), black, 0, 48.2, 0);
  for (const side of [-1, 1]) {
    const tip = add(g, new THREE.BoxGeometry(6, 2.2, 5), black, side * 30.5, 49.4, 0);
    tip.rotation.z = side * 0.28;
  }
  return g;
}

/** The gold pavilion: three storeys, gold leaf on the top two, on a dark mirror pond. */
function goldPavilion(THREE) {
  const g = new THREE.Group();
  const gold = new THREE.MeshPhongMaterial({ color: 0xd8a030, emissive: 0x8a5a10, specular: 0xffe0a0, shininess: 60 });
  const roof = mat(THREE, 0x3a2e26);
  add(g, new THREE.CylinderGeometry(34, 34, 1, 24), new THREE.MeshPhongMaterial({ color: 0x3a3450, specular: 0xffa060, shininess: 90 }), 0, 0.6, 22);
  add(g, new THREE.BoxGeometry(22, 8, 16), mat(THREE, 0xe8dcc0, 0xffc070, 0.35), 0, 5, 0);
  add(g, new THREE.BoxGeometry(26, 1.6, 20), roof, 0, 9.6, 0);
  add(g, new THREE.BoxGeometry(19, 7, 14), gold, 0, 13.8, 0);
  add(g, new THREE.BoxGeometry(23, 1.6, 18), roof, 0, 18, 0);
  add(g, new THREE.BoxGeometry(11, 6, 11), gold, 0, 21.8, 0);
  add(g, new THREE.CylinderGeometry(3, 10.5, 4, 4), roof, 0, 26.5, 0, Math.PI / 4);
  add(g, new THREE.ConeGeometry(1.4, 4, 6), gold, 0, 30, 0);
  return g;
}

/** The castle keep on its stone base: white walls, green roofs, gold ridge fish, floodlit. */
function castleKeep(THREE) {
  const g = new THREE.Group();
  const stone = mat(THREE, 0x6e6660, 0x30201a, 0.4);
  const wall = mat(THREE, 0xf0ece4, 0xffc890, 0.42);
  const roof = mat(THREE, 0x3c8a7a, 0x103a30, 0.4);
  const gold = mat(THREE, 0xf0c040, 0xd09020, 0.8);
  add(g, new THREE.CylinderGeometry(30, 42, 22, 4), stone, 0, 11, 0, Math.PI / 4);
  const tiers = [[38, 9], [33, 8], [28, 8], [23, 7], [17, 7]];
  let y = 22;
  for (const [w, h] of tiers) {
    add(g, new THREE.BoxGeometry(w, h, w * 0.85), wall, 0, y + h / 2, 0);
    add(g, new THREE.CylinderGeometry(w * 0.62, w * 0.82, 3, 4), roof, 0, y + h + 1, 0, Math.PI / 4);
    y += h + 2.2;
  }
  add(g, new THREE.CylinderGeometry(3, 12, 6, 4), roof, 0, y + 2.5, 0, Math.PI / 4);
  for (const side of [-1, 1]) add(g, new THREE.BoxGeometry(1.5, 3, 1.5), gold, side * 7, y + 6.5, 0);
  // A moat ring of dark water and a lit stone wall around the grounds.
  add(g, new THREE.TorusGeometry(95, 7, 4, 32), new THREE.MeshPhongMaterial({ color: 0x101420, specular: 0xff9050, shininess: 80 }), 0, 1, 0).rotation.x = Math.PI / 2;
  add(g, new THREE.TorusGeometry(85, 2.5, 4, 32), mat(THREE, 0x8a8078, 0xffb070, 0.5), 0, 3, 0).rotation.x = Math.PI / 2;
  warningLamp(THREE, g, y + 9, 1.4);
  return g;
}

/** Place every landmark on the ground; returns blink(time) for the warning lamps. */
export function createLandmarks(THREE, scene, groundHeight) {
  THREE_REF = THREE;
  const place = (group, spot, ry = 0, scale = 1) => {
    group.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z);
    group.rotation.y = ry;
    group.scale.setScalar(scale);
    scene.add(group);
    return group;
  };
  place(broadcastTower(THREE), LANDMARKS.skytree);
  place(latticeTower(THREE), LANDMARKS.tokyoTower);
  // Kyoto and Osaka's landmarks are drawn larger than life, as on a tourist map.
  place(pagoda(THREE), LANDMARKS.pagoda, 0.3, 1.5);
  place(greatGate(THREE), LANDMARKS.torii, Math.PI / 2 - 0.25, 1.6);
  place(goldPavilion(THREE), LANDMARKS.kinkaku, 0.4, 1.8);
  place(castleKeep(THREE), LANDMARKS.castle, 0.1, 1.6);
  return {
    blink(time) {
      const on = Math.sin(time * 3.2) > -0.2;
      for (const lamp of warningLamps) lamp.visible = on;
    },
  };
}

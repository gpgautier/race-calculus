import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const CARS = [
  {
    id: "bugatti",
    name: "Bugatti",
    order: 1,
    blurb: "Eerste auto · diepblauw",
    color: 0x123a78,
    accent: 0x0b0d12,
    maxSpeed: 280,
    accel: 38,
    handling: 7.2,
    model: "coupe",
  },
  {
    id: "ferrari",
    name: "Ferrari",
    order: 2,
    blurb: "Tweede auto · rood",
    color: 0xc41212,
    accent: 0x1a1a1a,
    maxSpeed: 300,
    accel: 42,
    handling: 7.6,
    model: "supercar",
  },
  {
    id: "lamborghini",
    name: "Lamborghini",
    order: 3,
    blurb: "Derde auto · geel",
    color: 0xf0c400,
    accent: 0x111111,
    maxSpeed: 315,
    accel: 46,
    handling: 8.0,
    model: "sports",
  },
  {
    id: "f1",
    name: "Formule 1",
    order: 4,
    blurb: "Vierde auto · open wielen",
    color: 0x111318,
    accent: 0xd0122d,
    maxSpeed: 340,
    accel: 54,
    handling: 8.6,
    model: "f1",
  },
  {
    id: "boaz",
    name: "Boaz Auto",
    order: 5,
    blurb: "Eigen tekening · altijd beschikbaar",
    color: 0xf2f0ea,
    accent: 0x2b2b2b,
    maxSpeed: 260,
    accel: 36,
    handling: 7.0,
    model: "boaz",
  },
  {
    id: "sepp",
    name: "Sepp Motor",
    order: 6,
    blurb: "Eigen tekening · altijd beschikbaar",
    color: 0x111111,
    accent: 0xc41212,
    maxSpeed: 250,
    accel: 44,
    handling: 8.2,
    model: "sepp",
  },
];

const asset = (path) => `${import.meta.env.BASE_URL}${path}`;

const MODEL_FILES = {
  coupe: asset("models/coupe.glb"),
  supercar: asset("models/supercar.glb"),
  sports: asset("models/sports.glb"),
  f1: asset("models/f1.glb"),
  saloon: asset("models/saloon.glb"),
  hatchback: asset("models/hatchback.glb"),
  suv: asset("models/suv.glb"),
  estate: asset("models/estate.glb"),
  crossover: asset("models/crossover.glb"),
};

const TRAFFIC_MODELS = ["saloon", "hatchback", "suv", "estate", "crossover"];
const TRAFFIC_COLORS = [0xd9dde3, 0x2b3340, 0x6b7280, 0x1f4e79, 0x7a2e2e, 0xe8e2d4, 0x355e3b, 0xc9c2b2];
const WRECK_NAMES = /^(door-|bonnet|boot|rear-wing|wheel-(front|rear)-(left|right)$)/;

const cache = {};

function upgradeMaterial(material, paintColor, accentColor) {
  const name = (material.name || "").toLowerCase();
  if (name.startsWith("paint")) {
    return new THREE.MeshPhysicalMaterial({
      color: paintColor ?? material.color,
      metalness: 0.78,
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    });
  }
  if (name === "glass") {
    return new THREE.MeshPhysicalMaterial({
      color: 0x8eafc4,
      metalness: 0.05,
      roughness: 0.04,
      transmission: 0.45,
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 1.5,
    });
  }
  const next = material.clone();
  if (name === "accent" && accentColor != null) next.color.set(accentColor);
  if (name.includes("lightwhite") || name === "light") {
    next.emissive = new THREE.Color(0xf4f7ff);
    next.emissiveIntensity = 1.4;
  }
  if (name.includes("lightred")) {
    next.emissive = new THREE.Color(0xff2a2a);
    next.emissiveIntensity = 1.6;
  }
  if (next.isMeshStandardMaterial || next.isMeshPhysicalMaterial) {
    next.envMapIntensity = 1.2;
  }
  return next;
}

function applyMaterials(root, paintColor, accentColor) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    const upgraded = materials.map((material) => upgradeMaterial(material, paintColor, accentColor));
    child.material = Array.isArray(child.material) ? upgraded : upgraded[0];
  });
}

function collectWheels(root) {
  const wheels = [];
  root.traverse((child) => {
    if (child.name && /^wheel-(front|rear)-(left|right)$/.test(child.name)) {
      wheels.push(child);
    }
  });
  root.userData.wheels = wheels;
}

function collectParts(root) {
  const parts = [];
  root.traverse((child) => {
    if (child.name && WRECK_NAMES.test(child.name)) parts.push(child);
  });
  root.userData.parts = parts;
}

function measure(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  root.userData.size = { w: Math.max(1.7, size.x), l: Math.max(3.8, size.z) };
}

function instantiate(modelName, paintColor, accentColor) {
  const source = cache[modelName];
  const root = source.scene.clone(true);
  applyMaterials(root, paintColor, accentColor);
  collectWheels(root);
  collectParts(root);
  measure(root);
  return root;
}

export async function loadCarModels() {
  const loader = new GLTFLoader();
  await Promise.all(
    Object.entries(MODEL_FILES).map(async ([name, url]) => {
      cache[name] = await loader.loadAsync(url);
    })
  );
}

function paintMat(color) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.55,
    roughness: 0.28,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
}

function addBoazWheel(group, x, y, z) {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 })
  );
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10),
    new THREE.MeshStandardMaterial({ color: 0xd8dde4, metalness: 0.8, roughness: 0.25 })
  );
  tire.rotation.z = Math.PI / 2;
  hub.rotation.z = Math.PI / 2;
  wheel.add(tire, hub);
  for (let i = 0; i < 5; i += 1) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.26, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x333333 })
    );
    spoke.rotation.z = (i / 5) * Math.PI;
    wheel.add(spoke);
  }
  wheel.position.set(x, y, z);
  wheel.userData.spinner = wheel;
  group.add(wheel);
  return wheel;
}

export function createBoazCar(spec) {
  const group = new THREE.Group();
  const bodyPaint = paintMat(spec.color);
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x9ec4dc,
    transparent: true,
    opacity: 0.55,
    roughness: 0.08,
  });

  const profile = new THREE.Shape();
  profile.moveTo(2.22, 0.30);
  profile.lineTo(2.40, 0.46);
  profile.quadraticCurveTo(2.08, 0.56, 1.52, 0.60);
  profile.lineTo(0.94, 0.68);
  profile.quadraticCurveTo(0.64, 0.90, 0.40, 1.18);
  profile.lineTo(0.14, 1.36);
  profile.lineTo(-0.56, 1.34);
  profile.quadraticCurveTo(-0.80, 1.16, -1.00, 0.96);
  profile.lineTo(-1.46, 0.86);
  profile.lineTo(-1.80, 0.80);
  profile.lineTo(-1.96, 0.50);
  profile.lineTo(-1.82, 0.30);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.62,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -0.81);
  const body = new THREE.Mesh(bodyGeo, bodyPaint);
  body.rotation.y = -Math.PI / 2;
  group.add(body);

  const windowL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.40, 1.05), glass);
  const windowR = windowL.clone();
  windowL.position.set(-0.84, 1.05, -0.08);
  windowR.position.set(0.84, 1.05, -0.08);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.46, 0.05), glass);
  windshield.position.set(0, 1.02, 0.62);
  windshield.rotation.x = -0.55;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.32, 0.05), glass);
  rearGlass.position.set(0, 1.08, -0.78);
  rearGlass.rotation.x = 0.48;
  const doorLineL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.03), dark);
  const doorLineR = doorLineL.clone();
  doorLineL.position.set(-0.84, 0.86, 0.18);
  doorLineR.position.set(0.84, 0.86, 0.18);
  const doorEdgeL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.72), dark);
  const doorEdgeR = doorEdgeL.clone();
  doorEdgeL.position.set(-0.84, 0.56, -0.12);
  doorEdgeR.position.set(0.84, 0.56, -0.12);
  const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bodyPaint);
  mirror.scale.set(1.15, 0.7, 0.85);
  mirror.position.set(-0.98, 0.98, 0.62);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.07, 0.30), dark);
  spoiler.position.set(0, 1.08, -1.78);
  const spoilerL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.08), dark);
  const spoilerR = spoilerL.clone();
  spoilerL.position.set(-0.48, 0.92, -1.78);
  spoilerR.position.set(0.48, 0.92, -1.78);
  const antennaL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 6), dark);
  const antennaR = antennaL.clone();
  antennaL.position.set(-0.22, 1.08, -1.92);
  antennaR.position.set(0.22, 1.08, -1.92);
  const lightL = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.09, 0.07),
    new THREE.MeshStandardMaterial({ color: 0xfff4c8, emissive: 0xfff4c8, emissiveIntensity: 1.6 })
  );
  const lightR = lightL.clone();
  lightL.position.set(-0.48, 0.48, 2.38);
  lightR.position.set(0.48, 0.48, 2.38);
  group.add(
    windowL, windowR, windshield, rearGlass, doorLineL, doorLineR, doorEdgeL, doorEdgeR,
    mirror, spoiler, spoilerL, spoilerR, antennaL, antennaR, lightL, lightR
  );

  const wheels = [
    addBoazWheel(group, -0.84, 0.34, 1.42),
    addBoazWheel(group, 0.84, 0.34, 1.42),
    addBoazWheel(group, -0.84, 0.34, -1.28),
    addBoazWheel(group, 0.84, 0.34, -1.28),
  ];

  const smoke = new THREE.Group();
  for (let i = 0; i < 9; i += 1) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + (i % 4) * 0.05, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xd8d8d8,
        transparent: true,
        opacity: 0.45,
        roughness: 1,
      })
    );
    puff.position.set(
      (i % 2 === 0 ? -0.16 : 0.18) + Math.sin(i) * 0.1,
      0.30 + (i % 3) * 0.1,
      -2.18 - i * 0.14
    );
    smoke.add(puff);
  }
  group.add(smoke);

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  group.userData.wheels = wheels;
  group.userData.parts = [spoiler, antennaL, antennaR, mirror, windshield];
  group.userData.smoke = smoke;
  group.userData.size = { w: 1.9, l: 4.6 };
  return group;
}

export function createPoliceCar() {
  const root = instantiate("saloon", 0xf4f7fb, 0x1d4ed8);
  const bar = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.08, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x111318 })
  );
  const red = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.12, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 2.4 })
  );
  const blue = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.12, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x2a6bff, emissive: 0x2a6bff, emissiveIntensity: 2.4 })
  );
  red.position.x = -0.22;
  blue.position.x = 0.22;
  bar.add(base, red, blue);
  bar.position.set(0, 1.52, 0.05);
  root.add(bar);
  root.userData.siren = { red, blue };
  root.userData.speed = 128;
  root.userData.size = root.userData.size || { w: 1.9, l: 4.6 };
  return root;
}

function addSeppWheel(group, z) {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.09, 10, 18),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85 })
  );
  tire.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd8dde4, metalness: 0.85, roughness: 0.2 })
  );
  hub.rotation.z = Math.PI / 2;
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });
  const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 0.04), spokeMat);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.68), spokeMat);
  wheel.add(tire, hub, spokeA, spokeB);
  wheel.position.set(0, 0.47, z);
  wheel.userData.spinner = wheel;
  group.add(wheel);
  return wheel;
}

function placeLimb(group, from, to, radius, material) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.92, length, 8), material);
  limb.position.copy(start).add(end).multiplyScalar(0.5);
  limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  group.add(limb);
  return limb;
}

function addSeppRider(group) {
  const jacket = new THREE.MeshBasicMaterial({ color: 0x1f6feb });
  const pants = new THREE.MeshBasicMaterial({ color: 0x1a1f2b });
  const helmetMat = new THREE.MeshBasicMaterial({ color: 0xc41212 });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0x172033 });
  const skin = new THREE.MeshBasicMaterial({ color: 0xf0c7a0 });
  const bootMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const rider = new THREE.Group();

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.24), pants);
  hips.position.set(0, 1.08, -0.62);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.22), jacket);
  torso.position.set(0, 1.34, -0.4);
  torso.rotation.x = 0.42;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), helmetMat);
  helmet.position.set(0, 1.66, -0.16);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.07), visorMat);
  visor.position.set(0, 1.64, -0.02);
  rider.add(hips, torso, helmet, visor);

  placeLimb(rider, [-0.16, 1.46, -0.28], [-0.34, 1.1, 0.76], 0.045, jacket);
  placeLimb(rider, [0.16, 1.46, -0.28], [0.34, 1.1, 0.76], 0.045, jacket);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skin);
  const handR = handL.clone();
  handL.position.set(-0.34, 1.1, 0.76);
  handR.position.set(0.34, 1.1, 0.76);
  rider.add(handL, handR);

  placeLimb(rider, [-0.1, 1.02, -0.58], [-0.18, 0.62, -0.22], 0.055, pants);
  placeLimb(rider, [0.1, 1.02, -0.58], [0.18, 0.62, -0.22], 0.055, pants);
  placeLimb(rider, [-0.18, 0.62, -0.22], [-0.2, 0.38, -0.05], 0.045, pants);
  placeLimb(rider, [0.18, 0.62, -0.22], [0.2, 0.38, -0.05], 0.045, pants);
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.18), bootMat);
  const bootR = bootL.clone();
  bootL.position.set(-0.2, 0.36, 0.02);
  bootR.position.set(0.2, 0.36, 0.02);
  rider.add(bootL, bootR);

  group.add(rider);
  return rider;
}

export function createSeppMotor(spec) {
  const group = new THREE.Group();
  const bodyPaint = new THREE.MeshBasicMaterial({ color: 0x141414 });
  const accent = new THREE.MeshBasicMaterial({ color: spec.accent });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc5ccd4, metalness: 0.9, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.55 });

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 1.55), bodyPaint);
  tank.position.set(0, 0.78, 0.05);
  const tankTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 1.28), accent);
  tankTop.position.set(0, 0.98, 0.08);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.55), new THREE.MeshBasicMaterial({ color: 0x1c1c1c }));
  seat.position.set(0, 0.92, -0.72);
  const rearHump = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.42), bodyPaint);
  rearHump.position.set(0, 1.02, -1.05);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.38), bodyPaint);
  nose.position.set(0, 0.86, 1.05);
  nose.rotation.x = -0.35;
  const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.22), accent);
  fairing.position.set(0, 0.98, 1.18);
  const headlight = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.1, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfff4c8, emissive: 0xfff4c8, emissiveIntensity: 1.8 })
  );
  headlight.position.set(0, 0.9, 1.28);
  const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), metal);
  const forkR = forkL.clone();
  forkL.position.set(-0.1, 0.62, 1.02);
  forkR.position.set(0.1, 0.62, 1.02);
  forkL.rotation.x = 0.18;
  forkR.rotation.x = 0.18;
  const swingL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.7), dark);
  const swingR = swingL.clone();
  swingL.position.set(-0.12, 0.48, -0.72);
  swingR.position.set(0.12, 0.48, -0.72);
  const bars = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.05), metal);
  bars.position.set(0, 1.08, 0.78);
  const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), dark);
  const gripR = gripL.clone();
  gripL.rotation.z = Math.PI / 2;
  gripR.rotation.z = Math.PI / 2;
  gripL.position.set(-0.34, 1.08, 0.78);
  gripR.position.set(0.34, 1.08, 0.78);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 8), metal);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.22, 0.42, -0.85);
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.06),
    new THREE.MeshStandardMaterial({ name: "lightRed", color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 1.8 })
  );
  tailLight.position.set(0, 0.98, -1.28);

  group.add(
    tank, tankTop, seat, rearHump, nose, fairing, headlight,
    forkL, forkR, swingL, swingR, bars, gripL, gripR, exhaust, tailLight
  );

  const wheels = [addSeppWheel(group, 1.02), addSeppWheel(group, -1.02)];
  addSeppRider(group);

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  group.userData.wheels = wheels;
  group.userData.parts = [fairing, bars, nose];
  group.scale.setScalar(1.62);
  group.userData.size = { w: 1.35, l: 3.8 };
  return group;
}

// Brake lights skip tone mapping: ACES turns bright red into pale orange.
const TAIL_GLOW = 0.35;
const BRAKE_GLOW = 1.6;

// Rear lights that flare up when braking. Uses the model's own red lights when it has them,
// otherwise adds two small lamps at the back of the bounding box.
function addBrakeLights(root) {
  const materials = new Set();
  root.traverse((child) => {
    if (!child.isMesh) return;
    (Array.isArray(child.material) ? child.material : [child.material]).forEach((material) => {
      if ((material.name || "").toLowerCase().includes("lightred")) materials.add(material);
    });
  });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const scale = root.scale.x;
  if (materials.size === 0) {
    const material = new THREE.MeshStandardMaterial({ color: 0x8a1010, emissive: 0xff2a2a });
    const width = box.max.x - box.min.x;
    const y = box.min.y + (box.max.y - box.min.y) * 0.42;
    [-1, 1].forEach((side) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.05), material);
      lamp.position.set((side * width * 0.3) / scale, y / scale, (box.min.z - 0.01) / scale);
      root.add(lamp);
    });
    materials.add(material);
  }
  materials.forEach((material) => {
    material.toneMapped = false;
  });
  root.userData.brakeLights = [...materials];

  // Red glow on the road behind the car, so braking shows on every model.
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2),
    new THREE.MeshBasicMaterial({
      map: brakeGlowTexture(),
      color: 0xff2020,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.04 / scale, (box.min.z - 0.5) / scale);
  glow.scale.setScalar(1 / scale);
  root.add(glow);
  root.userData.brakeGlow = glow;
  setBrakeLights(root, false);
}

let glowTexture = null;

function brakeGlowTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,0.9)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(canvas);
  return glowTexture;
}

export function setBrakeLights(root, on) {
  if (root.userData.brakeGlow) root.userData.brakeGlow.visible = on;
  root.userData.brakeLights?.forEach((material) => {
    material.emissiveIntensity = on ? BRAKE_GLOW : TAIL_GLOW;
  });
}

export function createPlayerCar(spec) {
  let root;
  if (spec.model === "boaz") root = createBoazCar(spec);
  else if (spec.model === "sepp") root = createSeppMotor(spec);
  else root = instantiate(spec.model, spec.color, spec.accent);
  addBrakeLights(root);
  return root;
}

export function createTrafficCar() {
  const model = TRAFFIC_MODELS[Math.floor(Math.random() * TRAFFIC_MODELS.length)];
  const color = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
  const root = instantiate(model, color, null);
  root.userData.speed = 78 + Math.random() * 36;
  return root;
}

export function scorchCar(root) {
  root.traverse((child) => {
    if (!child.isMesh) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if (material.color) material.color.multiplyScalar(0.28);
      if (material.emissive) material.emissive.set(0x000000);
      if ("roughness" in material) material.roughness = 0.95;
      if ("metalness" in material) material.metalness = 0.15;
      if ("clearcoat" in material) material.clearcoat = 0;
    });
  });
}

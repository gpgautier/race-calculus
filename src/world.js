import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";

function canvasTexture(draw, size = 512, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function asphaltTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#2b2e33";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1800; i += 1) {
      const shade = 30 + Math.random() * 28;
      ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},${0.18 + Math.random() * 0.2})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * size, 0);
      ctx.lineTo(Math.random() * size, size);
      ctx.stroke();
    }
  }, 512, 8, 40);
}

function grassTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#3d6a32";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2200; i += 1) {
      ctx.fillStyle = Math.random() > 0.5 ? "#4b7d3a" : "#2f5528";
      ctx.fillRect(Math.random() * size, Math.random() * size, 3, 6);
    }
  }, 256, 30, 80);
}

function makeTree() {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.18, 1.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x5a3b24, roughness: 0.9 })
  );
  trunk.position.y = 0.7;
  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(1.05, 2.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x2f6a34, roughness: 0.85 })
  );
  crown.position.y = 2.3;
  const crown2 = crown.clone();
  crown2.scale.setScalar(0.72);
  crown2.position.y = 3.15;
  tree.add(trunk, crown, crown2);
  tree.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return tree;
}

// One preset per time of day. "middag" is the original look. polar/azimuth place the sun in
// the sky shader (azimuth 0 is straight ahead of the player); sunOffset places the light.
export const TIMES_OF_DAY = {
  ochtend: {
    polar: 74, azimuth: 120, turbidity: 4, rayleigh: 1.1,
    hemiSky: 0xd8e6ff, hemiGround: 0x46523a, hemi: 0.8,
    sunColor: 0xffe0b8, sun: 1.8, sunOffset: [-50, 40, 15],
    fog: 0xc9d4de, exposure: 1.05, headlights: false,
  },
  middag: {
    polar: 78, azimuth: 160, turbidity: 6, rayleigh: 1.4,
    hemiSky: 0xcfe6ff, hemiGround: 0x3d4a2e, hemi: 0.85,
    sunColor: 0xfff1d6, sun: 2.1, sunOffset: [-40, 60, -10],
    fog: 0xb9c7d6, exposure: 1.05, headlights: false,
  },
  avond: {
    polar: 88.5, azimuth: 15, turbidity: 10, rayleigh: 3,
    hemiSky: 0x9aa3d0, hemiGround: 0x2e2a33, hemi: 0.5,
    sunColor: 0xff9a5c, sun: 1.3, sunOffset: [-12, 9, 60],
    fog: 0x9c8fa6, exposure: 0.95, headlights: true,
  },
};

function configureSky(sky, preset) {
  sky.scale.setScalar(4500);
  const uniforms = sky.material.uniforms;
  uniforms.turbidity.value = preset.turbidity;
  uniforms.rayleigh.value = preset.rayleigh;
  uniforms.mieCoefficient.value = 0.005;
  uniforms.mieDirectionalG.value = 0.8;
  const sunPos = new THREE.Vector3();
  sunPos.setFromSphericalCoords(1, THREE.MathUtils.degToRad(preset.polar), THREE.MathUtils.degToRad(preset.azimuth));
  uniforms.sunPosition.value.copy(sunPos);
}

export function createWorld(scene, renderer) {
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x3d4a2e, 0.85);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.1);
  sun.position.set(-40, 60, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 180;
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  scene.add(hemi, sun);
  scene.add(sun.target);

  const sky = new Sky();
  scene.add(sky);

  const envScene = new THREE.Scene();
  const envSky = new Sky();
  envScene.add(envSky);
  const envMaps = {};
  let useEnvironment = true;
  let hemiBoost = 1;
  let sunBoost = 1;
  let preset = TIMES_OF_DAY.middag;

  scene.fog = new THREE.Fog(0xb9c7d6, 70, 210);

  const headlight = new THREE.SpotLight(0xfff2d0, 0, 60, THREE.MathUtils.degToRad(28), 0.5, 1.2);
  scene.add(headlight, headlight.target);

  function applyTimeOfDay(name) {
    preset = TIMES_OF_DAY[name] || TIMES_OF_DAY.middag;
    configureSky(sky, preset);
    if (useEnvironment) {
      if (!envMaps[name]) {
        configureSky(envSky, preset);
        const pmrem = new THREE.PMREMGenerator(renderer);
        envMaps[name] = pmrem.fromScene(envScene).texture;
        pmrem.dispose();
      }
      scene.environment = envMaps[name];
    }
    hemi.color.set(preset.hemiSky);
    hemi.groundColor.set(preset.hemiGround);
    hemi.intensity = preset.hemi * hemiBoost;
    sun.color.set(preset.sunColor);
    sun.intensity = preset.sun * sunBoost;
    scene.fog.color.set(preset.fog);
    renderer.toneMappingExposure = preset.exposure;
    headlight.intensity = preset.headlights ? 60 : 0;
  }
  applyTimeOfDay("middag");

  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 500),
    new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.z = 80;
  grass.receiveShadow = true;
  scene.add(grass);

  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTexture(),
    roughness: 0.92,
    metalness: 0.04,
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 500), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, 80);
  road.receiveShadow = true;
  scene.add(road);

  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xf2f0e6,
    roughness: 0.6,
    emissive: 0x222211,
    emissiveIntensity: 0.15,
  });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf4f1de, roughness: 0.55 });
  [-8.05, 8.05].forEach((x) => {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 500), lineMat);
    edge.position.set(x, 0.03, 80);
    scene.add(edge);
  });

  const dashes = [];
  for (let lane = -1; lane <= 1; lane += 1) {
    const x = lane * 4;
    for (let i = 0; i < 28; i += 1) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 3.2), dashMat);
      dash.position.set(x, 0.035, i * 8 - 20);
      dashes.push(dash);
      scene.add(dash);
    }
  }

  const railMat = new THREE.MeshStandardMaterial({
    color: 0xb7bec8,
    metalness: 0.8,
    roughness: 0.28,
  });
  [-9.3, 9.3].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 500), railMat);
    rail.position.set(x, 0.72, 80);
    scene.add(rail);
    for (let z = -40; z < 220; z += 8) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), railMat);
      post.position.set(x, 0.4, z);
      scene.add(post);
    }
  });

  const trees = [];
  for (let i = 0; i < 70; i += 1) {
    const tree = makeTree();
    const side = i % 2 === 0 ? -1 : 1;
    tree.position.set(side * (13 + Math.random() * 16), 0, i * 6.4 - 30);
    tree.scale.setScalar(0.85 + Math.random() * 0.5);
    trees.push(tree);
    scene.add(tree);
  }

  const hillMat = new THREE.MeshStandardMaterial({ color: 0x4d6b45, roughness: 1 });
  for (let i = 0; i < 8; i += 1) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(18 + Math.random() * 10, 12, 10), hillMat);
    hill.position.set((i % 2 === 0 ? -1 : 1) * (48 + Math.random() * 20), -6, i * 28);
    hill.scale.y = 0.45;
    scene.add(hill);
  }

  const treeSpan = 70 * 6.4;

  return {
    // Fallback for GPUs that render environment lighting black: brighter plain lights instead.
    disableEnvironment() {
      useEnvironment = false;
      scene.environment = null;
      hemiBoost = 2.6;
      sunBoost = 1.24;
      applyTimeOfDay(Object.keys(TIMES_OF_DAY).find((key) => TIMES_OF_DAY[key] === preset));
    },
    setTimeOfDay: applyTimeOfDay,
    update(distance, playerX) {
      roadMat.map.offset.y = distance * 0.035;
      const scroll = (distance * 1.15) % 8;
      dashes.forEach((dash, index) => {
        const base = (index % 28) * 8 - 20;
        let z = base - scroll;
        if (z < -24) z += 224;
        dash.position.z = z;
      });
      trees.forEach((tree, index) => {
        const base = index * 6.4 - 30;
        tree.position.z = ((((base - distance * 1.15) % treeSpan) + treeSpan) % treeSpan) - 30;
      });
      sun.target.position.set(playerX, 0, 10);
      sun.position.set(playerX + preset.sunOffset[0], preset.sunOffset[1], preset.sunOffset[2]);
      headlight.position.set(playerX, 1.1, 1.6);
      headlight.target.position.set(playerX, 0, 18);
    },
  };
}

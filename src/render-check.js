import * as THREE from "three";

// Some mobile GPU drivers (seen on a Samsung Xclipse 940) render lit meshes pitch black.
// Before the first frame, draw a few small lit test quads offscreen, read one pixel of each,
// and switch off whatever comes out dark. ?schaduw=aan|uit and ?omgeving=aan|uit override the
// result; ?debug shows the measurements on screen.

function probe(renderer, { shadow = false, env = null, roughness = 1, clearcoat = false } = {}) {
  const target = new THREE.WebGLRenderTarget(4, 4);
  const scene = new THREE.Scene();
  scene.environment = env;
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x3d4a2e, 0.85);
  const light = new THREE.DirectionalLight(0xfff1d6, 2.1);
  light.position.set(-2, 10, 1);
  light.castShadow = shadow;
  light.shadow.mapSize.set(2048, 2048);
  const material = clearcoat
    ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness, clearcoat: 1, clearcoatRoughness: 0.06 })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), material);
  plane.rotation.x = -Math.PI / 2;
  plane.receiveShadow = shadow;
  scene.add(hemi, light, plane);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(0, 5, 0);
  camera.lookAt(0, 0, 0);

  const pixel = new Uint8Array(4);
  try {
    renderer.shadowMap.enabled = shadow;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 2, 2, 1, 1, pixel);
  } catch (error) {
    console.warn(error);
    pixel.fill(0);
  } finally {
    renderer.setRenderTarget(null);
    light.shadow.map?.dispose();
    light.dispose();
    plane.geometry.dispose();
    material.dispose();
    target.dispose();
  }
  return pixel[0];
}

function override(params, name, measured) {
  const value = params.get(name);
  if (value === "aan") return true;
  if (value === "uit") return false;
  return measured;
}

export function checkRendering(renderer, scene, world) {
  const params = new URLSearchParams(window.location.search);
  const env = scene.environment;
  const results = {
    "zonder omgeving": probe(renderer),
    schaduw: probe(renderer, { shadow: true }),
    "omgeving ruw 1.0": probe(renderer, { env, roughness: 1 }),
    "omgeving ruw 0.5": probe(renderer, { env, roughness: 0.5 }),
    "omgeving ruw 0.2": probe(renderer, { env, roughness: 0.2 }),
    "omgeving lak": probe(renderer, { env, roughness: 0.2, clearcoat: true }),
  };
  const lit = (value) => value > 40;
  const envMeasured = Object.entries(results)
    .filter(([name]) => name.startsWith("omgeving"))
    .every(([, value]) => lit(value));

  const shadows = override(params, "schaduw", lit(results.schaduw));
  const environment = override(params, "omgeving", envMeasured);
  renderer.shadowMap.enabled = shadows;
  if (!environment) world.disableEnvironment();
  if (!shadows || !environment) {
    console.warn(`Beeldtest: schaduwen ${shadows ? "aan" : "uit"}, omgeving ${environment ? "aan" : "uit"}.`);
  }

  if (params.has("debug")) {
    const gl = renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const box = document.createElement("pre");
    box.style.cssText =
      "position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;max-width:90vw;white-space:pre-wrap;" +
      "font:12px/1.3 monospace;color:#fff;background:rgba(0,0,0,.7);border-radius:6px;pointer-events:none";
    box.textContent = [
      `GPU: ${gpu}`,
      ...Object.entries(results).map(([name, value]) => `${name}: ${value}`),
      `Schaduwen: ${shadows ? "aan" : "uit"}, omgeving: ${environment ? "aan" : "uit"}`,
    ].join("\n");
    document.body.append(box);
  }
}

import * as THREE from "three";
import { CARS, createPlayerCar, createPoliceCar, createTrafficCar, loadCarModels, scorchCar } from "./cars.js";
import { createWorld } from "./world.js";
import { makeProblem } from "./math.js";
import { GameAudio } from "./audio.js";

const SAVE_KEY = "rekenrace-progress";
const LANES = [-6, -2, 2, 6];
const ROAD_LIMIT = 7.15;
const MIN_SPEED = 82;
const MATH_EVERY = 15;
const STAGE_SECONDS = 120;
const SPEEDO_LENGTH = 251;
const ANSWER_START = 7;
const GEAR_LIMITS = [0, 45, 85, 125, 170, 220, 400];
const POLICE_SPEED = 120;

const keys = new Set();
const audio = new GameAudio();

const ui = {
  hud: document.getElementById("hud"),
  menu: document.getElementById("screen-menu"),
  garage: document.getElementById("screen-garage"),
  math: document.getElementById("screen-math"),
  crash: document.getElementById("screen-crash"),
  clear: document.getElementById("screen-clear"),
  carGrid: document.getElementById("car-grid"),
  hudCar: document.getElementById("hud-car"),
  hudStage: document.getElementById("hud-stage"),
  hudScore: document.getElementById("hud-score"),
  hudTimer: document.getElementById("hud-math-timer"),
  hudGear: document.getElementById("hud-gear"),
  hudSpeed: document.getElementById("hud-speed"),
  mathTime: document.getElementById("math-time"),
  speedoFill: document.getElementById("speedo-fill"),
  bomb: document.getElementById("bomb"),
  policeAlert: document.getElementById("police-alert"),
  bombText: document.getElementById("bomb-text"),
  bombCount: document.getElementById("bomb-count"),
  mathQuestion: document.getElementById("math-question"),
  mathAnswer: document.getElementById("math-answer"),
  mathFeedback: document.getElementById("math-feedback"),
  crashTitle: document.getElementById("crash-title"),
  crashText: document.getElementById("crash-text"),
  clearTitle: document.getElementById("clear-title"),
  clearText: document.getElementById("clear-text"),
};

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY)) || {};
    return { unlocked: 6, score: saved.score || 0 };
  } catch {
    return { unlocked: 6, score: 0 };
  }
}

function saveProgress(progress) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
}

function show(el) {
  el.classList.remove("hidden");
  el.setAttribute("aria-hidden", "false");
}

function hide(el) {
  el.classList.add("hidden");
  el.setAttribute("aria-hidden", "true");
}

function hideAllScreens() {
  [ui.menu, ui.garage, ui.math, ui.crash, ui.clear].forEach(hide);
}

// Some mobile GPU drivers render every shadow-receiving mesh pitch black.
// Draw one lit, shadow-receiving quad offscreen and turn shadows off if it comes out dark.
function shadowsRenderCorrectly(renderer) {
  const target = new THREE.WebGLRenderTarget(4, 4);
  const scene = new THREE.Scene();
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(0, 10, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.receiveShadow = true;
  scene.add(light, plane);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(0, 5, 0);
  camera.lookAt(0, 0, 0);

  const pixel = new Uint8Array(4);
  let ok = false;
  try {
    renderer.shadowMap.enabled = true;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 2, 2, 1, 1, pixel);
    ok = pixel[0] > 40;
  } catch (error) {
    ok = false;
    pixel[3] = 0;
    console.warn(error);
  } finally {
    renderer.setRenderTarget(null);
    light.shadow.map?.dispose();
    light.dispose();
    plane.geometry.dispose();
    plane.material.dispose();
    target.dispose();
  }
  if (!ok) console.warn("Schaduwen werken niet goed op dit apparaat; ze staan uit.");
  return { ok, pixel: Array.from(pixel) };
}

// ?schaduw=uit or ?schaduw=aan overrides the self-test; ?debug shows what was chosen.
function chooseShadows(renderer) {
  const params = new URLSearchParams(window.location.search);
  const forced = params.get("schaduw");
  const test = shadowsRenderCorrectly(renderer);
  const enabled = forced === "uit" ? false : forced === "aan" ? true : test.ok;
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
      `Zelftest pixel: ${test.pixel.join(",")} (${test.ok ? "goed" : "fout"})`,
      `Schaduwen: ${enabled ? "aan" : "uit"}${forced ? ` (geforceerd: ${forced})` : ""}`,
    ].join("\n");
    document.body.append(box);
  }
  return enabled;
}

export async function startGame() {
  await loadCarModels();
  document.getElementById("loading")?.classList.add("hidden");
  document.getElementById("screen-menu")?.classList.remove("hidden");

  const canvas = document.getElementById("game");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.enabled = chooseShadows(renderer);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 600);
  const world = createWorld(scene, renderer);

  const progress = loadProgress();
  let selected = CARS[0];
  let playerMesh = createPlayerCar(selected);
  scene.add(playerMesh);

  const traffic = [];
  const police = [];
  const particles = [];
  const clock = new THREE.Clock();
  let mathCloseTimer = 0;

  if (navigator.maxTouchPoints > 0) document.body.classList.add("touch-device");

  const state = {
    mode: "menu",
    x: 0,
    speed: 0,
    distance: 0,
    stageTime: 0,
    mathIn: MATH_EVERY,
    bombArmed: 0,
    bombLeft: 0,
    problem: null,
    shake: 0,
    crashTime: 0,
    crashKind: "crash",
    wrecked: false,
    score: 0,
    solved: 0,
    problemsSeen: 0,
    answerLeft: ANSWER_START,
    maxSpeed: CARS[0].maxSpeed,
    gear: 1,
    mathLocked: false,
  };

  const debris = [];

  function setPlayerCar(spec) {
    scene.remove(playerMesh);
    playerMesh = createPlayerCar(spec);
    scene.add(playerMesh);
    selected = spec;
  }

  function renderGarage() {
    ui.carGrid.innerHTML = "";
    CARS.forEach((car) => {
      const locked = false;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `car-card${car.id === selected.id ? " selected" : ""}${locked ? " locked" : ""}`;
      btn.innerHTML = `
        <div class="car-swatch" style="background:linear-gradient(135deg,#${car.color.toString(16).padStart(6, "0")},#${car.accent.toString(16).padStart(6, "0")})"></div>
        <strong>${car.order}. ${car.name}</strong>
        <span>${locked ? "Nog op slot" : car.blurb}</span>
      `;
      btn.addEventListener("click", () => {
        if (locked) return;
        setPlayerCar(car);
        if (car.id === "sepp") audio.revBike();
        renderGarage();
      });
      ui.carGrid.appendChild(btn);
    });
  }

  function spawnTraffic(ahead = true) {
    const car = createTrafficCar();
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    car.position.set(lane, 0, ahead ? 36 + Math.random() * 70 : 28 + Math.random() * 30);
    scene.add(car);
    traffic.push(car);
  }

  function clearTraffic() {
    traffic.splice(0).forEach((car) => scene.remove(car));
  }

  function clearPolice() {
    police.splice(0).forEach((car) => scene.remove(car));
  }

  function dismissPolice() {
    clearPolice();
    audio.stopChase();
    hide(ui.policeAlert);
  }

  function spawnPolice() {
    clearPolice();
    const car = createPoliceCar();
    car.position.set(LANES[Math.floor(Math.random() * LANES.length)], 0, -14);
    scene.add(car);
    police.push(car);
    audio.playChase();
  }

  function gearForSpeed(speed) {
    let gear = 1;
    for (let i = 1; i < GEAR_LIMITS.length; i += 1) {
      if (speed >= GEAR_LIMITS[i - 1]) gear = i;
    }
    return Math.min(6, gear);
  }

  function answerLimit() {
    return Math.max(2.5, ANSWER_START - Math.max(0, state.problemsSeen - 1) * 0.5);
  }

  function clearDebris() {
    debris.splice(0).forEach((part) => scene.remove(part));
  }

  function resetRun() {
    state.x = 0;
    state.speed = 140;
    state.distance = 0;
    state.stageTime = 0;
    state.mathIn = MATH_EVERY;
    state.bombArmed = 0;
    state.bombLeft = 0;
    state.shake = 0;
    state.crashTime = 0;
    state.wrecked = false;
    state.score = 0;
    state.solved = 0;
    state.problemsSeen = 0;
    state.answerLeft = ANSWER_START;
    state.maxSpeed = selected.maxSpeed;
    state.gear = 1;
    state.mathLocked = false;
    scene.remove(playerMesh);
    playerMesh = createPlayerCar(selected);
    scene.add(playerMesh);
    playerMesh.position.set(0, 0, 0);
    playerMesh.rotation.set(0, 0, 0);
    clearTraffic();
    clearPolice();
    clearDebris();
    for (let i = 0; i < 11; i += 1) spawnTraffic(true);
    audio.stopChase();
    hide(ui.bomb);
    hide(ui.crash);
    hide(ui.policeAlert);
    ui.hudScore.textContent = "0";
  }

  function burst(color, count = 40) {
    const geo = new THREE.SphereGeometry(0.08, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i += 1) {
      const p = new THREE.Mesh(geo, mat);
      p.position.copy(playerMesh.position);
      p.position.y += 0.5;
      p.userData.vel = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        Math.random() * 8,
        (Math.random() - 0.5) * 10
      );
      p.userData.life = 0.8 + Math.random() * 0.4;
      scene.add(p);
      particles.push(p);
    }
  }

  function detachPart(part, force = 1) {
    if (!part || part.userData.detached) return;
    part.userData.detached = true;
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    part.getWorldPosition(worldPos);
    part.getWorldQuaternion(worldQuat);
    part.parent?.remove(part);
    scene.add(part);
    part.position.copy(worldPos);
    part.quaternion.copy(worldQuat);
    part.userData.vel = new THREE.Vector3(
      (Math.random() - 0.5) * 8 * force,
      3 + Math.random() * 6 * force,
      (Math.random() - 0.5) * 8 * force
    );
    part.userData.spin = new THREE.Vector3(
      (Math.random() - 0.5) * 8,
      (Math.random() - 0.5) * 8,
      (Math.random() - 0.5) * 8
    );
    debris.push(part);
  }

  function fail(kind) {
    if (state.mode === "crashing") return;
    state.mode = "crashing";
    state.crashTime = 0;
    state.crashKind = kind;
    state.wrecked = false;
    audio.setEngine(0, selected.maxSpeed, false, 1, selected.model === "sepp");
    audio.stopChase();
    hideAllScreens();
    show(ui.hud);
    show(ui.crash);
    ui.crash.classList.add("crash-live");
    document.getElementById("btn-retry").classList.add("hidden");
    if (kind === "bomb") {
      audio.explode();
      burst(0xff6a1a, 80);
      ui.crashTitle.textContent = "Snelheidsbom!";
      ui.crashText.textContent = "Je voertuig wordt helemaal kapotgeslagen...";
    } else if (kind === "police") {
      audio.crash();
      burst(0x4d7cff, 56);
      ui.crashTitle.textContent = "Politie!";
      ui.crashText.textContent = "De politie heeft je ingehaald. Je voertuig wordt kapotgeslagen...";
    } else {
      audio.crash();
      burst(0xffd27a, 56);
      ui.crashTitle.textContent = "Botsing!";
      ui.crashText.textContent = "Je voertuig wordt helemaal kapotgeslagen...";
    }
    state.shake = 1.4;
  }

  function finishCrash() {
    hide(ui.crash);
    ui.crash.classList.remove("crash-live");
    document.getElementById("btn-retry").classList.remove("hidden");
    resetRun();
    show(ui.hud);
    state.mode = "playing";
  }

  function applyWrongAnswer(message) {
    audio.wrong();
    ui.mathFeedback.textContent = message;
    ui.mathFeedback.className = "feedback bad";
    state.score = Math.max(0, state.score - 1);
    state.maxSpeed = Math.max(MIN_SPEED + 8, state.maxSpeed - 10);
    state.speed = Math.min(state.speed, state.maxSpeed);
    ui.hudScore.textContent = String(state.score);
    progress.score = state.score;
    saveProgress(progress);
  }

  function closeMathSoon(delay) {
    clearTimeout(mathCloseTimer);
    mathCloseTimer = setTimeout(() => {
      hide(ui.math);
      show(ui.hud);
      state.mathIn = MATH_EVERY;
      state.mathLocked = false;
      state.mode = "playing";
      dismissPolice();
    }, delay);
  }

  function openGarage() {
    clearTimeout(mathCloseTimer);
    keys.clear();
    audio.setEngine(0, selected.maxSpeed, false, 1, selected.model === "sepp");
    audio.stopChase();
    hideAllScreens();
    hide(ui.hud);
    hide(ui.bomb);
    hide(ui.policeAlert);
    clearTraffic();
    clearPolice();
    clearDebris();
    playerMesh.position.set(0, 0, 0);
    playerMesh.rotation.set(0, 0, 0);
    playerMesh.scale.set(1, 1, 1);
    ui.crash.classList.remove("crash-live");
    document.getElementById("btn-retry").classList.remove("hidden");
    renderGarage();
    show(ui.garage);
    state.mode = "garage";
    state.mathLocked = false;
    state.shake = 0;
  }

  function openMath() {
    state.mode = "math";
    state.problemsSeen += 1;
    state.answerLeft = answerLimit();
    state.mathLocked = false;
    state.problem = makeProblem();
    ui.mathQuestion.textContent = state.problem.prompt;
    ui.mathAnswer.value = "";
    ui.mathFeedback.textContent = "";
    ui.mathFeedback.className = "feedback";
    ui.mathTime.textContent = state.answerLeft.toFixed(1);
    hideAllScreens();
    show(ui.math);
    setTimeout(() => ui.mathAnswer.focus(), 40);
  }

  function finishStage() {
    state.mode = "clear";
    audio.setEngine(0, selected.maxSpeed, false, 1, selected.model === "sepp");
    audio.stopChase();
    progress.unlocked = 6;
    progress.score = Math.max(progress.score, state.score);
    saveProgress(progress);
    hide(ui.hud);
    hideAllScreens();
    if (selected.id === "boaz") {
      ui.clearTitle.textContent = "Rit gehaald!";
      ui.clearText.textContent = `Score: ${state.score}. De Boaz Auto heeft het gedaan.`;
    } else if (selected.id === "sepp") {
      ui.clearTitle.textContent = "Rit gehaald!";
      ui.clearText.textContent = `Score: ${state.score}. De Sepp Motor heeft het gedaan.`;
    } else if (selected.order === 4) {
      ui.clearTitle.textContent = "Kampioen!";
      ui.clearText.textContent = `Je hebt alle vier de auto's gereden. Score: ${state.score}.`;
    } else {
      ui.clearTitle.textContent = "Rit gehaald!";
      ui.clearText.textContent = `Score: ${state.score}.`;
    }
    show(ui.clear);
  }

  function updateHud() {
    ui.hudCar.textContent = selected.name;
    ui.hudStage.textContent = selected.id === "boaz" ? "Boaz" : selected.id === "sepp" ? "Sepp" : `${selected.order} / 4`;
    ui.hudScore.textContent = String(state.score);
    ui.hudSpeed.textContent = String(Math.round(state.speed));
    ui.hudTimer.textContent = String(Math.max(0, Math.ceil(state.mathIn)));
    ui.hudGear.textContent = String(state.gear);
    const ratio = Math.min(1, state.speed / (state.maxSpeed || selected.maxSpeed));
    ui.speedoFill.style.strokeDashoffset = String(SPEEDO_LENGTH * (1 - ratio));
    if (state.speed < MIN_SPEED && state.mode === "playing") {
      show(ui.bomb);
      if (state.bombLeft > 0) {
        ui.bombText.textContent = "De snelheidsbom tikt!";
        ui.bombCount.textContent = String(Math.ceil(state.bombLeft));
      } else {
        ui.bombText.textContent = "Te langzaam! Geef gas!";
        ui.bombCount.textContent = "!";
      }
    } else {
      hide(ui.bomb);
    }
    const closestPolice = police.reduce((best, car) => Math.max(best, car.position.z), -99);
    if (state.mode === "playing" && closestPolice > -6.2) show(ui.policeAlert);
    else hide(ui.policeAlert);
  }

  function overlaps(a, b) {
    const dx = Math.abs(a.position.x - b.position.x);
    const dz = Math.abs(a.position.z - b.position.z);
    return dx < (a.userData.size.w + b.userData.size.w) * 0.38 && dz < (a.userData.size.l + b.userData.size.l) * 0.36;
  }

  document.getElementById("btn-start").addEventListener("click", () => {
    audio.resume();
    hideAllScreens();
    renderGarage();
    show(ui.garage);
    state.mode = "garage";
  });

  document.getElementById("btn-race").addEventListener("click", () => {
    audio.resume();
    hideAllScreens();
    show(ui.hud);
    resetRun();
    state.mode = "playing";
  });

  document.getElementById("btn-retry").addEventListener("click", () => {
    audio.resume();
    hideAllScreens();
    show(ui.hud);
    resetRun();
    state.mode = "playing";
  });

  document.getElementById("btn-next").addEventListener("click", () => {
    if (selected.order < CARS.length) setPlayerCar(CARS[selected.order]);
    openGarage();
  });

  document.getElementById("btn-garage").addEventListener("click", openGarage);
  document.getElementById("btn-math-garage").addEventListener("click", openGarage);
  document.getElementById("btn-crash-garage").addEventListener("click", openGarage);

  function submitMathAnswer() {
    if (state.mode !== "math" || !state.problem || state.mathLocked) return;
    state.mathLocked = true;
    const value = Number(ui.mathAnswer.value);
    if (value === state.problem.answer) {
      audio.correct();
      ui.mathFeedback.textContent = "Goed zo!";
      ui.mathFeedback.className = "feedback ok";
      state.score += 1;
      state.solved += 1;
      ui.hudScore.textContent = String(state.score);
      progress.score = state.score;
      saveProgress(progress);
      state.speed = Math.min(state.maxSpeed, state.speed + 18);
      closeMathSoon(650);
    } else {
      applyWrongAnswer(`Fout. Het antwoord is ${state.problem.answer}.`);
      closeMathSoon(1100);
    }
  }

  document.getElementById("math-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitMathAnswer();
  });

  ui.mathAnswer.addEventListener("input", () => {
    if (state.mode !== "math" || !state.problem || state.mathLocked) return;
    const raw = ui.mathAnswer.value.trim();
    if (raw === "") return;
    if (Number(raw) === state.problem.answer) submitMathAnswer();
  });

  window.addEventListener("keydown", (event) => {
    keys.add(event.key.toLowerCase());
    if (event.key === "Escape" && ["playing", "math", "crashing", "clear"].includes(state.mode)) {
      openGarage();
    }
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(event.key.toLowerCase())) {
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

  document.querySelectorAll("#touch button").forEach((button) => {
    const map = { left: "arrowleft", right: "arrowright", gas: "arrowup", brake: "arrowdown" };
    const key = map[button.dataset.key];
    const press = (event) => {
      event.preventDefault();
      button.setPointerCapture?.(event.pointerId);
      keys.add(key);
    };
    const release = () => keys.delete(key);
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });

  function resizeRenderer() {
    const width = Math.round(window.visualViewport?.width || window.innerWidth);
    const height = Math.round(window.visualViewport?.height || window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  window.addEventListener("resize", resizeRenderer);
  window.visualViewport?.addEventListener("resize", resizeRenderer);
  window.addEventListener("gesturestart", (event) => event.preventDefault());
  document.addEventListener("touchmove", (event) => {
    if (event.target.closest("input, .screen")) return;
    event.preventDefault();
  }, { passive: false });

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.033);
    const playing = state.mode === "playing";

    if (playing) {
      const steer = (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + (keys.has("arrowright") || keys.has("d") ? -1 : 0);
      const gas = keys.has("arrowup") || keys.has("w");
      const brake = keys.has("arrowdown") || keys.has("s");

      state.gear = gearForSpeed(state.speed);
      const gearAccel = selected.accel * (1.12 - state.gear * 0.07);
      if (gas) state.speed += gearAccel * dt;
      else if (brake) state.speed -= 46 * dt;
      else if (state.speed < Math.min(136, state.maxSpeed)) state.speed += 22 * dt;
      else state.speed -= 7 * dt;
      state.speed = THREE.MathUtils.clamp(state.speed, 0, state.maxSpeed);

      state.x += steer * selected.handling * dt * (0.5 + state.speed / state.maxSpeed);
      playerMesh.rotation.z = THREE.MathUtils.lerp(playerMesh.rotation.z, -steer * 0.08, 0.12);
      playerMesh.rotation.y = THREE.MathUtils.lerp(playerMesh.rotation.y, -steer * 0.12, 0.12);
      playerMesh.position.x = state.x;
      if (playerMesh.userData.smoke) {
        playerMesh.userData.smoke.children.forEach((puff, index) => {
          puff.position.z -= dt * 1.4;
          puff.material.opacity = 0.2 + Math.abs(Math.sin(state.stageTime * 3 + index)) * 0.3;
          if (puff.position.z < -3.4) puff.position.z = -2.1;
        });
      }
      const spin = (state.speed / 3.6) * dt * 2.4;
      playerMesh.userData.wheels?.forEach((wheel) => {
        if (wheel.userData.spinner) wheel.userData.spinner.rotation.x += spin;
        else wheel.rotation.x += spin;
      });

      const metersPerSecond = state.speed / 3.6;
      state.distance += metersPerSecond * dt;
      state.stageTime += dt;
      state.mathIn -= dt;
      ui.hudScore.textContent = String(state.score);

      if (Math.abs(state.x) > ROAD_LIMIT) fail("crash");

      if (state.speed < MIN_SPEED) {
        state.bombArmed += dt;
        if (state.bombArmed > 2.1) {
          if (state.bombLeft <= 0) state.bombLeft = 5;
          state.bombLeft -= dt;
          if (state.bombLeft <= 0) fail("bomb");
        }
      } else {
        state.bombArmed = 0;
        state.bombLeft = 0;
      }

      traffic.forEach((car) => {
        const relative = (state.speed - car.userData.speed) / 3.6;
        car.position.z -= relative * dt;
        const trafficSpin = (car.userData.speed / 3.6) * dt * 2.4;
        car.userData.wheels?.forEach((wheel) => {
          if (wheel.userData.spinner) wheel.userData.spinner.rotation.x += trafficSpin;
          else wheel.rotation.x += trafficSpin;
        });
        if (car.position.z < -18) {
          car.position.z = 58 + Math.random() * 46;
          car.position.x = LANES[Math.floor(Math.random() * LANES.length)];
          car.userData.speed = 78 + Math.random() * 36;
        }
        if (overlaps(playerMesh, car) && state.mode === "playing") fail("crash");
      });

      if (state.speed > POLICE_SPEED) {
        if (police.length === 0) spawnPolice();
      } else if (police.length > 0) {
        dismissPolice();
      }

      police.forEach((car) => {
        const closing = state.speed < 108 ? 3.4 : 0.28;
        const chaseSpeed = state.speed + closing;
        car.userData.speed = THREE.MathUtils.lerp(car.userData.speed || chaseSpeed, chaseSpeed, 0.04);
        car.position.z += ((car.userData.speed - state.speed) / 3.6) * dt;
        car.position.x = THREE.MathUtils.lerp(car.position.x, state.x, 0.01);
        const flash = Math.sin(state.stageTime * 14) > 0;
        if (car.userData.siren) {
          car.userData.siren.red.material.emissiveIntensity = flash ? 3.2 : 0.3;
          car.userData.siren.blue.material.emissiveIntensity = flash ? 0.3 : 3.2;
        }
        car.userData.wheels?.forEach((wheel) => {
          wheel.rotation.x += (chaseSpeed / 3.6) * dt * 2.4;
        });
        if (car.position.z > 8) car.position.z = -14;
        if (car.position.z < -28) car.position.z = -14;
        if (overlaps(playerMesh, car) && state.mode === "playing") fail("police");
      });

      if (traffic.length < 12 && Math.random() < 0.03) spawnTraffic(true);
      if (state.mathIn <= 0 && state.mode === "playing") openMath();
      if (state.stageTime >= STAGE_SECONDS && state.mode === "playing") finishStage();
    } else if (state.mode === "math") {
      if (!state.mathLocked) {
        state.answerLeft -= dt;
        ui.mathTime.textContent = Math.max(0, state.answerLeft).toFixed(1);
        if (state.answerLeft <= 0) {
          state.mathLocked = true;
          applyWrongAnswer(`Tijd om. Het antwoord is ${state.problem.answer}.`);
          closeMathSoon(1100);
        }
      }
    } else if (state.mode === "crashing") {
      state.crashTime += dt;
      state.speed = Math.max(0, state.speed - 38 * dt);
      playerMesh.rotation.y += dt * 5.4;
      playerMesh.rotation.z += dt * 2.8;
      playerMesh.rotation.x = Math.sin(state.crashTime * 7) * 0.35;
      playerMesh.position.y = Math.abs(Math.sin(state.crashTime * 8)) * Math.max(0, 0.55 - state.crashTime * 0.08);
      playerMesh.position.x = state.x + Math.sin(state.crashTime * 9) * 0.35;
      state.shake = 0.8;
      state.distance += (state.speed / 3.6) * dt * 0.35;

      if (state.crashTime > 0.35) {
        playerMesh.userData.wheels?.forEach((wheel, index) => {
          if (state.crashTime > 0.35 + index * 0.18) detachPart(wheel, 1.1);
        });
      }
      if (state.crashTime > 1.3) {
        playerMesh.userData.parts?.forEach((part, index) => {
          if (state.crashTime > 1.3 + index * 0.22) detachPart(part, 1.25);
        });
      }
      if (state.crashTime > 2.6 && !state.wrecked) {
        scorchCar(playerMesh);
        playerMesh.scale.set(1.08, 0.62, 1.12);
        state.wrecked = true;
        burst(0x333333, 30);
      }
      if (state.crashTime > 3.4) {
        playerMesh.scale.set(1.18, 0.38, 1.22);
        playerMesh.rotation.x = 0.55;
      }
      if (Math.random() < 0.7) burst(state.crashTime > 2.6 ? 0x2b2b2b : 0xff7a2a, 4);
      if (state.crashTime >= 5.6) finishCrash();
    } else if (state.mode === "garage" || state.mode === "menu") {
      playerMesh.rotation.y += dt * 0.45;
      playerMesh.position.set(0, 0, 0);
    } else {
      playerMesh.rotation.y = THREE.MathUtils.lerp(playerMesh.rotation.y, 0, 0.08);
    }

    world.update(state.distance, state.x);
    audio.setEngine(state.speed, state.maxSpeed || selected.maxSpeed, playing, state.gear, selected.model === "sepp");
    if (!["playing", "math"].includes(state.mode) || police.length === 0) audio.stopChase();

    debris.forEach((part) => {
      if (!part.userData.vel) return;
      part.position.addScaledVector(part.userData.vel, dt);
      part.userData.vel.y -= 14 * dt;
      part.rotation.x += part.userData.spin.x * dt;
      part.rotation.y += part.userData.spin.y * dt;
      part.rotation.z += part.userData.spin.z * dt;
      if (part.position.y < 0.2) {
        part.position.y = 0.2;
        part.userData.vel.y *= -0.28;
        part.userData.vel.x *= 0.82;
        part.userData.vel.z *= 0.82;
      }
    });

    particles.forEach((p) => {
      p.userData.life -= dt;
      p.position.addScaledVector(p.userData.vel, dt);
      p.userData.vel.y -= 12 * dt;
    });
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].userData.life <= 0) {
        scene.remove(particles[i]);
        particles.splice(i, 1);
      }
    }

    const preview = state.mode === "garage" || state.mode === "menu";
    const crashing = state.mode === "crashing";
    const camX = preview ? 4.4 : crashing ? state.x + 4.2 : state.x * 0.22;
    const camY = preview ? 1.55 : crashing ? 2.2 : 3.25;
    const camZ = preview ? 6.4 : crashing ? -6.4 : -16.4;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, camX, 0.08);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, camY + (state.shake > 0 ? Math.random() * 0.2 : 0), 0.1);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, camZ, 0.08);
    camera.lookAt(preview ? 0 : state.x * 0.3, preview ? 0.7 : crashing ? 0.7 : 1.05, preview ? 0 : crashing ? 0 : 11);
    if (state.shake > 0) state.shake -= dt;

    if (playing || state.mode === "math" || state.mode === "crashing") updateHud();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  camera.position.set(3.6, 1.35, 5.4);
  tick();
}

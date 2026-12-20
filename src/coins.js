import * as THREE from "three";

// Rows of gold coins in the lanes. They lie still on the road, so they come towards the
// player at the player's own speed. Driving through one picks it up.
const ROW_LENGTH = 5;
const ROW_GAP = 3.2;
const PICKUP_X = 1.2;
const PICKUP_Z = 1.8;

export function createCoins(scene, lanes) {
  const geometry = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 20);
  geometry.rotateZ(Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffc928,
    emissive: 0x7a5200,
    emissiveIntensity: 0.6,
    metalness: 0.7,
    roughness: 0.3,
  });
  const coins = [];
  let nextRowIn = 0;
  let spin = 0;

  function spawnRow(startZ) {
    const x = lanes[Math.floor(Math.random() * lanes.length)];
    for (let i = 0; i < ROW_LENGTH; i += 1) {
      const coin = new THREE.Mesh(geometry, material);
      coin.position.set(x, 0.75, startZ + i * ROW_GAP);
      coin.castShadow = true;
      scene.add(coin);
      coins.push(coin);
    }
  }

  return {
    reset() {
      coins.splice(0).forEach((coin) => scene.remove(coin));
      nextRowIn = 2;
      spawnRow(40);
    },

    // Returns how many coins the player picked up this frame.
    update(dt, speed, playerX) {
      const step = (speed / 3.6) * dt;
      spin += dt * 4;
      let picked = 0;
      for (let i = coins.length - 1; i >= 0; i -= 1) {
        const coin = coins[i];
        coin.position.z -= step;
        coin.rotation.y = spin + coin.position.z * 0.3;
        coin.position.y = 0.75 + Math.sin(spin * 1.5 + coin.position.z) * 0.08;
        const hit = Math.abs(coin.position.x - playerX) < PICKUP_X && Math.abs(coin.position.z) < PICKUP_Z;
        if (hit || coin.position.z < -20) {
          scene.remove(coin);
          coins.splice(i, 1);
          if (hit) picked += 1;
        }
      }
      nextRowIn -= dt;
      if (nextRowIn <= 0) {
        spawnRow(70 + Math.random() * 30);
        nextRowIn = 2.5 + Math.random() * 2.5;
      }
      return picked;
    },

    clear() {
      coins.splice(0).forEach((coin) => scene.remove(coin));
    },
  };
}

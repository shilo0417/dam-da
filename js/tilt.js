// 기울기 반응: 폰을 기울인 방향으로 중력. 끄면 항상 화면 아래 방향.
import { store } from './store.js';

export const tilt = { gx: 0, gy: 1, active: false, permission: 'unknown', shake: 0, force: false }; // force: 설정과 상관없이 기울기 반응 (첫 화면)
let listening = false;
let lastA = null;

function screenAngle() {
  const o = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  return ((o % 360) + 360) % 360;
}

function onOrient(e) {
  if (!store.state.settings.tilt) return;
  if (e.beta == null || e.gamma == null) return;
  const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
  // 기기 기준 중력 방향 (화면 평면에 투영)
  let x = Math.sin(g) * Math.cos(b), y = Math.sin(b);
  const ang = screenAngle();
  if (ang === 90) [x, y] = [-y, x];
  else if (ang === 180) [x, y] = [-x, -y];
  else if (ang === 270) [x, y] = [y, -x];
  const len = Math.hypot(x, y);
  // 폰을 거의 눕혀 두면(화면이 하늘을 봄) 기울기가 작아 → 아래 방향을 약하게 유지
  if (len < 0.12) { x = 0; y = 0.35; }
  tilt.gx = tilt.gx * 0.75 + x * 0.25;
  tilt.gy = tilt.gy * 0.75 + y * 0.25;
  tilt.active = true;
}
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a) return;
  if (lastA) {
    const d = Math.abs(a.x - lastA.x) + Math.abs(a.y - lastA.y) + Math.abs(a.z - lastA.z);
    if (d > 28) tilt.shake = Math.min(1, tilt.shake + 0.5);
  }
  lastA = { x: a.x, y: a.y, z: a.z };
}

export function needsPermission() {
  return typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
}

// 아이폰은 사용자가 한 번 터치했을 때 허용을 받아야 함
export async function requestTilt() {
  try {
    if (needsPermission()) {
      const r = await DeviceOrientationEvent.requestPermission();
      tilt.permission = r;
      if (r !== 'granted') return false;
      try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch (e) {}
    } else tilt.permission = 'granted';
    startTilt();
    return true;
  } catch (e) { tilt.permission = 'denied'; return false; }
}

export function startTilt() {
  if (listening) return;
  if (needsPermission() && tilt.permission !== 'granted') return;
  window.addEventListener('deviceorientation', onOrient);
  window.addEventListener('devicemotion', onMotion);
  listening = true;
}
export function stopTilt() {
  window.removeEventListener('deviceorientation', onOrient);
  window.removeEventListener('devicemotion', onMotion);
  listening = false; tilt.active = false; tilt.gx = 0; tilt.gy = 1;
}

// 지금 적용할 중력
export function gravity() {
  if ((!store.state.settings.tilt && !tilt.force) || !tilt.active) return { x: 0, y: 1 };
  return { x: tilt.gx, y: tilt.gy };
}

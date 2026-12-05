// 기울기 반응: 폰을 기울인 방향으로 중력. 끄면 항상 화면 아래 방향.
import { store } from './store.js';
import { typing } from './device.js';

export const tilt = { gx: 0, gy: 1, active: false, permission: 'unknown', shake: 0, force: false }; // force: 설정과 상관없이 기울기 반응 (첫 화면)
let listening = false;
let lastA = null;

// 화면이 기기에 대해 얼마나 돌아가 있는지 (0/90/180/270).
// 패드는 가로·세로 어느 쪽으로도 쓰는데, 브라우저마다 돌림 각도의 방향(시계/반시계)을 다르게 알려 주거나 아예 0으로 알려 주는 경우가 있어
// (아이패드 가로에서 병 속 별이 옆벽에 붙어 둥둥 뜨던 원인) → 화면이 가로인지 세로인지는 창 모양으로 확실히 알고,
// 가로일 때 90/270 중 어느 쪽인지는 '화면이 돌아간 순간 중력이 화면 아래를 향하는 쪽'으로 정함 (기기가 화면을 돌리는 원리와 같음)
function reportedAngle() {
  const o = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : null);
  return o == null ? null : ((o % 360) + 360) % 360;
}
// 글자 입력 중에는 키보드 때문에 창 모양이 바뀌므로 화면이 돌아간 것으로 보지 않음
const isLandscape = () => (typing() && wasLand != null) ? wasLand : innerWidth > innerHeight;
let angle = null, needCalib = true, wasLand = null;
function markScreenChange() { const l = isLandscape(); if (l !== wasLand || angle == null) { wasLand = l; needCalib = true; } }
window.addEventListener('resize', markScreenChange);
window.addEventListener('orientationchange', () => { needCalib = true; });
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', () => { needCalib = true; });
function rotate(x, y, ang) {
  if (ang === 90) return [-y, x];
  if (ang === 180) return [-x, -y];
  if (ang === 270) return [y, -x];
  return [x, y];
}
function screenAngle(x, y) {
  markScreenChange();
  const land = isLandscape(), rep = reportedAngle();
  const cands = land ? [90, 270] : [0, 180];
  const fallback = cands.includes(rep) ? rep : cands[0];
  if (needCalib || angle == null || !cands.includes(angle)) {
    angle = fallback;
    if (land && Math.hypot(x, y) > 0.5) {
      // 두 후보 중 중력이 화면 아래(+y)를 더 향하는 쪽
      angle = rotate(x, y, 90)[1] >= rotate(x, y, 270)[1] ? 90 : 270;
      needCalib = false;
    } else if (!land) needCalib = false; // 세로는 알려 준 값(대개 0)을 믿음: 누운 채 옆으로 들어도 뒤집히지 않게
  }
  return angle;
}

function onOrient(e) {
  if (!store.state.settings.tilt && !tilt.force) return;
  if (e.beta == null || e.gamma == null) return;
  const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
  // 기기 기준 중력 방향 (화면 평면에 투영)
  let x = Math.sin(g) * Math.cos(b), y = Math.sin(b);
  [x, y] = rotate(x, y, screenAngle(x, y));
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

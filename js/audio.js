// 소리는 파일 없이 코드로 합성합니다 (Web Audio). 기본은 꺼짐.
import { store } from './store.js';

let ac = null, master = null;
let lastPlay = 0, playingNow = 0;
const MAX_PER_100MS = 4;

function ctx() {
  if (!store.state.settings.sound) return null;
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
export function unlockAudio() { if (store.state.settings.sound) ctx(); }

function budget() {
  const now = performance.now();
  if (now - lastPlay > 100) { lastPlay = now; playingNow = 0; }
  if (playingNow >= MAX_PER_100MS) return false;
  playingNow++; return true;
}

function tone({ f = 800, type = 'sine', dur = 0.12, vol = 0.2, attack = 0.002, f2 = null, delay = 0 }) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise({ dur = 0.08, vol = 0.15, hp = 2000, lp = 8000, delay = 0 }) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const h = a.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp;
  const l = a.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(h); h.connect(l); l.connect(g); g.connect(master); src.start(t);
}

// 종이 사각사각: 짧은 알갱이들이 불규칙하게 이어지는 거친 잡음 (두드리는 '탁' 소리 없이)
function scratch({ dur = 0.12, vol = 0.15, delay = 0, center = 4200 }) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
  let env = 0, target = 0;
  for (let i = 0; i < len; i++) {
    if (Math.random() < 0.004) target = 0.3 + Math.random() * 0.7;   // 알갱이 시작
    target *= 0.9985; env += (target - env) * 0.08;
    const fade = Math.min(1, i / (len * 0.08)) * Math.min(1, (len - i) / (len * 0.35));
    d[i] = (Math.random() * 2 - 1) * env * fade;
  }
  const src = a.createBufferSource(); src.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = center; bp.Q.value = 0.7;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
  const g = a.createGain(); g.gain.value = vol * 2.2;
  src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(master); src.start(t);
}

// 부딪힌 세기(0~1)와 크기에 따라 소리가 달라짐
export function hit(kind, strength = 0.5, size = 1, glass = false) {
  if (!store.state.settings.sound || strength < 0.06 || !budget()) return;
  const v = Math.min(0.35, strength * 0.4);
  const pitch = 1 / Math.sqrt(size) * (0.9 + Math.random() * 0.2);
  if (kind === 'marble') {
    tone({ f: 2400 * pitch, f2: 2200 * pitch, type: 'sine', dur: 0.18, vol: v });
    tone({ f: 3700 * pitch, type: 'sine', dur: 0.08, vol: v * 0.5 });
    if (glass) tone({ f: 1500 * pitch, dur: 0.25, vol: v * 0.6 });
  } else if (kind === 'candy') {
    tone({ f: 1100 * pitch, f2: 700 * pitch, type: 'triangle', dur: 0.05, vol: v * 0.9 });
    noise({ dur: 0.03, vol: v * 0.3, hp: 3000 });
  } else if (kind === 'star') {
    // 종이별끼리 닿는 소리: 낮고 부드러운 '톡'에 아주 짧은 사각임 (긁는 소리만 나면 거슬려서)
    noise({ dur: 0.035, vol: v * 0.55, hp: 300, lp: 1600 * pitch });
    scratch({ dur: 0.04, vol: v * 0.25, center: 3200 * pitch });
  } else if (kind === 'lid') {
    tone({ f: 500, f2: 380, type: 'triangle', dur: 0.08, vol: v });
  }
}
export function pop() {
  tone({ f: 260, f2: 900, type: 'sine', dur: 0.09, vol: 0.4 });
  noise({ dur: 0.05, vol: 0.25, hp: 600, lp: 3000 });
}
export function bubble() {
  if (!store.state.settings.sound || !budget()) return;
  const f = 500 + Math.random() * 500;
  tone({ f, f2: f * 2.2, type: 'sine', dur: 0.09, vol: 0.12 });
}
export function stick() { tone({ f: 300, f2: 180, type: 'triangle', dur: 0.06, vol: 0.22 }); noise({ dur: 0.03, vol: 0.12, hp: 1500 }); }
export function peel() { noise({ dur: 0.22, vol: 0.18, hp: 2500, lp: 9000 }); }
// 사탕 포장 벗기기: 화면 애니메이션과 같은 박자로 (start ms 뒤 비틀기 시작, 비틀기 330ms → 찢어짐 → 반쪽이 떨어지며 바스락)
export function candyUnwrap(start = 380) {
  const s0 = start / 1000;
  // 비틀며 꼬는 동안: 잘게 바스락 세 번
  scratch({ dur: 0.09, vol: 0.12, center: 5200, delay: s0 });
  scratch({ dur: 0.08, vol: 0.13, center: 4600, delay: s0 + 0.12 });
  scratch({ dur: 0.08, vol: 0.14, center: 5000, delay: s0 + 0.23 });
  // 찢어지는 순간: 밝고 짧은 '찍'
  noise({ dur: 0.07, vol: 0.24, hp: 3200, lp: 11000, delay: s0 + 0.33 });
  scratch({ dur: 0.14, vol: 0.16, center: 3800, delay: s0 + 0.36 });
  // 반쪽들이 구겨지며 떨어짐
  scratch({ dur: 0.18, vol: 0.10, center: 3000, delay: s0 + 0.6 });
}
export function rustle() { scratch({ dur: 0.26, vol: 0.16 }); }
// 종이 요소를 손으로 집을 때
export function grab() { if (!store.state.settings.sound || !budget()) return; scratch({ dur: 0.1, vol: 0.12, center: 4800 }); }
export function chime() {
  [880, 1108, 1318].forEach((f, i) => tone({ f, dur: 0.35, vol: 0.14, delay: i * 0.07 }));
}
// 종탑 종: 맑은 종소리 두 번 (0.9.19)
export function bell() { [[1046, 0], [1318, 0.02], [784, 0.32], [988, 0.34]].forEach(([f, d]) => tone({ f, dur: 0.9, vol: 0.12, delay: d })); }
export function tick() { tone({ f: 1800, type: 'sine', dur: 0.03, vol: 0.08 }); }

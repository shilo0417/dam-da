// 내 기록 파일 (0.9.25): 서버와 상관없이 내 병/마음/방/도전과제/이미지를 파일 하나로 저장하고 되살림
// - 서버가 잠들거나 사라져도, 폰을 바꿔도 이 파일만 있으면 되살릴 수 있게
// - 파일은 JSON. 이미지는 data URL로 같이 들어감 (이미지함 최대 30장이라 보통 수 MB)
// - 되살리면 지금 모임의 병/마음/방이 파일 내용으로 바뀌고, 서버에도 다시 올라감 (sync.js가 바뀐 걸 알아챔)
import { store, newRoom } from './store.js';
import { imgStore } from './db.js';
import { VERSION } from './version.js';
import { ymd } from './util.js';

const KIND = 'damda-my-backup';
const MAX_IMAGES = 30;

const toDataURL = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const toBlob = async url => (await fetch(url)).blob();

async function imageRec(id) {
  let rec = await imgStore.get(id).catch(() => null);
  if (!rec) { // 다른 기기에서 올려 이 기기에 아직 없는 이미지는 서버에서 받아 옴
    try { const { remoteImage } = await import('./sync.js'); rec = await remoteImage(id); } catch (e) { rec = null; }
  }
  return rec;
}

export async function buildBackup() {
  const s = store.state;
  const images = [];
  let missing = 0;
  for (const im of s.images || []) {
    const rec = await imageRec(im.id);
    if (!rec || !rec.big) { missing++; continue; }
    images.push({ id: im.id, w: im.w, h: im.h, at: im.at, big: await toDataURL(rec.big), thumb: rec.thumb ? await toDataURL(rec.thumb) : null });
  }
  const data = {
    kind: KIND, v: 1, app: VERSION, savedAt: new Date().toISOString(),
    group: s.server && s.server.name, nick: s.me && s.me.nick,
    years: s.years, elements: s.elements, room: s.room,
    ach: s.ach || {}, stats: s.stats || {}, images,
  };
  return { data, missing, count: Object.values(s.elements || {}).filter(e => !e.empty).length };
}

// 폰은 공유 창(드라이브, 카톡 나에게 보내기 등)으로, PC는 내려받기로
export async function saveBackupFile() {
  const { data, missing, count } = await buildBackup();
  const name = `담다_내기록_${ymd(new Date())}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return { ok: true, missing, count, size: blob.size }; }
    catch (e) { if (e && e.name === 'AbortError') return { ok: false, cancelled: true }; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return { ok: true, missing, count, size: blob.size };
}

export function pickBackupFile() {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return resolve(null);
      try {
        const d = JSON.parse(await f.text());
        if (!d || d.kind !== KIND || !d.years || !d.elements) return resolve({ error: '담다 기록 파일이 아니에요' });
        resolve({ data: d, count: Object.values(d.elements).filter(e => !e.empty).length });
      } catch (e) { resolve({ error: '파일을 읽지 못했어요' }); }
    };
    inp.click();
  });
}

export async function restoreFromBackup(d) {
  const s = store.state;
  // 지금 기록도 혹시 몰라 이 기기에 한 벌 보관 (sync.js의 '이전 체험 기록 되살리기'와 같은 자리, 30일)
  try { const { kv } = await import('./db.js'); await kv.set('backup:before-new', { at: Date.now(), years: s.years, elements: s.elements, room: s.room }); } catch (e) {}
  s.years = d.years || {}; s.elements = d.elements || {}; s.room = Object.assign(newRoom(), d.room || {});
  s.ach = Object.assign({}, d.ach || {}, s.ach || {});
  const st2 = Object.assign({}, s.stats || {});
  for (const [k, v] of Object.entries(d.stats || {})) if (typeof v === 'number') st2[k] = Math.max(v, st2[k] || 0);
  s.stats = st2;
  // 이미지: 이 기기에 없는 것만 더함. 지운 이미지 목록에서 빼서 다시 지워지지 않게, 서버에 다시 올리게(up 없음)
  const have = new Map((s.images || []).map(i => [i.id, i]));
  const gone = Object.assign({}, s.imagesGone || {});
  for (const im of d.images || []) {
    try {
      const rec = { big: await toBlob(im.big), thumb: im.thumb ? await toBlob(im.thumb) : await toBlob(im.big) };
      await imgStore.set(im.id, rec);
      delete gone[im.id];
      if (!have.has(im.id)) have.set(im.id, { id: im.id, w: im.w, h: im.h, bytes: rec.big.size + rec.thumb.size, at: im.at || Date.now() });
      else have.get(im.id).up = false;
    } catch (e) { console.warn('restore image', e); }
  }
  s.imagesGone = gone;
  s.images = [...have.values()].sort((a, b) => a.at - b.at).slice(-MAX_IMAGES);
  store.ensureYear();
  await store.saveNow(); // 서버에 로그인해 있으면 바뀐 걸 알아채서 올림
}

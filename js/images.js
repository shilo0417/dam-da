// 내 이미지함: 올릴 때 작게 줄여 저장하고, 편집할 때 골라 씀
import { imgStore } from './db.js';
import { remoteImage, removeRemoteImage } from './sync.js';
// 이 기기에 없으면 서버에서 받아 옴 (다른 기기에서 올린 이미지, 2단계)
// 다른 사람 공간의 이미지는 그 사람 폴더에서 (주인은 together.js가 목록을 받을 때 적어 둠)
const owners = new Map();
export function setImageOwner(id, uid) { if (id && uid) owners.set(id, uid); }
const record = async id => (await imgStore.get(id)) || (await remoteImage(id, owners.get(id)));
import { store } from './store.js';
import { uid } from './util.js';

export const IMAGE_LIMIT = 30;
const cache = new Map(); // id -> ImageBitmap|HTMLImageElement
const loading = new Map();

async function blobToBitmap(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) {} }
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(blob); });
}

async function resize(file, maxSide, quality = 0.82) {
  const bmp = await blobToBitmap(file);
  const sc = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise(res => c.toBlob(b => res(b), 'image/webp', quality));
  const out = blob && blob.type === 'image/webp' ? blob : await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
  return { blob: out, w, h };
}

export async function addImages(files) {
  const st = store.state;
  const added = [];
  for (const f of files) {
    if (st.images.length >= IMAGE_LIMIT) break;
    if (!f.type.startsWith('image/')) continue;
    try {
      const big = await resize(f, 1280);
      const thumb = await resize(f, 256, 0.75);
      const id = uid();
      await imgStore.set(id, { big: big.blob, thumb: thumb.blob });
      st.images.push({ id, w: big.w, h: big.h, bytes: big.blob.size + thumb.blob.size, at: Date.now() });
      added.push(id);
    } catch (e) { console.warn('image fail', e); }
  }
  store.save(); store.emit('images');
  return added;
}

export async function removeImage(id) {
  const st = store.state;
  st.images = st.images.filter(i => i.id !== id);
  st.imagesGone = Object.assign({}, st.imagesGone || {}, { [id]: Date.now() }); // 다른 기기에서도 지워지게 (sync.js)
  await imgStore.del(id);
  removeRemoteImage(id);
  cache.delete(id); cache.delete(id + ':t');
  // 이 이미지를 쓰던 곳에서 빼기
  for (const el of Object.values(st.elements)) if (el.img && el.img.id === id) el.img = null;
  for (const sp of Object.values(st.years)) if (sp.bgImg && sp.bgImg.id === id) sp.bgImg = null;
  // 방의 액자, 앨범에서도 빼기 (0.9.13. 예전엔 액자에 빈 사진 자리가 남았음)
  for (const it of (st.room && st.room.items) || []) {
    if (it.photos) it.photos = it.photos.filter(p => p !== id);
    if (it.img === id) it.img = it.photos && it.photos.length ? it.photos[0] : null;
  }
  store.save(); store.emit('images'); store.emit('elements');
}

// 바로 쓸 수 있으면 돌려주고, 아니면 불러온 뒤 'img' 알림
export function getImage(id, thumb = false) {
  if (!id) return null;
  const key = thumb ? id + ':t' : id;
  if (cache.has(key)) return cache.get(key);
  if (!loading.has(key)) {
    loading.set(key, record(id).then(async rec => {
      if (!rec) { loading.delete(key); return null; } // 인터넷이 없어 못 받았으면 다음에 다시
      const bmp = await blobToBitmap(thumb ? rec.thumb : rec.big);
      // 폰(특히 안드로이드)에서 ImageBitmap을 오래 여러 번 그리면 GPU 메모리에서 밀려나
      // 이미지 자리에 깨진 블록(노이즈)이 생길 수 있음 → 메모리 캔버스로 한 번 옮겨서 사용
      const max = 640, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(bmp.width * sc)); cv.height = Math.max(1, Math.round(bmp.height * sc));
      cv.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, cv.width, cv.height);
      if (bmp.close) bmp.close();
      cache.set(key, cv); store.emit('img');
      return cv;
    }).catch(() => null));
  }
  return null;
}
// 원본(줄여서 저장한 큰 그림) 주소: 앨범 펼쳐 보기용 (0.9.13)
const bigURLs = new Map();
export async function bigURL(id) {
  if (bigURLs.has(id)) return bigURLs.get(id);
  const rec = await record(id); if (!rec) return '';
  const u = URL.createObjectURL(rec.big); bigURLs.set(id, u); return u;
}
export async function thumbURL(id) {
  const rec = await record(id);
  return rec ? URL.createObjectURL(rec.thumb) : '';
}

// 배경용: 원본 이미지 주소 + 평균 색 (배경 밝기 판단용)
const bgCache = new Map();
export async function bgInfo(id) {
  if (!id) return null;
  if (bgCache.has(id)) return bgCache.get(id);
  const rec = await record(id); if (!rec) return null;
  const url = URL.createObjectURL(rec.big);
  const bmp = await blobToBitmap(rec.thumb);
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4, hex = '#' + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('');
  const info = { url, avg: hex };
  bgCache.set(id, info);
  return info;
}

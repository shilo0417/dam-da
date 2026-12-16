// 앨범 (0.9.13): 방 소품 '앨범', '사진 줄'에 사진 여러 장을 넣고 대표 사진을 고름. 방에서 누르면 펼쳐서 넘겨 봄 (놀러 간 사람도)
// 사진은 '내 이미지함'에서 고름: 올릴 때 자동으로 줄여 저장하는 것, 한 사람 30장 한도는 이미지함 그대로
import { h } from '../util.js';
import { store } from '../store.js';
import { thumbURL, bigURL, IMAGE_LIMIT } from '../images.js';
import { albumPhotos, ALBUM_MAX } from '../art/furniture.js';
import { page, toast, icon } from './kit.js';
import { pickImage } from './images.js';

const mb = bytes => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0);

// 편집 창(방 꾸미기)에서 고른 앨범의 사진 줄: 넣기, 대표로, 빼기
export function albumRows(sel, rerender, onChange, name = '앨범') {
  const ids = albumPhotos(sel);
  const st = store.state;
  const used = (st.images || []).reduce((a, i) => a + (i.bytes || 0), 0);
  const strip = h('div', { class: 'album-strip' });
  ids.forEach((id, i) => {
    const img = h('img', { alt: '', loading: 'lazy' });
    thumbURL(id).then(u => { if (u) img.src = u; });
    const cover = i === 0;
    strip.append(h('div', { class: 'album-th' + (cover ? ' cover' : '') },
      h('button', { class: 'album-th-img', 'aria-label': cover ? '대표 사진' : '대표 사진으로', onclick: () => { if (cover) return; sel.img = id; onChange && onChange(); rerender(); toast('대표 사진으로 정했어요'); } }, img, cover ? h('span', { class: 'album-badge' }, '대표') : null),
      h('button', { class: 'album-th-x', 'aria-label': '사진 빼기', onclick: () => {
        sel.photos = ids.filter(p => p !== id);
        if (sel.img === id) sel.img = sel.photos[0] || null;
        onChange && onChange(); rerender();
      } }, icon('x'))));
  });
  const add = () => {
    const room = ALBUM_MAX - ids.length;
    if (room <= 0) return toast(`${name} 하나에 ${ALBUM_MAX}장까지 넣을 수 있어요`);
    pickImage({ title: `${name}에 넣을 사진 (${room}장까지)`, multi: true, max: room }).then(pick => {
      if (!pick || !pick.length) return;
      const now = albumPhotos(sel);
      const add = pick.filter(p => !now.includes(p));
      sel.photos = [...now, ...add].slice(0, ALBUM_MAX);
      if (!sel.img) sel.img = sel.photos[0];
      onChange && onChange(); rerender();
    });
  };
  return [
    h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, '사진'),
      h('div', { class: 'stack' },
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn small', onclick: add }, ids.length ? '사진 더 넣기' : '사진 넣기'),
          ids.length ? h('button', { class: 'btn small ghost', onclick: () => openAlbum(sel, { title: name }) }, '펼쳐 보기') : null),
        ids.length ? strip : null,
        h('p', { class: 'muted small' }, ids.length
          ? `${ids.length}/${ALBUM_MAX}장. 사진을 누르면 대표 사진(방에 보이는 사진)이 돼요.`
          : `한 장만 넣어도 되고 ${ALBUM_MAX}장까지 넣을 수 있어요. 맨 앞 사진이 대표 사진이에요.`),
        h('p', { class: 'muted small' }, `내 이미지함 ${(st.images || []).length}/${IMAGE_LIMIT}장, 약 ${mb(used)}MB 사용 중`))),
  ];
}

// 펼쳐 보기: 큰 사진 + 좌우로 넘기기 + 아래 작은 사진 줄
export function openAlbum(item, { title = '앨범' } = {}) {
  const ids = albumPhotos(item);
  if (!ids.length) return;
  let cur = 0;
  const big = h('img', { class: 'album-big', alt: '' });
  const count = h('div', { class: 'album-count' });
  const strip = h('div', { class: 'album-strip view' });
  const ths = ids.map((id, i) => {
    const img = h('img', { alt: '', loading: 'lazy' }); thumbURL(id).then(u => { if (u) img.src = u; });
    const b = h('button', { class: 'album-th-img', 'aria-label': `${i + 1}번째 사진`, onclick: () => show(i) }, img, i === 0 ? h('span', { class: 'album-badge' }, '대표') : null);
    strip.append(h('div', { class: 'album-th' }, b)); return b;
  });
  let token = 0;
  const show = i => {
    cur = (i + ids.length) % ids.length;
    const my = ++token;
    big.classList.add('loading');
    // 작은 그림을 먼저 보여 주고 큰 그림이 오면 바꿈 (남의 앨범은 서버에서 받아 옴)
    thumbURL(ids[cur]).then(u => { if (my === token && u && !big.dataset.big) big.src = u; });
    big.dataset.big = '';
    bigURL(ids[cur]).then(u => { if (my !== token) return; if (u) { big.src = u; big.dataset.big = '1'; } big.classList.remove('loading'); });
    count.textContent = `${cur + 1} / ${ids.length}`;
    ths.forEach((b, k) => b.classList.toggle('on', k === cur));
    ths[cur].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  };
  const prev = h('button', { class: 'album-nav prev', 'aria-label': '이전 사진', onclick: () => show(cur - 1) }, icon('back'));
  const next = h('button', { class: 'album-nav next', 'aria-label': '다음 사진', onclick: () => show(cur + 1) }, icon('back'));
  const stage = h('div', { class: 'album-stage' }, big, ids.length > 1 ? prev : null, ids.length > 1 ? next : null);
  // 옆으로 밀어서 넘기기
  let sx = null;
  stage.addEventListener('pointerdown', e => { sx = e.clientX; });
  stage.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40 && ids.length > 1) show(cur + (dx < 0 ? 1 : -1)); });
  stage.addEventListener('pointercancel', () => { sx = null; });
  const body = h('div', { class: 'album-view' }, stage, count, ids.length > 1 ? strip : null);
  page(title, body, { cls: 'album-page' });
  requestAnimationFrame(() => show(0));
}

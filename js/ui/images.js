// 내 이미지함 화면과 이미지 고르기
import { h } from '../util.js';
import { store } from '../store.js';
import { addImages, removeImage, thumbURL, IMAGE_LIMIT } from '../images.js';
import { page, sheet, toast, confirmBox, icon } from './kit.js';

function fileInput(onFiles) {
  const inp = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  inp.addEventListener('change', () => { onFiles([...inp.files]); inp.value = ''; });
  return inp;
}

async function upload(files, after) {
  const st = store.state;
  const room = IMAGE_LIMIT - st.images.length;
  if (room <= 0) { toast(`이미지는 ${IMAGE_LIMIT}장까지 올려 둘 수 있어요`); return; }
  if (files.length > room) toast(`${room}장만 올렸어요 (최대 ${IMAGE_LIMIT}장)`);
  toast('이미지를 줄여서 저장하는 중…', 1500);
  await addImages(files.slice(0, room));
  after && after();
}

function grid(selectable, selected, onToggle) {
  const g = h('div', { class: 'img-grid' });
  for (const im of store.state.images) {
    const cell = h('button', { class: 'img-cell' + (selected && selected.has(im.id) ? ' on' : ''), 'aria-label': '이미지', onclick: () => onToggle(im.id, cell) });
    const img = h('img', { alt: '', loading: 'lazy' });
    // 못 불러오면 깨진 그림 대신 안내 (인터넷이 없거나 서버에 파일이 없을 때)
    thumbURL(im.id).then(u => { if (u) img.src = u; else cell.classList.add('missing'); });
    cell.append(img, h('span', { class: 'img-missing' }, '불러오지 못했어요'));
    if (selectable) cell.append(h('span', { class: 'img-check' }, icon('check')));
    g.append(cell);
  }
  return g;
}

export function openImages() {
  const body = h('div', { class: 'images-page' });
  const inp = fileInput(files => upload(files, render));
  const render = () => {
    body.innerHTML = '';
    const st = store.state;
    body.append(
      h('p', { class: 'muted' }, `이미지를 미리 올려 두면 편집할 때 골라 쓸 수 있어요. 올릴 때 자동으로 작게 줄여 저장해요. (${st.images.length}/${IMAGE_LIMIT}장)`),
      h('button', { class: 'btn primary wide', disabled: st.images.length >= IMAGE_LIMIT, onclick: () => inp.click() }, icon('image'), ' 이미지 올리기'),
      st.images.length ? grid(false, null, async id => {
        const ok = await confirmBox('이 이미지를 지울까요? 이 이미지를 쓰던 마음과 배경에서도 빠져요.', { ok: '지우기', danger: true });
        if (ok) { await removeImage(id); render(); }
      }) : h('div', { class: 'empty-note' }, '아직 올린 이미지가 없어요.'),
      st.images.length ? h('p', { class: 'muted small' }, '이미지를 누르면 지울 수 있어요.') : null,
      inp);
  };
  render();
  page('내 이미지함', body);
}

// 편집 중 이미지 고르기 → 선택한 id 배열
export function pickImage({ title = '이미지 고르기', multi = false, max = 1 } = {}) {
  return new Promise(res => {
    const sel = new Set();
    let layer, done = false;
    const body = h('div', { class: 'img-picker' });
    const inp = fileInput(files => upload(files, render));
    const ok = h('button', { class: 'btn primary wide', onclick: () => { done = true; res([...sel]); layer.close(); } }, '고르기');
    function render() {
      body.innerHTML = '';
      const st = store.state;
      body.append(
        h('div', { class: 'row-between' }, h('span', { class: 'muted small' }, multi ? '여러 장 고를 수 있어요' : '한 장을 골라요'),
          h('button', { class: 'btn small', disabled: st.images.length >= IMAGE_LIMIT, onclick: () => inp.click() }, '+ 새로 올리기')),
        st.images.length ? grid(true, sel, (id, cell) => {
          if (!multi) { sel.clear(); body.querySelectorAll('.img-cell.on').forEach(c => c.classList.remove('on')); }
          if (sel.has(id)) { sel.delete(id); cell.classList.remove('on'); } else if (sel.size < max) { sel.add(id); cell.classList.add('on'); }
          ok.disabled = !sel.size;
          if (!multi) { done = true; res([...sel]); layer.close(); }
        }) : h('div', { class: 'empty-note' }, '내 이미지함이 비어 있어요. 먼저 올려 주세요.'),
        multi ? ok : null, inp);
      ok.disabled = !sel.size;
    }
    render();
    layer = sheet(body, { title, onClose: () => { if (!done) res(null); } });
  });
}

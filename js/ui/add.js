// 선행 담기: + 버튼 → 모양 고르기 → 제목/내용 쓰기. 빈 요소 채우기와 수정도 여기서.
import { h, $, ymd, chars, uid, prettyDate, titleLen, cutTitle } from '../util.js';
import { store, YEAR, addElement, fillElement, updateElement, deleteElement } from '../store.js';
import { KINDS, KIND_ORDER, PALETTE, colorHex, displayKind, RANDOM_COLOR, randomColor, RANDOM_BG, kindsFor, SKINS } from '../palette.js';
import { sheet, toast, confirmBox, icon, pushLayer, pickDate, segmented } from './kit.js';
import { drawElement, FACE_TYPES, starOutline } from '../art/elements.js';
import { fontFamily, paperColor } from '../art/sprites.js';
import { home } from './home.js';
import { unlock, has } from '../ach.js';
import { tutorialEvent } from './tutorial.js';
import * as sfx from '../audio.js';
import { haptic } from '../haptic.js';

const BODY_MAX = 300;

export function kindIcon(kind, color, size = 56, texture, skin) {
  const c = h('canvas', { class: 'kind-ico', width: size * 2, height: size * 2, style: { width: size + 'px', height: size + 'px' } });
  const ctx = c.getContext('2d');
  ctx.translate(size, size); ctx.scale(2, 2);
  const sp = store.space(home.year);
  drawElement(ctx, { id: 'icon-' + kind, color, title: '', body: '', size: 'm', kind, skin }, kind, size * 0.36, { texture: texture || sp.texture, face: sp.face && kind !== 'postit', font: fontFamily(), paper: paperColor(), text: false });
  return c;
}

// 빈자리 채우기 아이콘: 종이 별 실루엣을 점선으로. 별의 테두리 상자 가운데를 칸 가운데에 맞춤
export function emptyStarIcon(size = 84, color) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const c = h('canvas', { class: 'pick-empty-star', width: Math.round(size * dpr), height: Math.round(size * dpr), style: { width: size + 'px', height: size + 'px' } });
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  const pts = starOutline(size * 0.36);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  ctx.translate(size / 2 - cx, size / 2 - cy);
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink2').trim() || '#6E6873';
  ctx.fillStyle = color || 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.setLineDash([size * 0.07, size * 0.055]); ctx.lineWidth = Math.max(2, size * 0.032); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = ink; ctx.stroke();
  return c;
}

export function openAdd() {
  if (store.isReadOnlyYear(home.year)) { toast('지난해 공간은 보기만 할 수 있어요'); return; }
  const sp = store.space(home.year);
  const kinds = kindsFor(sp.mode);
  const empties = store.elementsOf(home.year).filter(e => e.empty);
  const fab = $('#fab').getBoundingClientRect();
  const wrap = h('div', { class: 'picker' });
  const back = h('div', { class: 'picker-back' });
  wrap.append(back);
  const items = kinds.map(k => ({ k, label: KINDS[k].name }));
  if (empties.length) items.unshift({ k: 'empty', label: `빈자리 채우기 (${empties.length})` });
  const n = items.length;
  const cx = fab.left + fab.width / 2, cy = fab.top + fab.height / 2;
  const R = Math.min(170, window.innerWidth * 0.37); // 모양 아이콘을 크게(84px) 해서 반지름도 조금 넓게
  let layer;
  items.forEach((it, i) => {
    const a = Math.PI + (Math.PI * (i + 0.5)) / n;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R * 1.05;
    const colorId = sp.lastColor === RANDOM_COLOR ? randomColor() : (sp.lastColor || 'butter');
    const btn = h('button', { class: 'pick', style: { left: x + 'px', top: y + 'px', '--d': i * 45 + 'ms' }, 'data-kind': it.k, onclick: e => { sfx.tick(); const ic = e.currentTarget.querySelector('canvas'); const from = ic ? ic.getBoundingClientRect() : null; layer.close(); setTimeout(() => (it.k === 'empty' ? pickEmpty() : openForm({ kind: it.k, from })), 60); } },
      it.k === 'empty' ? emptyStarIcon(84) : kindIcon(it.k, colorId, 84),
      h('span', { class: 'pick-label' }, it.label));
    wrap.append(btn);
  });
  wrap.append(h('button', { class: 'fab fab-close', style: { left: cx + 'px', top: cy + 'px' }, 'aria-label': '닫기', onclick: () => layer.close() }, icon('x')));
  wrap.append(h('div', { class: 'picker-hint' }, '어떤 모양으로 담을까요?'));
  back.addEventListener('click', () => layer.close());
  layer = pushLayer(wrap, { kind: 'picker' });
  tutorialEvent('picker');
}

function pickEmpty() {
  const empties = store.elementsOf(home.year).filter(e => e.empty);
  const sp = store.space(home.year);
  const grid = h('div', { class: 'empty-grid' });
  let layer;
  for (const e of empties) {
    const k = displayKind(e.kind, sp.mode);
    grid.append(h('button', { class: 'empty-cell', onclick: () => { layer.close(); setTimeout(() => openFill(e), 50); } }, kindIcon(k, e.color, 52)));
  }
  layer = sheet(h('div', {}, h('p', { class: 'muted' }, '어느 빈자리에 담을까요?'), grid), { title: '빈자리 채우기', cls: 'empty-sheet' });
  tutorialEvent('emptyPick');
}

export function openFill(el) { openForm({ kind: el.kind, fillId: el.id, color: el.color, size: el.size, faceType: el.faceType, skin: el.skin }); }
export function openEditRecord(el) { openForm({ kind: el.kind, editId: el.id, color: el.color, size: el.size, title: el.title, body: el.body, date: el.date, faceType: el.faceType, skin: el.skin }); }

// 마음 스킨 고르기 줄: 이 모양의 스킨이 열렸을 때만 (기본 모양 + 스킨들). 열리기 전엔 null
export function skinPicker(kind, cur, color, onPick) {
  const d = SKINS[kind]; if (!d || !has(d.ach)) return null;
  const row = h('div', { class: 'kinds skin-row', role: 'radiogroup', 'aria-label': '스킨' });
  const draw = v => {
    row.innerHTML = '';
    for (const [id, name] of [['', '기본'], ...d.list]) row.append(h('button', { class: 'kind-btn skin-btn' + ((v || '') === id ? ' on' : ''), role: 'radio', 'aria-checked': String((v || '') === id), 'aria-label': name, onclick: () => { onPick(id || undefined); draw(id); } },
      kindIcon(kind, color, 30, null, id || undefined), h('span', {}, name)));
  };
  draw(cur);
  return row;
}

export async function deleteRecord(el) {
  const ok = await confirmBox('이 마음을 지울까요? 지우면 되돌릴 수 없어요.', { ok: '지우기', danger: true });
  if (!ok) return;
  deleteElement(el.id); toast('지웠어요');
}

// 고른 모양이 올라오는 시트를 따라 미리보기 자리로 날아가 앉음 (시트와 같은 박자로)
function flyIn(from, preview) {
  const c = preview.querySelector('canvas'); if (!c || store.state.settings.reduceMotion) return;
  const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; g.getContext('2d').drawImage(c, 0, 0);
  Object.assign(g.style, { position: 'fixed', zIndex: 60, pointerEvents: 'none', left: 0, top: 0, width: '110px', height: '110px', willChange: 'transform' });
  document.body.append(g); c.style.opacity = '0';
  const fx = from.left + from.width / 2, fy = from.top + from.height / 2, fs = from.width / 110 * 1.6; // 아이콘 그림은 캔버스의 약 60%
  const t0 = performance.now(), dur = 560, ease = t => 1 - Math.pow(1 - t, 3);
  const step = now => {
    const p = Math.min(1, (now - t0) / dur), k = ease(p);
    const cur = preview.querySelector('canvas') || c, r = cur.getBoundingClientRect();
    const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
    const x = fx + (tx - fx) * k, y = fy + (ty - fy) * k - Math.sin(Math.PI * p) * 40, sc = fs + (1 - fs) * k;
    g.style.transform = `translate(${x - 55}px, ${y - 55}px) scale(${sc})`;
    if (p < 1) requestAnimationFrame(step); else { g.remove(); cur.style.opacity = ''; c.style.opacity = ''; }
  };
  requestAnimationFrame(step);
}

// 제목·내용 쓰기
export function openForm(o) {
  const st = store.state;
  const sp = store.space(home.year);
  const isFill = !!o.fillId, isEdit = !!o.editId;
  const draft = !isFill && !isEdit && st.draft && st.draft.kind === o.kind ? st.draft : null;
  const data = {
    kind: o.kind, color: o.color || (draft && draft.color) || sp.lastColor || 'butter', size: o.size || 'm',
    title: o.title ?? (draft ? draft.title : ''), body: o.body ?? (draft ? draft.body : ''), date: o.date || ymd(),
    faceType: o.faceType || (draft && draft.faceType) || 'auto',
    skin: o.skin || (draft && draft.skin) || (!o.editId && !o.fillId && sp.lastSkin && sp.lastSkin[o.kind]) || undefined,
  };
  // 색 '랜덤'이면 미리 하나 뽑아 두고 미리보기에도 그 색으로 (보이는 색 그대로 담김). 랜덤을 다시 누르면 다시 뽑음
  let rolled = randomColor();
  const realColor = () => data.color === RANDOM_COLOR ? rolled : data.color;
  const titleMax = KINDS[displayKind(o.kind, sp.mode)].titleLen;
  const preview = h('div', { class: 'form-preview' });
  const drawPrev = () => {
    preview.innerHTML = '';
    const k = displayKind(data.kind, sp.mode);
    const c = h('canvas', { width: 220, height: 220, style: { width: '110px', height: '110px' } });
    const ctx = c.getContext('2d'); ctx.translate(110, 110); ctx.scale(2, 2);
    drawElement(ctx, { id: o.editId || o.fillId || 'preview', color: realColor(), title: data.title, body: data.body, size: 'm', kind: k, faceType: data.faceType, skin: data.skin }, k, 36, { texture: sp.texture, face: sp.face, label: sp.label, font: fontFamily(), paper: paperColor() });
    preview.append(c);
  };
  const colors = h('div', { class: 'palette', role: 'radiogroup', 'aria-label': '색' });
  const drawColors = () => {
    colors.innerHTML = '';
    const isR = data.color === RANDOM_COLOR;
    colors.append(h('button', { class: 'swatch rand' + (isR ? ' on' : ''), style: { '--c': RANDOM_BG }, 'aria-label': '랜덤', title: '랜덤', role: 'radio', 'aria-checked': String(isR), onclick: () => { if (isR) rolled = randomColor(rolled); data.color = RANDOM_COLOR; drawColors(); drawPrev(); saveDraft(); } }));
    for (const p of PALETTE) colors.append(h('button', { class: 'swatch' + (p.id === data.color ? ' on' : ''), style: { '--c': p.hex }, 'aria-label': p.name, role: 'radio', 'aria-checked': String(p.id === data.color), onclick: () => { data.color = p.id; drawColors(); drawPrev(); drawSkins(); saveDraft(); } }));
  };
  // 스킨 (열린 경우에만, 색 바로 아래)
  const skinBox = h('div', { class: 'form-row skin-form-row' });
  const drawSkins = () => {
    skinBox.innerHTML = '';
    const pk = skinPicker(displayKind(o.kind, sp.mode), data.skin, realColor(), v => { data.skin = v; drawPrev(); saveDraft(); });
    skinBox.hidden = !pk || isFill;
    if (pk) skinBox.append(h('label', { class: 'lbl' }, '스킨'), pk);
  };
  // 표정: 기본은 랜덤(마음마다 정해진 표정), 골라도 됨. 표정을 끈 공간·표정이 없는 모양(포스트잇·물고기)은 숨김
  const showFace = sp.face && !['postit', 'fish'].includes(displayKind(o.kind, sp.mode));
  const faces = showFace ? segmented(FACE_TYPES, data.faceType, v => { data.faceType = v; drawPrev(); saveDraft(); }) : null;
  const titleIn = h('input', { class: 'field', type: 'text', placeholder: `마음에 보일 짧은 제목 (최대 ${titleMax}자)`, value: data.title, 'aria-label': '제목' });
  const titleCount = h('span', { class: 'counter' });
  const bodyIn = h('textarea', { class: 'field', rows: 4, placeholder: '어떤 마음을 담았나요? (선택)', 'aria-label': '내용' }, data.body);
  const bodyCount = h('span', { class: 'counter' });
  // 날짜: 앱 톤의 달력 시트로 고름
  const dateMin = `${home.year !== YEAR() ? home.year : YEAR()}-01-01`;
  const dateIn = h('button', { class: 'field date-field', type: 'button', 'aria-label': '날짜',
    onclick: async () => { const v = await pickDate(data.date, { min: dateMin, max: ymd() }); if (v) { dateIn.value = v; upd(); } } });
  dateIn.value = data.date;
  const drawDate = () => { dateIn.textContent = ''; dateIn.append(h('span', {}, prettyDate(dateIn.value || ymd())), icon('cal')); };
  const err = h('p', { class: 'form-err', role: 'alert' });
  // 제목이 모양의 글자 수를 넘으면 말없이 자르지 않고 알려 줌 (긴 말은 내용 칸으로)
  const titleNote = h('p', { class: 'form-note' });
  let noteT = 0;
  const overTitle = () => {
    titleNote.textContent = `${KINDS[displayKind(data.kind, sp.mode)].name} 제목은 띄어쓰기 빼고 ${titleMax}자까지예요. 긴 말은 내용에 써 주세요.`;
    titleNote.classList.add('on'); titleCount.classList.add('over');
    titleIn.classList.remove('shake'); void titleIn.offsetWidth; titleIn.classList.add('shake');
    clearTimeout(noteT); noteT = setTimeout(() => { titleNote.classList.remove('on'); titleCount.classList.remove('over'); }, 3200);
  };
  let composing = false;
  titleIn.addEventListener('compositionstart', () => { composing = true; });
  titleIn.addEventListener('compositionend', () => { composing = false; upd(); });
  const upd = () => {
    // 한글을 조합하는 중에는 자르지 않음 (자르면 키보드 입력이 꼬임). 조합이 끝나면 자름
    // 제목 글자 수는 띄어쓰기를 빼고 셈. 띄어쓰기가 여러 개 이어지면 하나로
    if (!composing && /\s\s|^\s/.test(titleIn.value)) titleIn.value = titleIn.value.replace(/\s+/g, ' ').trimStart();
    if (!composing && titleLen(titleIn.value) > titleMax) { titleIn.value = cutTitle(titleIn.value, titleMax, false); overTitle(); }
    if (chars(bodyIn.value).length > BODY_MAX) bodyIn.value = chars(bodyIn.value).slice(0, BODY_MAX).join('');
    data.title = titleIn.value; data.body = bodyIn.value; data.date = dateIn.value || ymd(); drawDate();
    titleCount.textContent = `${titleLen(data.title)}/${titleMax}`;
    bodyCount.textContent = `${chars(data.body).length}/${BODY_MAX}`;
    err.textContent = '';
    drawPrev(); saveDraft();
  };
  const saveDraft = () => { if (!isFill && !isEdit) { st.draft = { kind: data.kind, color: data.color, title: data.title, body: data.body, faceType: data.faceType, skin: data.skin }; store.save(); } };
  titleIn.addEventListener('input', upd); bodyIn.addEventListener('input', upd);
  const submit = h('button', { class: 'btn primary wide', onclick: () => doSave() }, isEdit ? '고치기' : '담기');
  const body = h('div', { class: 'form' },
    preview,
    isFill ? null : h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '색'), colors),
    skinBox,
    faces && !isFill ? h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '표정'), faces) : null,
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '제목', titleCount), titleIn, titleNote),
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '내용', bodyCount), bodyIn),
    h('div', { class: 'form-row' }, h('label', { class: 'lbl' }, '날짜'), dateIn),
    h('p', { class: 'muted small' }, '제목과 내용 중 하나만 써도 돼요.'),
    // 오류 문구는 늘 보이는 아래 '담기' 버튼 바로 위에 (전에는 창 맨 아래라 화면 밖에 떠서 반응이 없어 보였음)
    h('div', { class: 'form-foot' }, err, submit));
  drawColors(); drawSkins(); upd();
  const layer = sheet(body, { title: isEdit ? '마음 고치기' : isFill ? '빈자리 채우기' : KINDS[o.kind].name + '에 담기', cls: 'form-sheet' });
  tutorialEvent('form');
  if (o.from) flyIn(o.from, preview);

  function doSave() {
    upd();
    if (!data.title.trim() && !data.body.trim()) {
      err.textContent = '제목이나 내용 중 하나는 써 주세요.';
      submit.classList.remove('shake'); void submit.offsetWidth; submit.classList.add('shake');
      titleIn.scrollIntoView({ block: 'center', behavior: 'smooth' }); titleIn.focus({ preventScroll: true }); return;
    }
    if (isEdit) { updateElement(o.editId, { title: data.title.trim(), body: data.body.trim(), date: data.date, color: realColor(), faceType: data.faceType === 'auto' ? undefined : data.faceType, skin: data.skin }); toast('고쳤어요'); }
    else if (isFill) { fillElement(o.fillId, data); unlock('fill'); toast('빈자리를 채웠어요'); }
    else {
      sp.lastColor = data.color; sp.lastSkin = { ...(sp.lastSkin || {}), [data.kind]: data.skin || null };
      addElement({ kind: data.kind, color: realColor(), title: data.title.trim(), body: data.body, date: data.date, faceType: data.faceType, skin: data.skin }, home.year);
      st.draft = null; store.save();
      sfx.stick(); haptic('drop');
    }
    layer.close();
    tutorialEvent('saved');
  }
}

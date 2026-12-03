// 내 공간 (첫 화면)
import { h, $ } from '../util.js';
import { store, YEAR } from '../store.js';
import { SpaceScene } from '../scene/space.js';
import { icon, toast } from './kit.js';
import { openZoom } from './zoom.js';
import { unlock, checkCounts } from '../ach.js';
import { openAdd, openFill, openEditRecord, deleteRecord } from './add.js';
import { enterEdit, isEditing, onSelect, beforeChange, afterChange } from './edit.js';
import { openRecords, recordsAside } from './records.js';
import { openSettings } from './settings.js';
import { openCommunity } from './community.js';
import { drawThumb } from '../art/thumb.js';
import { tutorialEvent } from './tutorial.js';

export const home = { scene: null, el: null, year: YEAR() };

export function mountHome(root) {
  const year = home.year;
  const el = h('main', { class: 'home', id: 'home' });
  const head = h('header', { class: 'home-head' },
    h('div', { class: 'home-title' },
      h('span', { class: 'home-nick' }, store.state.me ? store.state.me.nick : ''),
      h('span', { class: 'home-sub' }, `${year} · `, h('span', { class: 'count', id: 'deedCount' }, ''))),
    h('div', { class: 'home-tools' },
      h('button', { class: 'icon-btn', id: 'btnRecords', 'aria-label': '목록·달력 보기', onclick: () => openRecords() }, icon('cal')),
      h('button', { class: 'icon-btn', id: 'btnEdit', 'aria-label': '편집', onclick: () => enterEdit() }, icon('pencil'))));
  const notice = yearNotice();
  const stage = h('div', { class: 'stage' }, h('div', { class: 'scene-host', id: 'sceneHost' }));
  const shelf = h('div', { class: 'shelf', id: 'shelf' });
  const bar = h('nav', { class: 'bottom-bar', id: 'bottomBar' },
    h('button', { class: 'bar-btn', id: 'btnCommunity', onclick: () => openCommunity() }, icon('people'), h('span', {}, '전체 목록'), h('i', { class: 'dot', id: 'chatDot' })),
    h('button', { class: 'fab', id: 'fab', 'aria-label': '선행 담기', onclick: () => openAdd() }, h('span', { class: 'fab-snow' }), icon('plus')),
    h('button', { class: 'bar-btn', id: 'btnSettings', onclick: () => openSettings() }, icon('gear'), h('span', {}, '설정')));
  const local = h('div', { class: 'local-chip', title: '로그인 연결 전에는 이 폰에만 저장돼요' }, '이 폰에 저장 중');
  const aside = h('aside', { class: 'home-aside', id: 'homeAside' });
  el.append(head, notice || '', h('div', { class: 'home-body' }, h('div', { class: 'home-main' }, stage, shelf), aside), bar, local);
  root.append(el);
  home.el = el;

  const scene = new SpaceScene($('#sceneHost', el), {
    owner: true,
    onTap: (rec, info, done) => onTap(rec, info, done),
    onAchieve: key => unlock(key),
    onSelect: id => onSelect(id),
    onBeforeEdit: () => beforeChange(),
    onChange: () => afterChange(),
  });
  home.scene = scene;
  refreshHome();
  store.subscribe(what => {
    if (what === 'elements' || what === 'space' || what === 'img' || what === 'all' || what === 'settings' || what === 'newjar') refreshHome(what);
    if (what === 'chat') updateChatDot();
  });
  updateChatDot();
  const mq = matchMedia('(min-width: 900px)');
  const asideUpd = () => { aside.innerHTML = ''; if (mq.matches) aside.append(recordsAside()); };
  mq.addEventListener('change', asideUpd); asideUpd();
  store.subscribe(w => { if (mq.matches && (w === 'elements' || w === 'all')) asideUpd(); });
}

function onTap(rec, info, done) {
  const sp = store.space(home.year);
  if (rec.empty && !isEditing()) { done(); openFill(rec); return; }
  tutorialEvent('opened');
  if (info.kind === 'candy') unlock('candy');
  openZoom(rec, info, {
    texture: sp.texture, face: sp.face, locked: false,
    reduce: store.state.settings.reduceMotion,
    onClose: done,
    actions: store.isReadOnlyYear(home.year) ? [] : [
      { label: '수정', fn: () => openEditRecord(rec) },
      { label: '삭제', cls: 'danger-text', fn: () => deleteRecord(rec) },
    ],
  });
}

export function refreshHome(what) {
  const sp = store.space(home.year);
  const els = store.elementsOf(home.year);
  if (!home.scene) return;
  if (!isEditing() || what === 'space' || what === 'elements') home.scene.setData(sp, els);
  const n = els.filter(e => !e.empty).length;
  const cnt = $('#deedCount'); if (cnt) cnt.textContent = `선행 ${n}개`;
  document.body.dataset.mode = sp.mode;
  const stage = home.el && home.el.querySelector('.stage');
  if (stage) stage.style.background = store.state.settings.theme === 'dark' ? `color-mix(in srgb, ${sp.bgColor} 14%, #2A2830)` : sp.bgColor;
  renderShelf();
  checkCounts(n, sp.jars.length);
}

// 선반: 병이 둘 이상이면 작은 병들을 보여주고 눌러서 바꿔 봄
function renderShelf() {
  const shelf = $('#shelf'); if (!shelf) return;
  const sp = store.space(home.year);
  shelf.innerHTML = '';
  if (sp.mode !== 'jar' || sp.jars.length < 2) { shelf.hidden = true; return; }
  shelf.hidden = false;
  const els = store.elementsOf(home.year);
  sp.jars.forEach((j, i) => {
    const c = h('canvas', { class: 'shelf-jar' });
    const b = h('button', { class: 'shelf-btn' + (j.id === sp.activeJar ? ' on' : ''), 'aria-label': `${i + 1}번째 병`, onclick: () => { sp.activeJar = j.id; store.save(); refreshHome('space'); } }, c, h('span', {}, i + 1));
    shelf.append(b);
    requestAnimationFrame(() => drawThumb(c, { ...sp, activeJar: j.id }, els.filter(e => e.jarId === j.id), { dark: store.state.settings.theme === 'dark' }));
  });
  shelf.append(h('div', { class: 'shelf-plank' }));
}

function yearNotice() {
  const now = new Date();
  const st = store.state;
  if (now.getMonth() !== 11 || st.notice.hiddenYear === now.getFullYear() || sessionStorage.getItem('noticeClosed')) return null;
  const el = h('div', { class: 'notice', role: 'note' },
    h('div', { class: 'notice-text' }, h('b', {}, `${now.getFullYear()}년 공간은 12월 31일까지 꾸밀 수 있어요.`), ' 1월 1일부터는 같은 꾸밈으로 새 병이 시작되고, 올해 공간은 보기만 할 수 있어요.'),
    h('div', { class: 'notice-btns' },
      h('button', { class: 'btn tiny ghost', onclick: () => { sessionStorage.setItem('noticeClosed', '1'); el.remove(); home.scene && home.scene.resize(); } }, '닫기'),
      h('button', { class: 'btn tiny ghost', onclick: () => { st.notice.hiddenYear = now.getFullYear(); store.save(); el.remove(); home.scene && home.scene.resize(); } }, '다시 보지 않기')));
  return el;
}

export function updateChatDot() {
  const d = $('#chatDot'); if (!d) return;
  const n = Object.values(store.state.unread || {}).reduce((a, b) => a + b, 0);
  d.classList.toggle('on', n > 0);
}

// 색과 스킨 정의 (디자인 규칙)
export const PALETTE = [
  { id: 'butter', hex: '#FADB70', name: '버터' },
  { id: 'peach', hex: '#FAB88E', name: '복숭아' },
  { id: 'pink', hex: '#FDA2B2', name: '분홍' },
  { id: 'coral', hex: '#F7848E', name: '산호' },
  { id: 'lilac', hex: '#BCA6E6', name: '라일락' },
  { id: 'sky', hex: '#8CC3F8', name: '하늘' },
  { id: 'blue', hex: '#86A9E8', name: '파랑' },
  { id: 'mint', hex: '#95D3BD', name: '민트' },
  { id: 'leaf', hex: '#94D080', name: '잎' },
  { id: 'sand', hex: '#DEC087', name: '모래' },
  { id: 'cloud', hex: '#D6D1C6', name: '구름' },
  { id: 'night', hex: '#4B4F6B', name: '밤' },
];
export const colorHex = id => (PALETTE.find(p => p.id === id) || PALETTE[0]).hex;
// 색 '랜덤': 고를 때는 'random'으로 두고, 마음에 넣을 때 팔레트에서 하나를 뽑아 그 색으로 저장 (그 뒤로는 그 색 그대로, 0.9.13)
export const RANDOM_COLOR = 'random';
export const randomColor = avoid => { const list = PALETTE.filter(p => p.id !== avoid); return list[Math.floor(Math.random() * list.length)].id; };
// 색 고르기 줄 맨 앞의 '랜덤' 동그라미 바탕 (팔레트 색을 둥글게 돌려 칠함)
export const RANDOM_BG = 'conic-gradient(' + PALETTE.filter(p => p.id !== 'night' && p.id !== 'cloud').map(p => p.hex).concat(PALETTE[0].hex).join(', ') + ')';

export const KINDS = {
  star: { name: '종이 별', modes: ['jar', 'board'], titleLen: 6 },
  marble: { name: '구슬', modes: ['jar'], titleLen: 6 },
  candy: { name: '사탕', modes: ['jar'], titleLen: 6 },
  fish: { name: '물고기', modes: ['jar'], titleLen: 6 },
  postit: { name: '포스트잇', modes: ['board'], titleLen: 12 },
};
export const KIND_ORDER = ['star', 'marble', 'candy', 'fish', 'postit'];

// 지금 배경 방식에서 보여줄 모양 (허용 안 되는 모양은 종이 별로 보여줌)
export function displayKind(kind, mode) {
  // 병에서 보드판으로 옮긴 구슬·사탕·물고기는 그 모양 그대로 어떻게든 붙어 있음 (boardStick). 새로 담을 땐 보드판엔 별·포스트잇만
  if (mode === 'board' && STUCK.includes(kind)) return kind;
  return KINDS[kind] && KINDS[kind].modes.includes(mode) ? kind : 'star';
}
export const STUCK = ['marble', 'candy', 'fish'];
// 보드판에 붙는 방법: 사탕은 봉지 한쪽 끝을 압정으로, 물고기는 X 눈을 하고 압정에, 구슬은 테이프로
export function boardStick(kind) {
  if (kind === 'candy') return { rot: Math.PI / 2, pin: 1.22 };
  if (kind === 'fish') return { rot: -0.12, pin: 0.42, xeyes: true };
  if (kind === 'marble') return { tape: true, pin: 0.7 };
  if (kind === 'postit') return { tape: true, pin: 0.85 };
  return { pin: 0.55 };
}

export const JAR_SKINS = {
  mason: { name: '메이슨 자', lid: 'mason' },
  cork: { name: '코르크 편지병', lid: 'cork' },
  bowl: { name: '어항', lid: null },
};
export const BOARD_SKINS = {
  cork: { name: '코르크 보드' },
  white: { name: '화이트보드' },
  chalk: { name: '초록 칠판' },
  grid: { name: '모눈 노트', locked: 'editor' },
};
export const TEXTURES = {
  soft: { name: '말랑' },
  smooth: { name: '매끈' },
  water: { name: '수채' },
  marker: { name: '크레용' },
  line: { name: '손그림 선' },
};
export const SIZES = { s: 0.78, m: 1, l: 1.28 };
export const OPACITY = { weak: 0.35, mid: 0.6, strong: 0.9 };

export const FONTS = {
  gowun: { name: '고운 돋움 (기본)', family: "'Gowun Dodum'", css: 'gowun-dodum' },
  jua: { name: '주아', family: "'Jua'", css: 'jua' },
  gaegu: { name: '개구', family: "'Gaegu'", css: 'gaegu' },
  gamja: { name: '감자꽃', family: "'Gamja Flower'", css: 'gamja-flower' },
  pen: { name: '나눔 펜', family: "'Nanum Pen Script'", css: 'nanum-pen-script' },
};

export const PRIVACY = {
  all: { name: '전체 공개', desc: '마음과 내용까지 모두 보여요' },
  shape: { name: '마음만 공개', desc: '마음은 보이고 내용은 잠겨 있어요' },
  // 이름은 쓰는 방식(유리병·보드판)에 따라 바뀜: privacyName()
  jar: { name: '병만 공개', desc: '병(보드판)만 보이고 마음은 안 보여요' },
  private: { name: '비공개', desc: '다른 사람은 들어올 수 없어요' },
};

// 앱 바탕색: 밤 모드에서는 같은 색상·채도를 유지한 채 어둡게 (기본색은 원래 쓰던 밤 바탕)
export function bgShade(hex, dark) {
  hex = (hex || BG_COLORS[0]).toUpperCase();
  if (!dark) return hex;
  if (hex === BG_COLORS[0]) return '#1F1D24';
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let hh = 0, ss = 0;
  if (d) {
    ss = d / (1 - Math.abs(2 * l - 1));
    hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  }
  // 밝은 바탕(L 0.85~0.96)을 L 0.17~0.21 정도로, 색감이 남도록 채도는 거의 그대로
  const L = 0.175 + (l - 0.88) * 0.4, S = Math.min(ss * 0.8, 0.42);
  const C = (1 - Math.abs(2 * L - 1)) * S, X = C * (1 - Math.abs(hh % 2 - 1)), m = L - C / 2;
  const [r1, g1, b1] = hh < 1 ? [C, X, 0] : hh < 2 ? [X, C, 0] : hh < 3 ? [0, C, X] : hh < 4 ? [0, X, C] : hh < 5 ? [X, 0, C] : [C, 0, X];
  return '#' + [r1, g1, b1].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
export const BG_COLORS = ['#F7F3EF', '#FFF4DC', '#F2E9DF', '#F8DCD2', '#F6DDE3', '#E6DDF2', '#DCEBDD', '#E3E6D0', '#D6E2E8'];

// 공개 범위 이름·설명을 그 공간의 방식(유리병/보드판)에 맞게
export function privacyText(key, mode) {
  const p = PRIVACY[key] || PRIVACY.all;
  if (key !== 'jar') return p;
  return mode === 'board' ? { name: '보드판만 공개', desc: '보드판만 보이고 마음은 안 보여요' } : { name: '병만 공개', desc: '병만 보이고 마음은 안 보여요' };
}

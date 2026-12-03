// 색과 스킨 정의 (디자인 규칙)
export const PALETTE = [
  { id: 'butter', hex: '#FFE59A', name: '버터' },
  { id: 'peach', hex: '#FFC9A8', name: '복숭아' },
  { id: 'pink', hex: '#FFB5C1', name: '분홍' },
  { id: 'coral', hex: '#F7848E', name: '산호' },
  { id: 'lilac', hex: '#C9B6EC', name: '라일락' },
  { id: 'sky', hex: '#A9D3FF', name: '하늘' },
  { id: 'blue', hex: '#86A9E8', name: '파랑' },
  { id: 'mint', hex: '#B7E1D1', name: '민트' },
  { id: 'leaf', hex: '#9ED98A', name: '잎' },
  { id: 'sand', hex: '#E9CFA0', name: '모래' },
  { id: 'cloud', hex: '#E6E3DC', name: '구름' },
  { id: 'night', hex: '#4B4F6B', name: '밤' },
];
export const colorHex = id => (PALETTE.find(p => p.id === id) || PALETTE[0]).hex;

export const KINDS = {
  star: { name: '종이 별', modes: ['jar', 'board'], titleLen: 4 },
  marble: { name: '구슬', modes: ['jar'], titleLen: 3 },
  candy: { name: '사탕', modes: ['jar'], titleLen: 4 },
  fish: { name: '물고기', modes: ['jar'], titleLen: 5 },
  postit: { name: '포스트잇', modes: ['board'], titleLen: 12 },
};
export const KIND_ORDER = ['star', 'marble', 'candy', 'fish', 'postit'];

// 지금 배경 방식에서 보여줄 모양 (허용 안 되는 모양은 종이 별로 보여줌)
export function displayKind(kind, mode) {
  return KINDS[kind] && KINDS[kind].modes.includes(mode) ? kind : 'star';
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
  marker: { name: '마커' },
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
  all: { name: '전체 공개', desc: '요소와 내용까지 모두 보여요' },
  shape: { name: '요소만 공개', desc: '요소는 보이고 내용은 잠겨 있어요' },
  jar: { name: '병만 공개', desc: '병과 보드판만 보이고 요소는 안 보여요' },
  private: { name: '비공개', desc: '다른 사람은 들어올 수 없어요' },
};

export const BG_COLORS = ['#F7F3EF', '#FFF4DC', '#F2E9DF', '#F8DCD2', '#F6DDE3', '#E6DDF2', '#DCEBDD', '#E3E6D0', '#D6E2E8'];

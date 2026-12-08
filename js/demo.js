// 로그인 연결 전 체험용 데모 회원. 서버 연결 후에는 실제 회원 목록으로 바뀝니다.
import { rng, ymd, givenName } from './util.js';
import { PALETTE, KINDS } from './palette.js';
import { FILL } from './config.js';
import { store, YEAR } from './store.js';

const NAMES = ['김하늘', '이서준', '박지민', '최유나', '정다은', '강민호', '윤소희', '장예린', '임도윤', '한지우', '오세린', '남궁선', '신아영', '권태양'];
const NICKS = { 1: '서준이', 4: '다은쓰', 7: '예린', 11: '선이' };
const DEEDS = [
  ['의자 위 컵', '빈 컵', '예배 끝나고 의자 위에 남아 있던 일회용 컵들을 모아서 버렸다.'],
  ['주보 접기', '주보', '주보 접는 손이 모자라 보여서 같이 접었다.'],
  ['새 친구', '새친구', '처음 온 친구 옆에 앉아서 예배 순서를 알려 줬다.'],
  ['찬양팀 물', '찬양팀', '찬양팀 연습 전에 물을 미리 떠다 놓았다.'],
  ['신발 정리', '신발', '현관에 흩어진 신발들을 가지런히 정리했다.'],
  ['화분 물주기', '화분', '로비 화분 흙이 말라 있어서 물을 줬다.'],
  ['주차 안내', '주차', '비 오는 날 주차 안내를 잠깐 도왔다.'],
  ['설거지', '점심 식사 후 설거지를 끝까지 함께 했다.'],
  ['방송실', '방송실 케이블이 엉켜 있어서 정리해 두었다.'],
  ['우산꽂이', '우산', '넘어진 우산꽂이를 세우고 우산들을 정리했다.'],
  ['창문 닫기', '창문', '마지막에 나오면서 예배당 창문을 다 닫았다.'],
  ['계단 부축', '부축', '계단 오르시는 권사님을 부축해 드렸다.'],
  ['기도 제목', '기도', '순원의 기도 제목을 놓고 일주일 동안 기도했다.'],
  ['이름 외우기', '새가족', '새가족 이름을 외워서 먼저 불러 드렸다.'],
  ['토요 청소', '대청소', '토요일 대청소에 한 시간 일찍 와서 참여했다.'],
  ['전등 끄기', '전등', '아무도 없는 교육관 전등을 끄고 나왔다.'],
  ['분리수거', '재활용', '주방 분리수거를 정리해서 내다 놓았다.'],
  ['성경책 정리', '성경책', '의자마다 흩어진 성경책을 꽂이에 다시 꽂았다.'],
  ['', '아픈 순원에게 안부 문자를 보내고 반찬을 챙겨 줬다.'],
  ['피아노', '피아노 덮개를 닫고 먼지를 닦았다.'],
  ['반찬 나르기', '반찬', ''],
  ['커피 타기', '커피', '목사님들 회의 때 커피를 타 드렸다.'],
];
// 제목이 모양의 글자 수보다 길면 말을 자르지 않고 미리 정해 둔 짧은 제목으로 ('주차 안' 같은 조각이 보이지 않게)
const fitTitle = (d, n) => [...d[0]].length <= n ? d[0] : d.length > 2 && [...d[1]].length <= n ? d[1] : '';
const SPACE_STYLES = [
  { mode: 'jar', jarSkin: 'mason', kinds: ['star'], texture: 'soft' },
  { mode: 'jar', jarSkin: 'bowl', kinds: ['fish', 'fish', 'marble'], texture: 'soft' },
  { mode: 'jar', jarSkin: 'cork', kinds: ['marble', 'candy'], texture: 'marker' },
  { mode: 'board', boardSkin: 'cork', kinds: ['postit', 'star'], texture: 'water' },
  { mode: 'jar', jarSkin: 'mason', kinds: ['candy'], texture: 'soft' },
  { mode: 'board', boardSkin: 'chalk', kinds: ['star'], texture: 'line' },
  { mode: 'jar', jarSkin: 'bowl', kinds: ['marble'], texture: 'soft' },
  { mode: 'board', boardSkin: 'white', kinds: ['postit'], texture: 'marker' },
  { mode: 'jar', jarSkin: 'cork', kinds: ['star', 'star', 'marble'], texture: 'line' },
];
const PRIV = ['all', 'all', 'all', 'shape', 'all', 'jar', 'all', 'private', 'all', 'all', 'shape', 'all', 'all', 'all'];
// 방까지 연 데모 회원 (가득 찬 병 수에 따라 방 크기 1배, 1.5배, 2배). 남의 방이 어떻게 보이는지 시험용
const F = (type, x, y, extra = {}) => ({ type, x, y, preset: 0, size: 1, ...extra });
const FY = 540; // 방 바닥 (furniture.js FLOOR_Y)
const ROOMS = {
  0: { full: 3, wall: 'butter', floor: 'wood', items: [F('rug', 380, FY), F('desk', 190, FY), F('chair', 110, FY), F('window', 300, 250), F('bookshelf', 470, FY), F('frame', 420, 190), F('sofa', 600, FY), F('plantBig', 715, FY), F('clock', 560, 170), F('stringLights', 640, 120)] },
  2: { full: 1, wall: 'sky', floor: 'thin', items: [F('desk', 190, FY), F('window', 300, 250), F('chair', 105, FY), F('hangingPlant', 70, 120)] },
  4: { full: 2, wall: 'pink', floor: 'tile', items: [F('desk', 150, FY), F('windowArch', 290, 240), F('bed', 430, FY), F('floorlamp', 540, FY), F('garland', 420, 110), F('frameRound', 200, 200)] },
  6: { full: 2, wall: 'mint', floor: 'carpet', items: [F('desk', 150, FY), F('windowRound', 300, 230), F('piano', 430, FY), F('clock', 470, 170), F('plantBig', 545, FY), F('wallshelf', 120, 230)] },
};

let cache = null;
export function demoMembers() {
  if (cache) return cache.filter(m => !store.state.kicked.includes(m.id));
  const year = YEAR();
  const now = new Date();
  cache = NAMES.map((name, i) => {
    const R = rng('member' + i);
    const style = SPACE_STYLES[i % SPACE_STYLES.length];
    // 데모 회원도 한 병 분량(FILL)을 넘지 않게. 방이 있는 회원은 가득 찬 병 + 지금 채우는 병
    const RM = ROOMS[i];
    const count = i === 9 ? 0 : Math.min(FILL, 3 + Math.floor(R() * (i % 3 === 0 ? 34 : 18)));
    const jarIds = RM ? [...Array(RM.full + 1)].map((_, n) => `j${i}_${n}`) : ['j' + i];
    const jarId = jarIds[jarIds.length - 1];
    const els = [];
    const total = RM ? RM.full * FILL + Math.max(3, Math.min(FILL - 2, count)) : count;
    for (let k = 0; k < total; k++) {
      const jarOf = RM ? jarIds[Math.min(jarIds.length - 1, Math.floor(k / FILL))] : jarId;
      const d = DEEDS[Math.floor(R() * DEEDS.length)];
      const day = Math.max(1, Math.min(now.getDate(), 1 + Math.floor(R() * now.getDate())));
      const date = new Date(now.getFullYear(), now.getMonth(), day);
      const kind = style.kinds[Math.floor(R() * style.kinds.length)];
      els.push({
        id: `m${i}e${k}`, kind, color: PALETTE[Math.floor(R() * 11)].id, size: R() > 0.85 ? 'l' : R() > 0.8 ? 's' : 'm',
        // 제목은 모양마다 정해진 글자 수까지만 (사용자와 같은 규칙)
        img: null, title: fitTitle(d, (KINDS[kind] || KINDS.star).titleLen), body: d[d.length - 1], date: ymd(date), createdAt: date.getTime(), year, jarId: jarOf, empty: false,
      });
    }
    const space = {
      mode: style.mode, jarSkin: style.jarSkin || 'mason', boardSkin: style.boardSkin || 'cork', texture: style.texture, face: R() > 0.35, label: i % 3 === 1 ? 'tape' : 'plain', // 이름표 방식도 섞어 보여 줌
      bgColor: '#F7F3EF', bgImg: null, jars: jarIds.map(id => ({ id, layout: {} })), activeJar: jarId, board: { h: 1, layout: {} },
      updatedAt: Date.now() - Math.floor(R() * 6 * 86400000),
    };
    const room = RM ? { unlocked: true, tier: Math.min(3, RM.full), wall: RM.wall, floor: RM.floor, items: RM.items.map((it, n) => ({ id: `r${i}_${n}`, seed: n * 7 + i, ...it })) } : null;
    return { id: 'u' + i, name, nick: NICKS[i] || givenName(name), privacy: PRIV[i], space, elements: els, room, demo: true };
  });
  return demoMembers();
}
export function member(id) { return demoMembers().find(m => m.id === id) || (cache || []).find(m => m.id === id); }

// 로그인 연결 전 체험용 데모 회원. 서버 연결 후에는 실제 회원 목록으로 바뀝니다.
import { rng, ymd, givenName } from './util.js';
import { PALETTE, KINDS } from './palette.js';
import { FILL } from './config.js';
import { store, YEAR } from './store.js';

const NAMES = ['김하늘', '이서준', '박지민', '최유나', '정다은', '강민호', '윤소희', '장예린', '임도윤', '한지우', '오세린', '남궁선', '신아영', '권태양'];
const NICKS = { 1: '서준이', 4: '다은쓰', 7: '예린', 11: '선이' };
const DEEDS = [
  ['의자 위 컵', '예배 끝나고 의자 위에 남아 있던 일회용 컵들을 모아서 버렸다.'],
  ['주보 접기', '주보 접는 손이 모자라 보여서 같이 접었다.'],
  ['새 친구', '처음 온 친구 옆에 앉아서 예배 순서를 알려 줬다.'],
  ['찬양팀 물', '찬양팀 연습 전에 물을 미리 떠다 놓았다.'],
  ['신발 정리', '현관에 흩어진 신발들을 가지런히 정리했다.'],
  ['화분 물주기', '로비 화분 흙이 말라 있어서 물을 줬다.'],
  ['주차 안내', '비 오는 날 주차 안내를 잠깐 도왔다.'],
  ['설거지', '점심 식사 후 설거지를 끝까지 함께 했다.'],
  ['방송실', '방송실 케이블이 엉켜 있어서 정리해 두었다.'],
  ['우산꽂이', '넘어진 우산꽂이를 세우고 우산들을 정리했다.'],
  ['창문 닫기', '마지막에 나오면서 예배당 창문을 다 닫았다.'],
  ['계단 부축', '계단 오르시는 권사님을 부축해 드렸다.'],
  ['기도 제목', '순원의 기도 제목을 놓고 일주일 동안 기도했다.'],
  ['이름 외우기', '새가족 이름을 외워서 먼저 불러 드렸다.'],
  ['토요 청소', '토요일 대청소에 한 시간 일찍 와서 참여했다.'],
  ['전등 끄기', '아무도 없는 교육관 전등을 끄고 나왔다.'],
  ['분리수거', '주방 분리수거를 정리해서 내다 놓았다.'],
  ['성경책 정리', '의자마다 흩어진 성경책을 꽂이에 다시 꽂았다.'],
  ['', '아픈 순원에게 안부 문자를 보내고 반찬을 챙겨 줬다.'],
  ['피아노', '피아노 덮개를 닫고 먼지를 닦았다.'],
  ['반찬 나르기', ''],
  ['커피 타기', '목사님들 회의 때 커피를 타 드렸다.'],
];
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

let cache = null;
export function demoMembers() {
  if (cache) return cache.filter(m => !store.state.kicked.includes(m.id));
  const year = YEAR();
  const now = new Date();
  cache = NAMES.map((name, i) => {
    const R = rng('member' + i);
    const style = SPACE_STYLES[i % SPACE_STYLES.length];
    // 데모 회원도 한 병 분량(FILL)을 넘지 않게
    const count = i === 9 ? 0 : Math.min(FILL, 3 + Math.floor(R() * (i % 3 === 0 ? 34 : 18)));
    const jarId = 'j' + i;
    const els = [];
    for (let k = 0; k < count; k++) {
      const d = DEEDS[Math.floor(R() * DEEDS.length)];
      const day = Math.max(1, Math.min(now.getDate(), 1 + Math.floor(R() * now.getDate())));
      const date = new Date(now.getFullYear(), now.getMonth(), day);
      const kind = style.kinds[Math.floor(R() * style.kinds.length)];
      els.push({
        id: `m${i}e${k}`, kind, color: PALETTE[Math.floor(R() * 11)].id, size: R() > 0.85 ? 'l' : R() > 0.8 ? 's' : 'm',
        // 제목은 모양마다 정해진 글자 수까지만 (사용자와 같은 규칙)
        img: null, title: [...d[0]].slice(0, (KINDS[kind] || KINDS.star).titleLen).join(''), body: d[1], date: ymd(date), createdAt: date.getTime(), year, jarId, empty: false,
      });
    }
    const space = {
      mode: style.mode, jarSkin: style.jarSkin || 'mason', boardSkin: style.boardSkin || 'cork', texture: style.texture, face: R() > 0.35,
      bgColor: '#F7F3EF', bgImg: null, jars: [{ id: jarId, layout: {} }], activeJar: jarId, board: { h: 1, layout: {} },
      updatedAt: Date.now() - Math.floor(R() * 6 * 86400000),
    };
    return { id: 'u' + i, name, nick: NICKS[i] || givenName(name), privacy: PRIV[i], space, elements: els, demo: true };
  });
  return demoMembers();
}
export function member(id) { return demoMembers().find(m => m.id === id) || (cache || []).find(m => m.id === id); }

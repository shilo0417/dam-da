// 기기 종류 추정: 폰 / 패드 / PC. 사용자 에이전트 + 터치 + 화면 크기로 판단 (화면 비율만 보지 않음)
// - 아이패드: 사파리가 맥처럼 보이게 하므로 'Macintosh + 터치'로 알아봄
// - 안드로이드: 폰은 UA에 'Mobile'이 있고 태블릿은 없음 (삼성 인터넷 태블릿의 데스크톱 모드는 '터치 + 큰 화면'으로)
// 확실하지 않으면 'device'(이 기기)
function detect() {
  const ua = navigator.userAgent || '', touch = (navigator.maxTouchPoints || 0) > 0;
  const minSide = Math.min(screen.width || 0, screen.height || 0);
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return 'pad';
  if (/iPhone|iPod/.test(ua)) return 'phone';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'phone' : 'pad';
  if (touch && coarse) return minSide >= 600 ? 'pad' : 'phone';
  if (!touch || matchMedia('(pointer: fine)').matches) return 'pc';
  return 'device';
}
export const DEVICE = detect();
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const DEVICE_WORD = { phone: '폰', pad: '패드', pc: 'PC', device: '기기' }[DEVICE];

// 기기를 실제로 눕혔는지: 창 모양(가로>세로)만 보면 폰에서 키보드나 키보드 위 자동완성 줄이 화면을 줄일 때도 '가로'로 잘못 앎.
// 그래서 기기 화면 방향을 먼저 보고(true/false), 브라우저가 알려 주지 않으면 null
export function screenTurned() {
  const t = screen.orientation && screen.orientation.type;
  if (typeof t === 'string' && t) return t.startsWith('landscape');
  if (typeof window.orientation === 'number') return Math.abs(window.orientation) === 90;
  return null;
}
// 글자 입력 중(키보드가 떠 있을 수 있음)
export function typing() {
  const a = document.activeElement;
  if (!a || a === document.body) return false;
  return a.isContentEditable || a.matches('textarea, input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])');
}

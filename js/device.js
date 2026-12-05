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

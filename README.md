# dam-da

A quiet, no-competition web app for recording small good deeds, built for a church youth group in Korea.

Slogan (Korean): 말씀을 담다, 주님을 닮다

Live demo: https://shilo0417.github.io/dam-da/

Status: early-stage trial version (no login, no server yet). Current version is in `js/version.js`, history is in `CHANGELOG.md`.

---

## English

### What it is

dam-da is a progressive web app (PWA) for a church youth group (about 20 to 30 year olds). Each member records small, everyday good deeds as shapes (paper stars, marbles, candies, fish, sticky notes). The shapes fall into a glass jar or onto a board with a physics engine, and pile up over the year.

The idea is to replace putting good deeds on an offline board in front of other people. dam-da lets members build the habit quietly, without showing off and without comparing.

### Design principles

- No rankings, no likes, no comments, no visit history, no visitor comments
- Only the owner can add a deed to their own space
- The member list is sorted by recent update only (no other sorting that would create comparison)
- 1:1 messages are shown only inside the app (no phone push notifications)
- Visibility has 4 levels, and the plan is to enforce them at the data level (database permissions), not only by hiding things in the screen
- Sound is off by default, motion can be reduced, tilt reaction can be turned off

### Features (trial version)

- Record a deed with title, content, date, color and face, and see it fall into a jar or onto a board
- Tap a shape to open a card, drag, throw, shake and tilt the jar, pop the lid
- Edit mode: change jar and board types, skins, backgrounds, copy and paste styles, undo and redo
- A personal room that opens when the first jar is full (furniture, wallpaper, floor, props, day and night)
- Member list and visiting other members' spaces (changes are not saved when visiting)
- 1:1 messages, notices, group management (invite code, admin roles)
- Achievements, seasonal effects (snow, petals, leaves), dark mode, 5 Korean fonts, font size settings
- Works on phones, tablets and PCs, installable to the home screen, works offline

Note: in the trial version there is no server. Other members are 14 demo members with auto replies, and records are stored only in the browser (IndexedDB) of each device.

### Tech

- Plain HTML, CSS and JavaScript (ES modules). No build step, no bundler, no npm
- Most graphics are drawn with Canvas code
- Matter.js (MIT) for physics, vendored in `vendor/` (no CDN)
- Korean fonts are vendored in `vendor/fonts/` (each with its own license file)
- Browser features: IndexedDB, Service Worker, Web App Manifest, Web Audio, device orientation, Vibration API

### Run locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser. (HTTPS is needed on a real phone for tilt reaction and adding to the home screen. GitHub Pages works for that.)

### Roadmap

- 0.7: hosted backend (Supabase or Firebase, not decided yet) with row-level permissions for visibility
- 0.8: Kakao login and invite-code based group membership
- 0.9: Android wrapper (TWA)
- 1.0.0: public release with server and login, target Q1 2027
- Later ideas: save and share the jar as an image at year end, report handling, seasonal skins

### Files

- `CLAUDE.md`: working rules for this project
- `HANDOFF.md`: current state, screen flow and plans
- `CHANGELOG.md`: version history

### Contributing

This is a small community project with one maintainer. Issues and suggestions are welcome. Please open an issue before sending a large pull request.

### License

MIT License. See `LICENSE`. Bundled Matter.js (MIT) and fonts keep their own licenses.

---

## 한국어

### 소개

dam-da는 교회 청년들이 한 해 동안 함께 써내려가는 웹 기반 애플리케이션입니다!
일상의 작은 선한 일을 통한 우리의 '마음'을 종이 별, 구슬, 사탕, 물고기, 포스트잇에 기록하여 유리병이나 보드판에 쌓아나갑니다.

자랑이나 비교 없이, 조용히 나의 마음을 차곡차곡 쌓는 경험을 주는 것이 목표입니다.

### 기획 원칙

- 비교, 순위, 좋아요, 댓글, 방문 기록, 방문자 코멘트 없음
- 선행은 본인만 기록
- 다른 청년들을 엿볼 수 있는 전체 목록은 개수나 규모가 아닌, 오직 최근 업데이트된 순서로만 보여줌
- 앱 안에서만 표시하는 1:1 메시지
- 공개 범위 4단계. 화면에서 숨기는 게 아니라 데이터 단계에서 막는 것이 계획
- 소리 기본 꺼짐, 움직임 줄이기와 기울기 반응 끄기 지원

### 주요 기능 (체험 버전)

- 마음 담기, 마음 보기(카드), 장난(끌기, 던지기, 흔들기, 기울이기, 뚜껑 따기)
- 편집 모드(병과 보드판 종류, 스킨, 배경, 꾸밈 복사와 붙여넣기, 실행 취소)
- 첫 병을 채우면 열리는 내 방(가구, 벽지, 바닥, 소품, 낮과 밤)
- 전체 목록, 다른 회원 공간 방문, 1:1 메시지, 공지, 모임 관리(초대 코드, 관리자)
- 도전과제, 시즌 효과, 다크 모드, 글씨체 5종, 폰과 패드와 PC 대응, 오프라인 사용

지금은 서버가 없는 체험 버전이라 다른 회원은 데모 회원 14명(자동 답장)이고, 기록은 그 기기의 브라우저에만 저장됨.

### 기술

- 빌드 도구 없는 순수 HTML, CSS, JavaScript(ES 모듈). 번들러와 npm 없음
- 그림은 대부분 Canvas로 직접 그림
- 물리 엔진 Matter.js(MIT)와 한글 서체 5종은 CDN 없이 `vendor/`에 직접 포함

### 실행

```
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000 을 열면 됨. 실제 폰에서 기울기 반응과 홈 화면 추가를 쓰려면 HTTPS가 필요함(GitHub Pages 배포로 가능).

### 로드맵

- 0.7: 서버 연결(Supabase 또는 Firebase, 미정)과 공개 범위 권한 처리
- 0.8: 카카오 로그인과 초대 코드 기반 모임 가입
- 0.9: 갤럭시용 앱(TWA)
- 1.0.0: 서버와 로그인을 붙여 정식 공개, 2027년 1분기 목표

### 기여

1인이 관리하는 작은 커뮤니티 프로젝트로, 버그 수정/방향성 제안 등 좋은 아이디어는 언제나 환영합니다!
큰 변경은 PR 전에 이슈로 먼저 의논해 주세요

### 라이선스

MIT License. `LICENSE` 파일 참고. 포함된 Matter.js(MIT)와 서체는 각자의 라이선스를 따름.

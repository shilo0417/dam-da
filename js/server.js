// 서버(Supabase) 연결: 카카오 로그인, 모임(만들기/들어가기/관리)
// - 공개 키(publishable)는 앱에 들어가도 되는 키. 데이터는 서버의 권한 규칙(RLS)과 함수가 지킴
//   (표와 함수: supabase/01_모임.sql)
// - supabase-js(vendor/supabase.js, 약 220KB)는 로그인이 필요할 때만 불러옴
// - 2단계 전까지 병, 마음, 방은 아직 폰 안에만 저장 (store.js)

const SB_URL = 'https://ychjworgoekjmmazlnhd.supabase.co';
const SB_KEY = 'sb_publishable_X5Yn0mcOkPQXvdgCMf5qIg_b3mYQq_1';
const AUTH_KEY = 'damda-auth';      // 로그인 정보가 저장되는 이름 (localStorage)
const JOIN_KEY = 'damda-join';      // 초대 링크로 들어왔다가 로그인하러 간 동안 초대 코드를 잠깐 보관

let client = null, loading = null;

// 테스트용: window.__damdaFakeServer 가 있으면 진짜 서버 대신 씀 (tools/의 테스트 스크립트)
function fake() { return typeof window !== 'undefined' && window.__damdaFakeServer; }

export function loadClient() {
  if (fake()) return Promise.resolve(fake());
  if (client) return Promise.resolve(client);
  if (!loading) loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/supabase.js';
    s.onload = () => {
      client = window.supabase.createClient(SB_URL, SB_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: AUTH_KEY },
      });
      resolve(client);
    };
    s.onerror = () => { loading = null; reject(new Error('load_failed')); };
    document.head.append(s);
  });
  return loading;
}

// 로그인한 적이 있거나, 카카오에서 막 돌아온 경우에만 서버를 불러옴 (처음 온 사람은 첫 화면이 바로 뜨게)
export function mightBeLoggedIn() {
  if (fake()) return true;
  try { if (localStorage.getItem(AUTH_KEY)) return true; } catch (e) {}
  return /[?&]code=/.test(location.search) || /[?&]error=/.test(location.search);
}

// 지금 로그인한 사람 (없으면 null). 카카오에서 돌아온 직후면 여기서 로그인이 마무리됨
export async function currentUser() {
  if (!mightBeLoggedIn()) return null;
  const c = await loadClient();
  const { data } = await c.auth.getSession();
  // 주소창에 남은 ?code=... 지우기 (새로고침 때 다시 쓰지 않게)
  if (/[?&](code|error)=/.test(location.search)) history.replaceState(history.state, '', location.pathname + location.hash);
  const u = data && data.session && data.session.user;
  if (!u) return null;
  const m = u.user_metadata || {};
  return { id: u.id, kakaoNick: m.nickname || m.name || m.full_name || m.preferred_username || m.user_name || '' };
}

// 서버가 깨어 있는지 (무료 요금제는 오래 안 쓰면 서버가 잠듦. 잠든 동안 '로그인이 풀렸다'고 착각해 첫 화면으로 보내지 않게, 0.9.25)
export async function serverAwake() {
  if (fake()) return true;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(SB_URL + '/auth/v1/health', { headers: { apikey: SB_KEY }, signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t); return r.ok;
  } catch (e) { return false; }
}

// 안드로이드 앱(웹뷰): 정식 앱 1.0.0부터 UA 끝에 'DamdaApp/1', 예전 실험판 0.4는 'DamdaLab/1'
const UA = typeof navigator !== 'undefined' ? navigator.userAgent : '';
export const IN_APP = /DamdaApp\//.test(UA);
export const IN_LAB_APP = IN_APP || /DamdaLab\//.test(UA); // 둘 다 같은 앱 방식 (이름은 예전 그대로)
export async function signInKakao(joinCode) {
  // 초대 코드는 로그인하러 다녀오는 동안 잠깐 보관 (안드로이드 앱은 앱이 다시 열릴 수 있어 localStorage에도)
  if (joinCode) { try { sessionStorage.setItem(JOIN_KEY, joinCode); if (IN_LAB_APP) localStorage.setItem(JOIN_KEY, joinCode); } catch (e) {} }
  const c = await loadClient();
  // Supabase는 카카오에 닉네임, 프로필 사진, 이메일을 함께 요청함 (사진, 이메일은 '선택 동의'로 설정해 두고 앱에서는 안 씀)
  // 안드로이드 앱: 로그인은 크롬(카카오톡 연동)에서 하고, 끝나면 damda://auth (예전 실험판은 damdalab://auth)로 앱에 돌아옴
  // (Supabase Redirect URLs에 두 주소가 있어야 함. 앱이 받은 ?code= 를 이 화면에 다시 넘겨 로그인 마무리)
  const redirectTo = IN_APP ? 'damda://auth' : IN_LAB_APP ? 'damdalab://auth' : location.origin + location.pathname;
  const { error } = await c.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo } });
  if (error) throw error;
}
export function takePendingJoin() {
  try { const c = sessionStorage.getItem(JOIN_KEY) || localStorage.getItem(JOIN_KEY); sessionStorage.removeItem(JOIN_KEY); localStorage.removeItem(JOIN_KEY); return c; } catch (e) { return null; }
}

export async function signOut() {
  const c = await loadClient();
  await c.auth.signOut();
}

// ---------- 모임 ----------
async function rpc(name, args) {
  const c = await loadClient();
  const { data, error } = await c.rpc(name, args);
  if (error) throw friendly(error);
  return data;
}
// 서버가 돌려준 오류를 사람이 읽을 말로
const MESSAGES = {
  // 긴 이름을 먼저 (target_already_owner 안에 already_owner가 들어 있어서 순서가 중요)
  target_already_owner: '그 사람은 이미 다른 모임의 관리자예요. 관리자는 모임 하나만 맡을 수 있어요.',
  last_admin: '앱 관리자가 한 명뿐이라 뺄 수 없어요. 다른 사람을 먼저 앱 관리자로 정해 주세요.',
  bad_code: '초대 코드가 맞지 않아요. 다시 확인해 주세요.',
  banned: '이 모임에는 들어갈 수 없어요. 모임 관리자에게 물어봐 주세요.',
  already_owner: '이미 관리자로 있는 모임이 있어요. 관리자는 모임 하나만 맡을 수 있어요.',
  owner_must_transfer: '관리자는 모임을 나가기 전에 다른 사람에게 관리자를 넘겨야 해요.',
  sub_limit: '부관리자는 3명까지 정할 수 있어요.',
  name_mismatch: '모임 이름이 정확히 맞지 않아요.',
  no_permission: '이 일을 할 수 있는 권한이 없어요.',
  not_member: '이 모임의 회원이 아니에요.',
  not_logged_in: '로그인이 풀렸어요. 다시 로그인해 주세요.',
  not_found: '모임을 찾을 수 없어요.',
  owner_has_other: '이 모임의 관리자가 지금 다른 모임의 관리자예요. 그 모임을 넘기거나 지운 뒤에 되살릴 수 있어요.',
};
export function friendly(e) {
  const raw = String((e && (e.message || e.details)) || e || '');
  const key = Object.keys(MESSAGES).find(k => raw.includes(k));
  const err = new Error(key ? MESSAGES[key] : (/fetch|network|Failed/i.test(raw) ? '인터넷 연결을 확인해 주세요.' : '잠시 뒤 다시 해 주세요.'));
  err.code = key || 'unknown'; err.raw = raw;
  return err;
}

// 내가 들어가 있는 모임들: [{ id, name, code, ownerId, role, name(내 이름), nick, privacy, chatBanned }]
// held: true면 삭제 대기(30일 보관) 중인 모임도 같이 (deletedAt). 기본은 빼고 줌 (0.9.26)
export async function myGroups(uid, { held = false } = {}) {
  const c = await loadClient();
  const cols = 'role, name, nick, privacy, chat_banned, joined_at, groups(id, name, invite_code, owner_id, deleted_at)';
  let { data, error } = await c.from('group_members').select(cols).eq('user_id', uid).order('joined_at');
  if (error && /deleted_at/.test(error.message || '')) { // 서버에 06_모임삭제보관.sql을 아직 안 돌렸으면 예전처럼
    ({ data, error } = await c.from('group_members').select(cols.replace(', deleted_at', '')).eq('user_id', uid).order('joined_at'));
  }
  if (error) throw friendly(error);
  return (data || []).filter(r => r.groups && (held || !r.groups.deleted_at)).map(r => ({
    id: r.groups.id, groupName: r.groups.name, code: r.groups.invite_code, ownerId: r.groups.owner_id,
    role: r.role, myName: r.name, myNick: r.nick, privacy: r.privacy, chatBanned: r.chat_banned,
    deletedAt: r.groups.deleted_at || null,
  }));
}
export async function members(groupId) {
  const c = await loadClient();
  const { data, error } = await c.from('group_members').select('user_id, role, name, nick, chat_banned, joined_at').eq('group_id', groupId).order('joined_at');
  if (error) throw friendly(error);
  return data || [];
}
export async function bans(groupId) {
  const c = await loadClient();
  const { data, error } = await c.from('group_bans').select('user_id, name, banned_at').eq('group_id', groupId).order('banned_at', { ascending: false });
  if (error) throw friendly(error);
  return data || [];
}
export async function isAppAdmin(uid) {
  const c = await loadClient();
  const { data } = await c.from('app_admins').select('user_id').eq('user_id', uid);
  return !!(data && data.length);
}

export const createGroup = (name, myName, myNick) => rpc('create_group', { p_name: name, p_my_name: myName, p_my_nick: myNick });
export const joinGroup = (code, myName, myNick) => rpc('join_group', { p_code: code, p_my_name: myName, p_my_nick: myNick });
export const updateMe = (g, { name = null, nick = null, privacy = null } = {}) => rpc('update_me', { p_group: g, p_name: name, p_nick: nick, p_privacy: privacy });
export const leaveGroup = g => rpc('leave_group', { p_group: g });
export const setSub = (g, u, on) => rpc('set_sub', { p_group: g, p_user: u, p_on: on });
export const transferOwner = (g, u) => rpc('transfer_owner', { p_group: g, p_user: u });
export const kickMember = (g, u) => rpc('kick_member', { p_group: g, p_user: u });
export const unbanMember = (g, u) => rpc('unban_member', { p_group: g, p_user: u });
export const setChatBan = (g, u, on) => rpc('set_chat_ban', { p_group: g, p_user: u, p_on: on });
export const renameGroup = (g, name) => rpc('rename_group', { p_group: g, p_name: name });
export const renewCode = g => rpc('renew_code', { p_group: g });
// 모임 삭제 (0.9.26): 돌려주는 값 'deleted'(완전히 지움) / 'held'(30일 보관). now: 보관 중인 모임을 바로 완전히 지움
export const deleteGroup = (g, confirmName, now = false) => rpc('delete_group', now ? { p_group: g, p_confirm_name: confirmName, p_now: true } : { p_group: g, p_confirm_name: confirmName });
// 지우기 전에: { mode: 'now'|'hold'|'held', hearts, members, days, purge_at }. 서버가 예전 판이면 null
export async function deleteGroupPlan(g) {
  const c = await loadClient();
  const { data, error } = await c.rpc('group_delete_plan', { p_group: g });
  if (error) { if (/group_delete_plan|function|PGRST202/i.test(String(error.message || error.code || ''))) return null; throw friendly(error); }
  return data;
}
export const restoreGroup = g => rpc('restore_group', { p_group: g });

// ---------- 3단계: 함께 보기 (supabase/03_함께보기.sql) ----------
export const groupSpaces = (g, y) => rpc('group_spaces', { g, y });
export const memberSpace = (g, target, y) => rpc('member_space', { g, target, y, detail: true });
export async function messages(g) {
  const c = await loadClient();
  const { data, error } = await c.from('messages').select('id, group_id, from_user, to_user, body, created_at, read_at')
    .eq('group_id', g).order('created_at', { ascending: false }).limit(1000);
  if (error) throw friendly(error);
  return (data || []).reverse();
}
export async function sendMessage(g, from, to, body) {
  const c = await loadClient();
  const { data, error } = await c.from('messages').insert({ group_id: g, from_user: from, to_user: to, body }).select('id, created_at').single();
  if (error) throw chatError(error);
  return data;
}
// 보내기가 막혔을 때: 채팅 금지, 상대가 모임에 없음
function chatError(e) {
  const raw = String((e && (e.message || e.details)) || e || '');
  if (/row-level security|violates|rls|42501/i.test(raw)) { const x = new Error('메시지를 보낼 수 없어요. 채팅이 금지되었거나 상대가 모임에 없어요.'); x.code = 'chat_blocked'; return x; }
  return friendly(e);
}
export const markRead = (g, other) => rpc('mark_read', { g, other });
export async function report(g, reporter, target, nick, reason, detail, place) {
  const c = await loadClient();
  const { error } = await c.from('reports').insert({ group_id: g, reporter, target, target_nick: nick, reason, detail: detail || '', place });
  if (error) throw friendly(error);
}
export async function reports(g) {
  const c = await loadClient();
  const { data, error } = await c.from('reports').select('id, reporter, target, target_nick, reason, detail, place, created_at, done_at')
    .eq('group_id', g).order('created_at', { ascending: false }).limit(200);
  if (error) throw friendly(error);
  return data || [];
}
export const resolveReport = id => rpc('resolve_report', { p_id: id });

// ---------- 앱 관리 (앱 관리자만, supabase/04_앱관리.sql) ----------
export const appGroups = () => rpc('app_groups');
export const appSetOwner = (g, u) => rpc('app_set_owner', { p_group: g, p_user: u });
export const appAdminList = () => rpc('app_admin_list');
export const appAdminSet = (u, on) => rpc('app_admin_set', { p_user: u, p_on: on });

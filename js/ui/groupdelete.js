// 모임 삭제 / 되살리기 묻기 (0.9.26, 12-25 동호 님 결정)
// - 작은 모임(만든 지 7일 안 됨, 또는 마음 10개 안 됨): 바로 완전히 지워짐 → 한 번 더 물어봄
// - 그 밖의 모임: 30일 보관 뒤 완전히 지워짐. 그 안에는 관리자/앱 관리자가 되살릴 수 있음
// 판단은 서버(group_delete_plan, supabase/06_모임삭제보관.sql)가 함
import * as server from '../server.js';
import { confirmBox, toast } from './kit.js';

export const HOLD_DAYS = 30;
export const daysLeft = deletedAt => Math.max(0, Math.ceil((Date.parse(deletedAt) + HOLD_DAYS * 86400000 - Date.now()) / 86400000));

// 이름 입력까지 마친 뒤 부름. 돌려주는 값: 'deleted' / 'held' / null(취소 또는 실패)
export async function confirmAndDeleteGroup(g, typedName) {
  let plan;
  try { plan = await server.deleteGroupPlan(g.id); } catch (e) { toast(e.message); return null; }
  const why = plan ? (plan.days < 7 ? `만든 지 ${plan.days < 1 ? '하루도 안 된' : plan.days + '일 된'} 모임이라` : `담긴 마음이 ${plan.hearts}개뿐인 모임이라`) : '';
  let now = false;
  if (!plan || plan.mode === 'now') {
    if (plan && !(await confirmBox(`'${g.name}'은(는) ${why} 보관하지 않고 바로 완전히 지워져요.`, { ok: '계속', title: '바로 지워지는 모임이에요' }))) return null;
    if (!(await confirmBox(`정말 바로 지울까요? 회원, 공간, 메시지가 모두 지워지고 되돌릴 수 없어요.`, { ok: '바로 지우기', danger: true }))) return null;
  } else if (plan.mode === 'hold') {
    if (!(await confirmBox(`'${g.name}'을(를) 지울까요? 회원 ${plan.members}명, 마음 ${plan.hearts}개가 있는 모임이라 ${HOLD_DAYS}일 동안 보관했다가 완전히 지워요. 그 안에는 되살릴 수 있어요.`, { ok: '지우기', danger: true }))) return null;
  } else { // 이미 보관 중 → 바로 완전히 지우기 (앱 관리자 화면)
    if (!(await confirmBox(`'${g.name}'은(는) 지금 삭제 대기 중이에요. 기다리지 않고 바로 완전히 지울까요?`, { ok: '계속' }))) return null;
    if (!(await confirmBox(`정말 바로 지울까요? 회원, 공간, 메시지가 모두 지워지고 되돌릴 수 없어요.`, { ok: '바로 지우기', danger: true }))) return null;
    now = true;
  }
  try {
    const r = await server.deleteGroup(g.id, typedName, now);
    return r === 'held' ? 'held' : 'deleted';
  } catch (e) { toast(e.message); return null; }
}

export const deletedMsg = r => (r === 'held' ? `모임을 지웠어요. ${HOLD_DAYS}일 안에는 모임 고르기에서 되살릴 수 있어요.` : '모임을 완전히 지웠어요');

export async function confirmAndRestoreGroup(g) {
  const left = g.deletedAt ? daysLeft(g.deletedAt) : HOLD_DAYS;
  if (!(await confirmBox(`'${g.groupName || g.name}'을(를) 되살릴까요? ${left}일 뒤에 완전히 지워질 예정이었어요. 되살리면 회원들도 다시 들어올 수 있어요.`, { ok: '되살리기' }))) return false;
  try { await server.restoreGroup(g.id); toast('모임을 되살렸어요'); return true; } catch (e) { toast(e.message); return false; }
}

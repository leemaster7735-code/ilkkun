/**
 * 심부름 AI 자동배차 — 본인 글·이미 신청/진행 중 원글 제외.
 * 거리(출발지 3km)·워밍up 10초·거절/매칭 10초 재배차는 session/geo/hook 에서 처리.
 */
import { hasUserPendingApplicationForOrigin, loadMemberProfile, readCurrentLoginId } from './errandPlatform';
import {
  getErrandAiProposalId,
  isErrandAiProposalDismissed,
  isErrandAiProposalHandled,
} from './errandAiAutoDispatchRuntime';
import {
  isErrandAiDispatchPaused,
  isErrandAiOriginInCoolDownList,
  isErrandAiOriginRejectCooling,
  readErrandAiSession,
} from './errandAiAutoDispatchSession';
import { errandOriginListingIdsMatch, getErrandOriginListingId } from './errandOriginListingId';

function pickStr(...vals: unknown[]): string {
  for (const v of vals) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function idsEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return a.toLowerCase() === b.toLowerCase();
}

function rowOriginIdForAi(row: Record<string, unknown>): string {
  if ((row as { isMatchHistory?: boolean }).isMatchHistory === true) {
    return String((row as { matchOriginId?: string }).matchOriginId || '').trim();
  }
  return getErrandOriginListingId(row);
}

/**
 * 본인이 등록한 심부름 글이면 true → AI 자동배차 후보에서 제외.
 */
export function isErrandListingPosterMine(
  job: unknown,
  _posterUserName: string,
  viewerUserId?: string,
): boolean {
  const j = job as Record<string, unknown> | null | undefined;
  if (!j || typeof j !== 'object') return false;

  const loginId = String(readCurrentLoginId() || '').trim();
  const uid = String(viewerUserId || '').trim();
  const profile = loginId ? loadMemberProfile(loginId) : null;
  const myMemberNo = pickStr(profile?.memberNo, (profile as { id?: string } | null)?.id);

  /**
   * `userId` 는 조회자/슬림행에 본인 id 가 섞일 수 있어 등록자 판정에 쓰지 않음.
   * (잘못 true 되면 AI 제안이 즉시 clear 되어 「배차 안 됨」으로 보임)
   */
  const posterIds = [
    j.authorUserId,
    j.authorLoginId,
    j.posterUserId,
    j.matchOriginAuthorUserId,
    j.createdByUserId,
    j.registrantUserId,
  ]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);

  for (const pid of posterIds) {
    if (loginId && idsEqual(pid, loginId)) return true;
    if (uid && idsEqual(pid, uid)) return true;
  }

  const posterMemberNos = [
    j.memberNo,
    j.authorMemberNo,
    j.personalMemberNo,
    j.employerMemberNo,
    j.enterpriseMemberNo,
    j.matchOriginAuthorMemberNo,
  ]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);

  if (myMemberNo) {
    for (const mn of posterMemberNos) {
      if (idsEqual(mn, myMemberNo)) return true;
    }
  }

  /**
   * 이름만으로 본인 글 판정하지 않음 — 상호명·동명이인 false positive 로
   * AI 제안이 열리자마자 지워져 「배차 진행 중」에 고착되는 원인이었음.
   * loginId / userId / memberNo 만 사용.
   */

  return false;
}

/**
 * AI 자동배차 후보에서 제외할지 — 쿨다운·진행 중 중복·이미 처리 건(단일 진실).
 * 거리·워밍업·본인 등록 글은 hook 스캔에서 별도 검사.
 */
export function shouldSkipErrandForAiAutoDispatch(
  job: Record<string, unknown>,
  scanItems: ReadonlyArray<Record<string, unknown>>,
  viewer: { userName?: string; authUserId?: string },
  now = Date.now(),
): boolean {
  const oid = getErrandAiProposalId(job);
  if (!oid) return true;

  const session = readErrandAiSession();
  if (isErrandAiDispatchPaused(session, now)) return true;
  if (isErrandAiOriginInCoolDownList(oid, now)) return true;
  if (isErrandAiOriginRejectCooling(session, oid, now)) return true;
  if (isErrandAiProposalDismissed(job, now)) return true;
  if (isErrandAiProposalHandled(job)) return true;

  const un = String(viewer.userName || '').trim();
  const uid = String(viewer.authUserId || '').trim();
  if (errandViewerAlreadyAppliedToOrigin(scanItems, oid, un, uid)) return true;

  return false;
}

/**
 * 같은 원글에 내 진행 중(확정대기·매칭중·매칭확정 등) 신청이 있으면 true.
 * → AI 자동배차 후보에서 제외(심부름진행 탭에 있는 건을 다시 제안하지 않음).
 */
export function errandViewerAlreadyAppliedToOrigin(
  listItems: ReadonlyArray<unknown>,
  originId: string,
  applicantName: string,
  applicantUserId?: string,
): boolean {
  if (
    hasUserPendingApplicationForOrigin(originId, listItems as ReadonlyArray<Record<string, unknown>>, {
      userName: applicantName,
      authUserId: applicantUserId,
    })
  ) {
    return true;
  }

  const oid = String(originId || '').trim();
  const uid = String(applicantUserId || '').trim();
  const uname = String(applicantName || '').trim();
  if (!oid || (!uid && !uname)) return false;

  const activeStatuses = new Set([
    'in_progress',
    'in-progress',
    'assigned',
    'moving',
    'arrived',
    'matched',
    '매칭완료',
    '진행중',
    '배차완료',
    '이동중',
    '확정대기',
    '매칭중',
    '일정협의중',
    '매칭확정',
  ]);

  return listItems.some((row) => {
    if (!row || typeof row !== 'object') return false;
    const r = row as Record<string, unknown>;
    const rowOriginId = rowOriginIdForAi(r);
    if (!errandOriginListingIdsMatch(rowOriginId, oid, r)) return false;
    const rowUid = String(r.matchRequesterUserId || r.requesterUserId || '').trim();
    const rowName = String(r.matchRequesterName || r.requesterName || '').trim();
    if ((!uid || rowUid !== uid) && (!uname || rowName !== uname)) return false;
    const status = String(r.status || r.errandStatus || '').trim().toLowerCase();
    return activeStatuses.has(status) || r.isMatching === true;
  });
}

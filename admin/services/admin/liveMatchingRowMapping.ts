import type { MockUser } from '../../components/admin/types';
import type { LiveMatchingAdminRow } from './liveMatchingAdminApi';
import {
  liveMatchRowCenterStatus,
  RECRUIT_LIVE_MATCH_ACTIVE_STATUSES,
} from '@ilkkun/api/contract/recruitUiCanonical';

export { liveMatchRowCenterStatus };

/** 실시간매칭 평점 — API 미연동·미평가 시 0.0 */
export function normalizeLiveMatchRating(raw?: number): number {
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0 && n <= 5) return Math.round(n * 10) / 10;
  return 0;
}

/** 실시간매칭·완료 목록 — 회원 유형 뱃지 */
export function liveMatchMemberRoleLabel(role: unknown): '개인회원' | '기업회원' {
  return String(role || '').trim() === 'Worker' ? '개인회원' : '기업회원';
}

export function normalizeLiveMatchRowRole(role: unknown): 'Worker' | 'Employer' {
  return String(role || '').trim() === 'Employer' ? 'Employer' : 'Worker';
}

/** 실시간매칭 상세 — 매칭취소 실행 가능 여부 */
export function canAdminCancelLiveMatch(row: {
  isMatchHistory?: boolean;
  status?: string;
  matchHistoryId?: string;
  matchWindowExpiresAt?: string | null;
  target?: unknown;
  guinArchiveOrigin?: boolean;
}): boolean {
  if (row.guinArchiveOrigin) return false;
  const st = String(row.status || '').trim();
  if (st === '매칭완료' || st === '실시간완료') return false;

  if (row.isMatchHistory === true) return true;
  if (String(row.matchHistoryId || '').trim()) return true;
  if (row.target) return true;

  const exp = row.matchWindowExpiresAt;
  if (exp && Number.isFinite(Date.parse(exp)) && Date.parse(exp) > Date.now()) return true;

  if (st === '매칭중' || RECRUIT_LIVE_MATCH_ACTIVE_STATUSES.has(st)) return true;
  if (st.includes('매칭진행') || st.includes('매칭중')) return true;

  return false;
}

/** PC 관리자 매칭상세 — 원글 fetch id (메뉴 단건 API·표시용) */
export function resolveAdminRecruitOriginFetchId(row: {
  id?: string;
  guinRealtimeCompleteOriginId?: string;
  matchOriginId?: string;
  isMatchHistory?: boolean;
}): string {
  const explicit = String(row.guinRealtimeCompleteOriginId || row.matchOriginId || '').trim();
  if (explicit) return explicit;
  const rawId = String(row.id || '').trim();
  if (!rawId) return '';
  if (rawId.includes('::')) {
    const head = rawId.split('::')[0]?.trim();
    if (head) return head;
  }
  if (row.isMatchHistory) return '';
  return rawId;
}

/** 관리자 매칭취소 API route id — `originId::matchHistoryId` 우선 */
export function resolveAdminMatchCancelRouteId(row: {
  id?: string;
  matchHistoryId?: string;
  guinRealtimeCompleteOriginId?: string;
  matchOriginId?: string;
  isMatchHistory?: boolean;
}): string {
  const mh = String(
    row.matchHistoryId || (row.isMatchHistory ? row.id : '') || '',
  ).trim();
  const oid = String(
    row.guinRealtimeCompleteOriginId ||
      row.matchOriginId ||
      (row.isMatchHistory ? '' : row.id) ||
      '',
  ).trim();
  if (oid && mh) return `${oid}::${mh}`;
  if (mh) return mh;
  return String(row.id || '').trim();
}

export function liveAdminRowToMockUser(r: LiveMatchingAdminRow): MockUser {
  const et = (r.employmentType || r.category || '구인') as MockUser['employmentType'];
  const tgt = r.target;
  const authorLoginId = String(r.authorLoginId || '').trim() || undefined;
  const applicantLoginId = String(r.applicantLoginId || tgt?.id || '').trim() || undefined;
  return {
    id: r.id,
    name: r.name,
    role: normalizeLiveMatchRowRole(r.role),
    category: r.category,
    loc: r.loc,
    date: r.date,
    status: r.status,
    image: r.image,
    employmentType: et,
    matchWindowExpiresAt: r.matchWindowExpiresAt,
    isMatchHistory: r.isMatchHistory,
    guinRealtimeCompleteOriginId: r.guinRealtimeCompleteOriginId,
    matchHistoryId: r.matchHistoryId,
    rating: normalizeLiveMatchRating(r.rating),
    authorLoginId,
    applicantLoginId,
    target: tgt
      ? {
          id: tgt.id,
          name: tgt.name,
          role: normalizeLiveMatchRowRole(tgt.role),
          category: tgt.category,
          loc: tgt.loc,
          status: tgt.status,
          image: tgt.image,
          date: r.date,
          rating: normalizeLiveMatchRating(tgt.rating),
          applicantLoginId,
          authorLoginId: undefined,
        }
      : undefined,
  };
}

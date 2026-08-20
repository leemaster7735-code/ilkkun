import {
  RECRUIT_DB_STATUS,
  RECRUIT_MENU_KEYS,
  RECRUIT_PENDING_APPLICATION_STATUSES,
} from '@ilkkun/api/contract/recruitUiCanonical';

/**
 * 구인 / 구직 / 일당 / 아르바이트 — 페이지별 권한·매칭 규칙 모듈의 공용 타입.
 *
 *  - 한 페이지의 *권한 + 매칭 표시* 규칙은 단일 모듈(`recruitPageRules.ts` 등)에 격리.
 *  - dispatcher(`index.ts`)가 페이지명으로 모듈을 찾아 위임.
 *  - 새 페이지를 추가하거나 한 페이지 규칙을 바꿀 때, 다른 페이지에 코드가 새지 않습니다.
 *  - 모든 모듈은 *순수* TS 함수만 모은 단일 진실 소스 — React/DOM 비의존.
 */

export type RecruitMenuPageTitle = (typeof RECRUIT_MENU_KEYS)[number];

/** 등록 가능 회원 유형 */
export type RegisterAllowedRole = 'employer' | 'worker' | 'any';

/** 사용자가 카드 클릭 시 상세 모달을 열 수 있는지 */
export type DetailOpenDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

/** 현재 화면 사용자(viewer) 컨텍스트 */
export interface RecruitMenuViewer {
  userName: string;
  authUserId?: string;
  /**
   * 'EMPLOYER' / 'WORKER' / 'ADMIN' / undefined.
   * `UserRole` enum 을 그대로 받지 않습니다 — node --test 의 type-stripping 환경에서
   * enum resolve 가 실패할 수 있어 string 비교만으로 충분.
   */
  role: string | undefined | null;
}

/**
 * 한 페이지의 *권한·매칭 표시* 규칙 묶음.
 * 모든 모듈은 이 인터페이스를 만족하도록 export 한다.
 */
export interface RecruitMenuPageRules {
  /** 캐노니컬 페이지명 */
  readonly pageTitle: RecruitMenuPageTitle;
  /** 등록 가능 회원 유형 (등록 버튼 노출·서버 권한 검사용) */
  readonly registerRole: RegisterAllowedRole;
  /**
   * 카드 클릭 → 상세 모달 진입 가능 여부.
   *  - 본인 글은 항상 허용(수정·삭제)
   *  - 매칭내역(`isMatchHistory`) 카드는 본 규칙의 대상이 아님(매칭 모달 별도 처리)
   *  - 페이지별 차이는 본 함수 안에서만 결정
   */
  canOpenDetail(
    row: Record<string, unknown> | null | undefined,
    viewer: RecruitMenuViewer,
  ): DetailOpenDecision;
  /**
   * 「매칭중」 골든 보더·양방향 화살표를 표시할지 판정.
   *  - 원글 카드: 신청자 1명 이상
   *  - 매칭내역 카드: 진행 중(확정대기·매칭중·일정협의중·매칭확정)
   */
  isCardMatching(row: Record<string, unknown> | null | undefined): boolean;
  /**
   * 모집인원 표시 라벨 — 잔여 인원 기준.
   *  - 구인 등록 3명 + 매칭 신청 1명 = "모집인원 2명"
   */
  remainingHeadcountLabel(row: Record<string, unknown> | null | undefined): string;
}

/** 본인 글 여부 — id 우선, name fallback */
export function isRecruitMenuOwner(
  row: Record<string, unknown> | null | undefined,
  viewer: { userName: string; authUserId?: string },
): boolean {
  if (!row) return false;
  const uid = String(viewer.authUserId || '').trim();
  if (uid) {
    const owner = String(
      (row as any).authorUserId || (row as any).userId || '',
    ).trim();
    if (owner && owner === uid) return true;
  }
  const uname = String(viewer.userName || '').trim();
  const ownerName = String((row as any).name || '').trim();
  return !!uname && !!ownerName && uname === ownerName;
}

/** 매칭내역 진행중 상태 공통 판정 */
export function isMatchHistoryPendingStatus(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || (row as any).isMatchHistory !== true) return false;
  const st = String((row as any).status || '').trim();
  return RECRUIT_PENDING_APPLICATION_STATUSES.has(st);
}

/** 원글에 매칭 신청자가 1명 이상 있는지 */
export function recruitOriginHasApplicants(
  row: Record<string, unknown> | null | undefined,
): boolean {
  if (!row || (row as any).isMatchHistory === true) return false;
  const st = String((row as any).status || '').trim();
  if (st === RECRUIT_DB_STATUS.ORIGIN_MATCHING) return true;
  const cur = Number((row as any).recruitCurrent ?? 0);
  return Number.isFinite(cur) && cur > 0;
}

/** "모집인원 N명" — 잔여 정원(진행·완료 반영). posting 은 최소 1명 */
export function formatRemainingHeadcountLabel(
  row: Record<string, unknown> | null | undefined,
  opts?: { headcountLabelPrefix?: string },
): string {
  const prefix = opts?.headcountLabelPrefix || '모집인원';
  if (!row) return `${prefix} 1명`;
  const isPosting = String((row as any).type || '').trim() === 'posting';
  const totalRaw = Number((row as any).recruitTotal ?? (isPosting ? 1 : 0));
  const total = isPosting ? Math.max(1, Math.min(5, totalRaw)) : Math.max(0, totalRaw);
  const current = Math.max(0, Number((row as any).recruitCurrent ?? 0));
  const completed = Math.max(0, Number((row as any).recruitCompletedCount ?? 0));
  const remain = Math.max(0, total - current - completed);
  return `${prefix} ${remain}명`;
}

/** 회원 유형 비교 헬퍼 */
export function isEmployerRole(role: string | undefined | null): boolean {
  const r = String(role || '').trim().toUpperCase();
  return r === 'EMPLOYER' || r.includes('EMPLOY');
}

export function isWorkerRole(role: string | undefined | null): boolean {
  const r = String(role || '').trim().toUpperCase();
  return r === 'WORKER' || r.includes('WORKER');
}

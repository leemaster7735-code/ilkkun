/**
 * 구인 / 구직 / 일당 / 아르바이트 — 페이지별 *권한·매칭 표시 규칙* 단일 진입점.
 *
 *  사용 예 (`SubPageView` 등):
 *  ```ts
 *  import {
 *    getRecruitMenuRulesByPageTitle,
 *    canOpenRecruitMenuDetail,
 *    isRecruitMenuCardMatching,
 *    isRecruitMenuPageTitle,
 *    canRegisterOnRecruitMenu,
 *  } from 'services/recruitMenuRules';
 *
 *  if (isRecruitMenuPageTitle(title)) {
 *    const decision = canOpenRecruitMenuDetail(item, viewer, title);
 *    if (!decision.allowed) showAppAlert(decision.reason);
 *  }
 *  ```
 *
 *  새 페이지를 추가할 때:
 *   1. `xxxPageRules.ts` 모듈을 새로 만든다.
 *   2. 본 파일의 `RULES_BY_TITLE` 에 페이지명 → 모듈을 등록한다.
 *
 *  한 페이지 규칙을 바꿀 때:
 *   - 해당 페이지 모듈(`recruitPageRules.ts` 등) 한 곳만 수정.
 *   - 다른 페이지·`SubPageView` 의 분기에 영향 없음.
 *   - 회귀 테스트(`*.test.mjs`)가 자동으로 잡아준다.
 */

import { albaPageRules } from './albaPageRules.ts';
import { dailyWagePageRules } from './dailyWagePageRules.ts';
import { recruitPageRules } from './recruitPageRules.ts';
import { seekerPageRules } from './seekerPageRules.ts';
import {
  isEmployerRole,
  isWorkerRole,
  type DetailOpenDecision,
  type RecruitMenuPageRules,
  type RecruitMenuPageTitle,
  type RecruitMenuViewer,
} from './types.ts';

const RULES_BY_TITLE: Readonly<Record<RecruitMenuPageTitle, RecruitMenuPageRules>> = {
  '구인': recruitPageRules,
  '구직': seekerPageRules,
  '일당': dailyWagePageRules,
  '아르바이트': albaPageRules,
};

/** 4개 메뉴(구인·구직·일당·아르바이트) 중 하나인지 */
export function isRecruitMenuPageTitle(title: unknown): title is RecruitMenuPageTitle {
  const t = String(title ?? '').trim();
  return Object.prototype.hasOwnProperty.call(RULES_BY_TITLE, t);
}

/** 페이지명으로 규칙 모듈을 가져오기. 4개 메뉴가 아니면 `null`. */
export function getRecruitMenuRulesByPageTitle(
  pageTitle: string,
): RecruitMenuPageRules | null {
  if (!isRecruitMenuPageTitle(pageTitle)) return null;
  return RULES_BY_TITLE[pageTitle];
}

/** 카드 클릭 → 상세 모달 진입 가능 여부 (dispatcher) */
export function canOpenRecruitMenuDetail(
  row: Record<string, unknown> | null | undefined,
  viewer: RecruitMenuViewer,
  pageTitle: string,
): DetailOpenDecision {
  const rules = getRecruitMenuRulesByPageTitle(pageTitle);
  if (!rules) return { allowed: true };
  return rules.canOpenDetail(row, viewer);
}

/** 카드에 「매칭중」 표시(골든 보더·양방향 화살표) 를 띄울지 (dispatcher) */
export function isRecruitMenuCardMatching(
  row: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): boolean {
  if (pageTitle) {
    const rules = getRecruitMenuRulesByPageTitle(pageTitle);
    if (rules) return rules.isCardMatching(row);
  }
  /** 호출측이 페이지 컨텍스트를 모르는 경우(=공통 카드 컴포넌트): 4개 페이지 모두 동일 규칙이므로 임의 모듈 사용 */
  return recruitPageRules.isCardMatching(row);
}

/** "모집인원 N명" 라벨 (dispatcher) */
export function recruitMenuRemainingHeadcountLabel(
  row: Record<string, unknown> | null | undefined,
  pageTitle?: string,
): string {
  if (pageTitle) {
    const rules = getRecruitMenuRulesByPageTitle(pageTitle);
    if (rules) return rules.remainingHeadcountLabel(row);
  }
  return recruitPageRules.remainingHeadcountLabel(row);
}

/** 등록 가능 여부 — 페이지별 registerRole 위임 */
export function canRegisterOnRecruitMenu(
  title: string,
  role: string | undefined | null,
): boolean {
  const rules = getRecruitMenuRulesByPageTitle(title);
  if (!rules) return false;
  if (rules.registerRole === 'any') return true;
  if (rules.registerRole === 'employer') return isEmployerRole(role);
  return isWorkerRole(role);
}

export type { RecruitMenuPageTitle, RecruitMenuPageRules, RecruitMenuViewer, DetailOpenDecision };
export {
  recruitPageRules,
  seekerPageRules,
  dailyWagePageRules,
  albaPageRules,
};
export {
  isRecruitMenuOwner,
  isMatchHistoryPendingStatus,
  recruitOriginHasApplicants,
  formatRemainingHeadcountLabel,
  isEmployerRole,
  isWorkerRole,
} from './types.ts';

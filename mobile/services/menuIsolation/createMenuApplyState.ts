import { isRecruitMatchWindowExpired } from '@ilkkun/api';
import { serverNow } from '../time/serverClock';

export type MenuApplyLabels = {
  idle: string;
  inProgress: string;
};

export type MenuApplyButtonState = {
  alreadyApplied: boolean;
  label: string;
  disabled: boolean;
  disabledReason?: string;
};

/**
 * 메뉴 고정 신청 차단 — 취소 목록·삭제 차단·라벨을 주입한다.
 * JSON 필드로 다른 메뉴 취소리스트를 고르지 않는다.
 */
export function createMenuApplyState(opts: {
  labels: MenuApplyLabels;
  pendingStatuses: ReadonlySet<string>;
  cancelledStatuses: ReadonlySet<string>;
  isCancelledMh: (row: Record<string, unknown> | null | undefined) => boolean;
  isDeletedLocally: (id: string) => boolean;
  originIdFromNonMh?: (row: Record<string, unknown>) => string;
}) {
  const originIdFromNonMh =
    opts.originIdFromNonMh ||
    ((row: Record<string, unknown>) => String(row.id ?? '').trim());

  function filledSlots(row: Record<string, unknown>): number {
    return Math.max(0, Number(row.recruitCurrent ?? 0));
  }

  function viewerMatchesRequester(
    row: Record<string, unknown>,
    viewer: { userName?: string; authUserId?: string },
  ): boolean {
    const uname = String(viewer.userName || '').trim();
    const uid = String(viewer.authUserId || '').trim();
    const reqUid = String(row.matchRequesterUserId || '').trim();
    const reqName = String(
      row.matchRequesterName ||
        (row.matchedPartner as { name?: string } | undefined)?.name ||
        '',
    ).trim();
    return (
      (!!uid && !!reqUid && uid === reqUid) || (!!uname && !!reqName && uname === reqName)
    );
  }

  function rowIsPendingApplication(row: Record<string, unknown>): boolean {
    const st = String(row.status || '').trim();
    if (opts.cancelledStatuses.has(st)) return false;
    return opts.pendingStatuses.has(st) || Boolean(row.isMatching);
  }

  function getListingApplyLabels(_pageTitle?: string): MenuApplyLabels {
    return opts.labels;
  }

  function hasUserPendingApplicationForOrigin(
    originId: string | number | null | undefined,
    items: ReadonlyArray<Record<string, unknown>>,
    viewer: { userName?: string; authUserId?: string },
  ): boolean {
    const oid = String(originId ?? '').trim();
    if (!oid) return false;
    const uname = String(viewer.userName || '').trim();
    const uid = String(viewer.authUserId || '').trim();
    if (!uname && !uid) return false;

    for (const row of items) {
      if (!row || row.isMatchHistory !== true) continue;
      const rowOid = String(row.matchOriginId || '').trim();
      if (rowOid !== oid) continue;
      if (!viewerMatchesRequester(row, viewer)) continue;
      const rowId = String(row.id ?? '').trim();
      if (rowId && opts.isDeletedLocally(rowId)) continue;
      if (opts.isCancelledMh(row)) continue;
      if (isRecruitMatchWindowExpired(row, serverNow())) continue;
      if (rowIsPendingApplication(row)) return true;
    }

    for (const row of items) {
      if (!row || row.isMatchHistory === true) continue;
      if (originIdFromNonMh(row) !== oid) continue;
      if (!viewerMatchesRequester(row, viewer)) continue;
      if (filledSlots(row) <= 0 && !row.isMatching) continue;
      if (rowIsPendingApplication(row)) return true;
    }

    return false;
  }

  function resolveListingApplyButtonState(
    _pageTitle: string,
    originId: string | number | null | undefined,
    items: ReadonlyArray<Record<string, unknown>>,
    viewer: { userName?: string; authUserId?: string },
  ): MenuApplyButtonState {
    const labels = opts.labels;
    const already = hasUserPendingApplicationForOrigin(originId, items, viewer);
    if (already) {
      return {
        alreadyApplied: true,
        label: labels.inProgress,
        disabled: true,
        disabledReason: `이미 ${labels.idle} 진행 중인 건입니다. 매칭내역에서 확인해 주세요.`,
      };
    }
    return { alreadyApplied: false, label: labels.idle, disabled: false };
  }

  return {
    getListingApplyLabels,
    hasUserPendingApplicationForOrigin,
    resolveListingApplyButtonState,
  };
}

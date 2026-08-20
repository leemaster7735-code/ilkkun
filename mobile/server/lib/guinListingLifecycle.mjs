/**
 * 구인 원글 라이브 목록 → 실시간완료 이관 / 무매칭 삭제.
 * 모바일 `services/guin/guinListingVisibility.ts` 와 동일 판정.
 */

function endOfDayMs(isoDate) {
  const s = String(isoDate || '').trim();
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
}

export function isGuinAdPeriodEnded(row) {
  const endMs = endOfDayMs(String(row?.adEndDate || ''));
  if (endMs == null) return false;
  return Date.now() > endMs;
}

export function recruitCompletedSlots(row) {
  return Math.max(0, Number(row?.recruitCompletedCount ?? 0));
}

function recruitTotalSlots(row) {
  const raw = Number(row?.recruitTotal ?? 0);
  const t = String(row?.type || '').trim();
  const isPosting = t === 'posting' || t === '';
  if (isPosting && (!Number.isFinite(raw) || raw < 1)) return 1;
  return Math.max(0, raw);
}

function isRecruitListingFullyComplete(row) {
  const total = recruitTotalSlots(row);
  if (total <= 0) return false;
  return recruitCompletedSlots(row) >= total;
}

/** @returns {'live'|'admin_realtime_complete'|'purge_no_match'} */
export function guinListingArchiveHint(row) {
  const total = Math.max(1, Number(row?.recruitTotal ?? 1));
  const completed = recruitCompletedSlots(row);
  const ended = isGuinAdPeriodEnded(row);
  if (ended && completed === 0) return 'purge_no_match';
  if (ended && completed > 0) return 'admin_realtime_complete';
  if (completed >= total || isRecruitListingFullyComplete(row)) {
    return 'admin_realtime_complete';
  }
  return 'live';
}

/** 구인 탭 원글(posting) 여부 */
export function isGuinPostingOrigin(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.isMatchHistory === true) return false;
  const page = String(row.matchSourcePage || row.page || '').trim();
  if (page !== '구인') return false;
  const t = String(row.type || '').trim();
  return t === 'posting' || t === '';
}

/**
 * @param {Record<string, unknown>} row
 * @param {string} [nowIso]
 * @returns {{ job: Record<string, unknown>, changed: boolean, action?: 'archive'|'purge' }|null}
 */
export function mergeGuinLifecycleIntoJob(row, nowIso) {
  if (!isGuinPostingOrigin(row)) return { job: row, changed: false };
  if (row.isDeleted === true || String(row.isDeleted || '').toLowerCase() === 'true') {
    return { job: row, changed: false };
  }
  const hint = guinListingArchiveHint(row);
  if (hint === 'live') return { job: row, changed: false };
  const at = nowIso || new Date().toISOString();
  if (hint === 'purge_no_match') {
    return {
      job: {
        ...row,
        isDeleted: true,
        guinListPhase: 'purged_no_match',
        hideFromGuinList: true,
        updatedAt: at,
      },
      changed: true,
      action: 'purge',
    };
  }
  return {
    job: {
      ...row,
      guinListPhase: 'admin_realtime_complete',
      archivedToAdminRealtime: true,
      hideFromGuinList: true,
      archivedAt: row.archivedAt || at,
      updatedAt: at,
    },
    changed: true,
    action: 'archive',
  };
}

export function isGuinArchivedForAdmin(row) {
  if (!isGuinPostingOrigin(row)) return false;
  if (row.isDeleted === true) return false;
  if (row.archivedToAdminRealtime === true) return true;
  return String(row.guinListPhase || '').trim() === 'admin_realtime_complete';
}

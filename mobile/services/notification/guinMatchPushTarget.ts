const GUIN_MATCH_PUSH_KINDS = new Set([
  'guin_match_requested',
  'guin_match_cancelled',
]);

const GUIN_PENDING_MATCH_TAB_KEY = 'ilkkun_guin_pending_match_tab';
const GUIN_OPEN_MATCH_EVENT = 'ilkkun-open-guin-match';

export function isGuinMatchPushData(
  data: Record<string, unknown> | null | undefined,
): boolean {
  const target = String(data?.target || '').trim();
  const kind = String(data?.kind || data?.type || '').trim();
  return target === 'guinMatch' || GUIN_MATCH_PUSH_KINDS.has(kind);
}

export function openGuinMatchFromPushData(
  data: Record<string, unknown> | null | undefined,
): boolean {
  if (!isGuinMatchPushData(data)) return false;
  try {
    sessionStorage.setItem(GUIN_PENDING_MATCH_TAB_KEY, '1');
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(GUIN_OPEN_MATCH_EVENT));
  return true;
}

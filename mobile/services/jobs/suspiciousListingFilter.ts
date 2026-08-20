/**
 * 비정상·시스템 잔존 글 자동 hide 가드.
 *
 *  - 운영 DB·PC 관리자에서는 보이지 않는데 일부 단말의 localStorage cache 또는
 *    동기화 지연 때문에 화면에 계속 남는 *오염 데이터* 를 안전하게 가립니다.
 *  - 본인 글이 아니면서 등록자명이 시스템·운영 계정 패턴이거나, 매칭에 필요한 핵심 필드가 비어 있으면 hide.
 *  - 다른 페이지·화면 분기에 흩어진 분기 없이 한 곳(`isSuspiciousListingRow`)에서만 결정합니다.
 */

const SYSTEM_NAME_BLOCKLIST = new Set<string>([
  '일꾼시스템',
  '일꾼 시스템',
  '시스템',
  'system',
  'admin',
]);

function normalizeName(name: unknown): string {
  return String(name ?? '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

/**
 * 본 행이 *비정상 잔존 글* 로 판정되는지.
 *  - 등록자명이 시스템/관리자 계정 패턴
 *  - 또는 type/recruitTotal/category 같은 핵심 필드가 정상 매칭 흐름에 필요한 형태가 아님
 *
 * 본인 글이거나 매칭내역(MH) 행이라면 hide 대상이 아닙니다.
 */
export function isSuspiciousListingRow(
  row: Record<string, unknown> | null | undefined,
  viewer?: { userName?: string; authUserId?: string },
): boolean {
  if (!row) return false;
  if ((row as any).isMatchHistory === true) return false;

  const ownerName = String((row as any).name || '').trim();
  const ownerUid = String((row as any).authorUserId || (row as any).userId || '').trim();

  /** 본인 글이라면 자동 hide 대상에서 항상 제외 */
  if (viewer) {
    const vname = String(viewer.userName || '').trim();
    const vuid = String(viewer.authUserId || '').trim();
    if (vname && ownerName && vname === ownerName) return false;
    if (vuid && ownerUid && vuid === ownerUid) return false;
  }

  /**
   * ① 시스템/관리자 테스트 계정명 — *오래된 캐시 잔여*만 가림.
   * 실제 등록(접수번호·작성자 id 있음)은 상호명이 「일꾼시스템」이어도 노출합니다.
   */
  const norm = normalizeName(ownerName);
  const looksSystemName =
    !!(norm && (SYSTEM_NAME_BLOCKLIST.has(norm) || norm.includes('일꾼시스템')));
  if (looksSystemName) {
    const receipt = String((row as any).listingReceiptNo || '').trim();
    const hasAuthor = !!ownerUid;
    const createdAt = Number((row as any).listingReceivedAt || (row as any).createdAt || 0);
    const looksLikeRealPost = !!(receipt || hasAuthor || createdAt > 0);
    if (!looksLikeRealPost) return true;
  }

  /** ② 핵심 필드 누락 — 매칭 흐름이 동작하지 않는 비정상 글 */
  const idOk = (row as any).id != null && String((row as any).id).trim() !== '';
  const typeOk = (row as any).type === 'posting' || (row as any).type === 'seeker';
  const nameOk = !!ownerName;
  if (!(idOk && typeOk && nameOk)) return true;

  return false;
}

/** 배열 단계 한 번에 hide */
export function filterOutSuspiciousListings<T extends Record<string, unknown>>(
  rows: T[],
  viewer?: { userName?: string; authUserId?: string },
): T[] {
  return rows.filter((r) => !isSuspiciousListingRow(r, viewer));
}

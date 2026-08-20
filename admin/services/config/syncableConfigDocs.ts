/**
 * 원격 설정 동기화 — 저장소·DB에서의 분리 규칙과 동일하게 맞춤.
 *
 * - **앱 분리:** `admin.*` → PC 관리자 전용, `mobile.*` → 모바일 전용 (테이블도 분리 예정).
 * - **제목별 분리:** `docId = <realm>.<title_key>[.<doc_key>…]`
 *   - `title_key` : 메뉴/화면 제목에 대응 (예: `sidebar`, `dashboard`, `sidemenu`)
 *   - `doc_key`   : 같은 제목 아래 조각이 더 있으면 점 이후 전체 (없으면 `main`)
 *
 * 파일 샤드(현재 Node): `server/data/config/docs/<encodeURIComponent(docId)>.json` — docId 전체가 파일명이라 제목·앱이 섞이지 않음.
 *
 * 모바일 `services/config/syncableConfigDocs.ts` 와 동일 정책 유지.
 */
export const REMOTE_SYNC_DOC_PREFIXES = [
  'admin.sidebar',
  'admin.settings',
  'mobile.dashboard',
  'mobile.sidemenu',
  'mobile.payment',
] as const;

export function isRemoteSyncableDocId(docId: string): boolean {
  return REMOTE_SYNC_DOC_PREFIXES.some((p) => docId.startsWith(p));
}

/** docId → DB `(title_key, doc_key)` / 앱 분류용 */
export function parseIndependentDocId(docId: string): {
  realm: 'admin' | 'mobile' | null;
  titleKey: string;
  docKey: string;
} {
  const parts = String(docId || '')
    .trim()
    .split('.')
    .filter(Boolean);
  if (parts.length < 2) return { realm: null, titleKey: '', docKey: '' };
  const r = parts[0].toLowerCase();
  if (r !== 'admin' && r !== 'mobile') return { realm: null, titleKey: '', docKey: '' };
  const titleKey = parts[1];
  const docKey = parts.length > 2 ? parts.slice(2).join('.') : 'main';
  return { realm: r as 'admin' | 'mobile', titleKey, docKey };
}

/** envelope.id 가 규칙과 맞는지 (DB CHECK 와 동일한 뜻) */
export function isValidIndependentDocId(docId: string): boolean {
  const { realm, titleKey, docKey } = parseIndependentDocId(docId);
  if (!realm || !titleKey) return false;
  const tk = /^[a-z][a-z0-9_-]{0,100}$/;
  const dk = /^[a-z0-9][a-z0-9_.-]{0,120}$/;
  return tk.test(titleKey) && dk.test(docKey);
}

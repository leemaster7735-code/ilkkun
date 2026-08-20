/**
 * 업로드 후 jobs.json 등에 넣을 “공개 URL”을 만들 때 사용.
 * 파일을 별도 서버(또는 CDN)에 두면 .env 에 절대 베이스만 넣으면 됩니다.
 *
 * ILKKUN_PUBLIC_BASE_URL 예: https://files.example.com
 * 비우면 상대 경로만 반환 → 클라이언트가 getPublicAssetBaseUrl 과 조합
 */
export function absolutePublicFileUrl(relativePath) {
  const base = String(process.env.ILKKUN_PUBLIC_BASE_URL || '').trim().replace(/\/$/, '');
  const p = String(relativePath || '').trim();
  if (!p) return '';
  const path = p.startsWith('/') ? p : `/${p}`;
  if (!base) return path;
  return `${base}${path}`;
}

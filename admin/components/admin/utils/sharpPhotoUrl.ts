/** 모바일 가입/프로필 이미지 URL을 관리자·상세 화면에서 선명하게 보이도록 보정 */
export function sharpPhotoUrl(url: string): string {
  const u = String(url || '').trim();
  if (!u) return '';
  if (u.includes('pravatar.cc')) {
    if (u.includes('?')) return `${u}&size=512`;
    return `${u}?size=512`;
  }
  if (u.includes('unsplash.com') && !u.includes('w=')) {
    return u.includes('?') ? `${u}&w=960&q=90` : `${u}?w=960&q=90`;
  }
  if (u.includes('randomuser.me')) {
    return u.replace(/\?.*$/, '') + '?size=large';
  }
  if (u.includes('/media/') || u.includes('ilkkun.store')) {
    if (u.includes('?')) {
      if (!/[?&]w=/.test(u)) return `${u}&w=512&q=92`;
      return u;
    }
    return `${u}?w=512&q=92`;
  }
  return u;
}

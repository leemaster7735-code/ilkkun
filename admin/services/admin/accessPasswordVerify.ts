import bcrypt from 'bcryptjs';

/** 서버가 bcrypt 로 저장한 해시 또는 레거시 평문과 비교 */
export function verifyAccessLoginPassword(plain: string, stored: string): boolean {
  if (!plain || stored == null || stored === '') return false;
  const t = String(stored).trim();
  if (t.startsWith('$2a$') || t.startsWith('$2b$') || t.startsWith('$2y$')) {
    return bcrypt.compareSync(plain, t);
  }
  return plain === t;
}

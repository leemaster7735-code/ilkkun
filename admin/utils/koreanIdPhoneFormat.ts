/** 주민등록번호: 숫자만 최대 13자리, 6자리 뒤 자동 하이픈 */
export function formatResidentRegistrationInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 13);
  if (d.length <= 6) return d;
  return `${d.slice(0, 6)}-${d.slice(6)}`;
}

/** 휴대폰·일반 전화: 숫자 기준 자동 하이픈 (010-xxxx-xxxx, 02-xxxx-xxxx 등) */
export function formatKoreanPhoneInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 11);

  if (d.length === 0) return '';

  // 서울 02
  if (d.startsWith('02')) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `02-${d.slice(2)}`;
    if (d.length <= 9) return `02-${d.slice(2, 5)}-${d.slice(5)}`;
    return `02-${d.slice(2, 6)}-${d.slice(6)}`;
  }

  // 010, 011 등 3자리 국번
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

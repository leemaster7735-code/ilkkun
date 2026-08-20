/**
 * @ilkkun/api — 공용 포맷터 함수
 * 
 * 모바일·관리자가 공유하는 포맷팅 로직
 * 중복 제거 & 일관성 보장
 */

/**
 * 전화번호 포맷팅
 * 입력: "01012345678" → 출력: "010-1234-5678"
 * 입력: "0212345678" → 출력: "02-123-4567"
 * 입력: "03112345678" → 출력: "031-1234-5678"
 */
export function formatPhoneNumber(value: string): string {
  if (!value) return '';
  
  // 숫자만 추출
  const cleaned = value.replace(/\D/g, '');
  if (!cleaned) return value;

  // 010, 011, 016, 017, 018, 019 등 휴대폰 (11자)
  if (/^01[0-9]/.test(cleaned)) {
    if (cleaned.length === 10) {
      return cleaned.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
    }
    if (cleaned.length === 11) {
      return cleaned.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
    }
  }
  
  // 02 (서울) - 10자
  if (cleaned.startsWith('02')) {
    if (cleaned.length <= 2) return cleaned;
    if (cleaned.length <= 5) return `${cleaned.slice(0, 2)}-${cleaned.slice(2)}`;
    if (cleaned.length <= 9) return `${cleaned.slice(0, 2)}-${cleaned.slice(2, 5)}-${cleaned.slice(5)}`;
    return `${cleaned.slice(0, 2)}-${cleaned.slice(2, 6)}-${cleaned.slice(6, 10)}`;
  }

  // 031, 032, 033 등 지역번호 (3자)
  if (/^0[2-9][0-9]/.test(cleaned)) {
    const areaCode = cleaned.slice(0, 3);
    const remaining = cleaned.slice(3);
    
    if (remaining.length <= 3) return `${areaCode}-${remaining}`;
    if (remaining.length <= 7) return `${areaCode}-${remaining.slice(0, 3)}-${remaining.slice(3)}`;
    return `${areaCode}-${remaining.slice(0, 4)}-${remaining.slice(4, 8)}`;
  }

  // 기타 길이는 일반 포맷팅
  if (cleaned.length <= 3) return cleaned;
  if (cleaned.length <= 7) return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 7)}-${cleaned.slice(7, 11)}`;
}

/**
 * 통화 포맷팅 (원)
 * 입력: 1000000
 * 출력: "1,000,000원"
 */
export function formatCurrency(value: number | string, currency = '원'): string {
  if (value === null || value === undefined || value === '') return '';
  
  const num = typeof value === 'string' ? parseInt(value, 10) : value;
  if (isNaN(num)) return '';
  
  return `${num.toLocaleString('ko-KR')}${currency}`;
}

/**
 * 한국식 날짜 포맷팅
 * 입력: "2024-01-15" 또는 Date 객체
 * 출력: "2024년 1월 15일" 또는 "1월 15일"
 */
export function formatDateKorean(
  date: string | Date | number,
  options: { year?: boolean; weekday?: boolean } = { year: true }
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : new Date(date);
  
  if (isNaN(dateObj.getTime())) return '';

  const formatter = new Intl.DateTimeFormat('ko-KR', {
    year: options.year ? 'numeric' : undefined,
    month: 'long',
    day: 'numeric',
    ...(options.weekday && { weekday: 'long' }),
  });

  return formatter.format(dateObj);
}

/**
 * 시간 포맷팅
 * 입력: "14:30", Date 또는 시간(분)
 * 출력: "오후 2:30" 또는 "14:30"
 */
export function formatTime(
  time: string | Date | number,
  format: 'HH:mm' | 'h:mm A' = 'HH:mm'
): string {
  let date: Date;

  if (typeof time === 'string') {
    const [hours, minutes] = time.split(':').map(Number);
    date = new Date();
    date.setHours(hours, minutes, 0);
  } else if (typeof time === 'number') {
    date = new Date(time);
  } else {
    date = time;
  }

  if (isNaN(date.getTime())) return '';

  if (format === 'HH:mm') {
    return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  return date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', hour12: true });
}

/**
 * 상대 시간 포맷팅 (예: "2시간 전", "방금 전")
 */
export function formatRelativeTime(date: string | Date | number): string {
  const now = new Date();
  const targetDate = typeof date === 'string' ? new Date(date) : new Date(date);

  if (isNaN(targetDate.getTime())) return '';

  const diffMs = now.getTime() - targetDate.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;
  if (diffHour < 24) return `${diffHour}시간 전`;
  if (diffDay < 7) return `${diffDay}일 전`;
  
  return formatDateKorean(targetDate);
}

/**
 * 파일 크기 포맷팅
 * 입력: 1024000
 * 출력: "1MB"
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0B';
  
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + units[i];
}

/**
 * 백분율 포맷팅
 * 입력: 0.855, 정밀도 1
 * 출력: "85.5%"
 */
export function formatPercent(value: number, precision = 0): string {
  if (typeof value !== 'number' || isNaN(value)) return '';
  
  return (value * 100).toFixed(precision) + '%';
}

/**
 * 숫자만 추출
 */
export function extractNumbers(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * 이메일 마스킹
 * 입력: "user@example.com"
 * 출력: "us**@example.com"
 */
export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return email;
  
  const [localPart, domain] = email.split('@');
  const masked = localPart.substring(0, 2) + '*'.repeat(Math.max(1, localPart.length - 2));
  
  return `${masked}@${domain}`;
}

/**
 * 이름 마스킹
 * 입력: "김철수"
 * 출력: "김*수"
 */
export function maskName(name: string): string {
  if (!name || name.length < 2) return name;
  
  if (name.length === 2) {
    return name[0] + '*';
  }
  
  return name[0] + '*'.repeat(name.length - 2) + name[name.length - 1];
}

/**
 * 문자열 자르기 (말줄임)
 * 입력: "Very long text", 10
 * 출력: "Very long ..."
 */
export function truncate(text: string, maxLength: number, suffix = '...'): string {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength) + suffix;
}

/**
 * camelCase를 한글 설명으로
 * 입력: "phoneNumber"
 * 출력: "전화번호"
 */
export function camelCaseToKorean(camelCase: string): string {
  const labelMap: Record<string, string> = {
    phoneNumber: '전화번호',
    businessPhone: '사업장 전화',
    email: '이메일',
    businessName: '사업장 명',
    bizNumber: '사업자등록번호',
    address: '주소',
    detailAddress: '상세주소',
    name: '이름',
    gender: '성별',
    birthDate: '생년월일',
    createdAt: '생성일',
    updatedAt: '수정일',
  };

  return labelMap[camelCase] || camelCase;
}

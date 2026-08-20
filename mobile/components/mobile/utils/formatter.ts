/**
 * 🔄 공용 포맷터 재사용
 * 
 * 🚨 중복 코드 제거: 단일 진실 공급원 (@ilkkun/api)
 * 추가 함수들은 여기 유지 (모바일 전용)
 */
export {
  formatPhoneNumber,
  formatCurrency,
} from "@ilkkun/api";

/**
 * 근무기간 표시용: 등록 문자열의 `출근 …` 절 제거(출근일자 행·매칭 화면과 중복 방지).
 * 참고: `출근\b`는 JS에서 한글 뒤 단어경계가 기대대로 동작하지 않아 쉼표/`출근` 패턴만 사용합니다.
 */
export function workPeriodDisplayOnly(period: string): string {
  if (!period) return '';
  return period
    .replace(/[,，]\s*출근[\s\S]*$/iu, '')
    .replace(/\s*[\(（]\s*출근[\s\S]*$/iu, '')
    .replace(/\s+출근[\s\S]*$/iu, '')
    .trim();
}

/**
 * 문자열 내 YYYY-MM-DD를 `YYYY년 M월 D일`로 치환 (콤마 없음, 예: 2024년 3월 28일)
 */
export function formatPeriodKoreanCommaDates(period: string): string {
  if (!period) return period;
  return period.replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, ys, ms, ds) => {
    const mi = Number(ms);
    const di = Number(ds);
    if (!mi || !di) return `${ys}-${ms}-${ds}`;
    return `${ys}년 ${mi}월 ${di}일`;
  });
}

/** 목록 카드용: 저장한 근무기간 문자열만(출근 절 제거). 날짜/문구는 입력값 그대로 표시. */
export function formatWorkPeriodCardLine(periodStr: string): string {
  if (!periodStr) return '';
  const workRaw = workPeriodDisplayOnly(periodStr);
  return workRaw
    .replace(/[,，]\s*출근[\s\S]*$/u, '')
    .replace(/\s*[\(（]\s*출근[\s\S]*$/u, '')
    .replace(/\s+출근[\s\S]*$/u, '')
    .trim();
}

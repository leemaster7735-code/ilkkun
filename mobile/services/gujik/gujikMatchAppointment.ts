/** 구직 매칭 — 면접·출근 일정·리뷰 기간 */

export type GujikMatchAppointmentFields = {
  matchAppointmentDate?: string;
  matchAppointmentWeekday?: string;
  matchAppointmentAmPm?: string;
  matchAppointmentTime?: string;
  matchAppointmentAt?: string;
};

const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function weekdayLabelFromYmd(ymd: string): string {
  const m = String(ymd || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return '';
  return WEEKDAY_KO[d.getDay()] ?? '';
}

export function buildMatchAppointmentIso(
  dateYmd: string,
  amPm: string,
  timeHm: string,
): string | null {
  const dm = String(dateYmd || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const tm = String(timeHm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!dm || !tm) return null;
  let hour = Number(tm[1]);
  const minute = Number(tm[2]);
  const ap = String(amPm || '').trim();
  if (ap === '오후' && hour < 12) hour += 12;
  if (ap === '오전' && hour === 12) hour = 0;
  const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), hour, minute, 0, 0);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function readMatchAppointmentAt(row: Record<string, unknown> | null | undefined): number {
  if (!row) return 0;
  const direct = Date.parse(String(row.matchAppointmentAt || ''));
  if (Number.isFinite(direct)) return direct;
  const built = buildMatchAppointmentIso(
    String(row.matchAppointmentDate || ''),
    String(row.matchAppointmentAmPm || ''),
    String(row.matchAppointmentTime || ''),
  );
  if (!built) return 0;
  const ms = Date.parse(built);
  return Number.isFinite(ms) ? ms : 0;
}

export function formatGujikAppointmentCountdown(remainSec: number): string {
  if (remainSec <= 0) return '00:00:00';
  const days = Math.floor(remainSec / 86400);
  const h = Math.floor((remainSec % 86400) / 3600);
  const m = Math.floor((remainSec % 3600) / 60);
  const s = remainSec % 60;
  if (days > 0) {
    return `${days}일${h}시:${String(m).padStart(2, '0')}분${String(s).padStart(2, '0')}초`;
  }
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatMatchAppointmentDisplay(row: Record<string, unknown> | null | undefined): string {
  if (!row) return '';
  const date = String(row.matchAppointmentDate || '').trim();
  const weekday = String(row.matchAppointmentWeekday || weekdayLabelFromYmd(date)).trim();
  const amPm = String(row.matchAppointmentAmPm || '').trim();
  const time = String(row.matchAppointmentTime || '').trim();
  if (!date) return '';
  const parts = [date];
  if (weekday) parts.push(`(${weekday})`);
  if (amPm || time) parts.push([amPm, time].filter(Boolean).join(' '));
  return parts.join(' ');
}

export const GUJIK_MATCH_REVIEW_WINDOW_DAYS = 20;
export const GUJIK_MATCH_REVIEW_WINDOW_MS = GUJIK_MATCH_REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export function isGujikMatchAppointmentPassed(
  row: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): boolean {
  const at = readMatchAppointmentAt(row);
  return at > 0 && nowMs >= at;
}

export function isGujikMatchReviewWindowOpen(
  row: Record<string, unknown> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!row || !(row as { reviewEligible?: boolean }).reviewEligible) return false;
  const at = readMatchAppointmentAt(row);
  if (at <= 0) return false;
  if (nowMs < at) return false;
  return nowMs < at + GUJIK_MATCH_REVIEW_WINDOW_MS;
}

export function gujikMatchReviewWindowEndsAt(row: Record<string, unknown> | null | undefined): number {
  const at = readMatchAppointmentAt(row);
  if (at <= 0) return 0;
  return at + GUJIK_MATCH_REVIEW_WINDOW_MS;
}

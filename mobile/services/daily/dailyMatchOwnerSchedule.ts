/**
 * 일당 V2 — 등록자 면접·출근 일정 POST /api/daily/matches/owner-schedule
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './dailyListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './dailyRepoAccess';
import { DAILY_MH_PAGE_TITLE } from './dailyUiCanonical';
import { dispatchDailyMhSync } from './dailyMhSyncEvents';
import {
  buildMatchAppointmentIso,
  weekdayLabelFromYmd,
  type DailyMatchAppointmentFields,
} from './dailyMatchAppointment';

export type DailyMatchOwnerSchedulePayload = DailyMatchAppointmentFields & {
  matchHistoryId: string;
};

export type DailyMatchOwnerScheduleResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyScheduled?: boolean;
};

export function buildDailyMatchOwnerSchedulePayload(
  matchHistoryRow: Record<string, unknown>,
  schedule: DailyMatchAppointmentFields,
): DailyMatchOwnerSchedulePayload | null {
  const mhId = String(getItemId(matchHistoryRow) || '').trim();
  if (!mhId) return null;
  const date = String(schedule.matchAppointmentDate || '').trim();
  const amPm = String(schedule.matchAppointmentAmPm || '').trim();
  const time = String(schedule.matchAppointmentTime || '').trim();
  const appointmentAt =
    String(schedule.matchAppointmentAt || '').trim() ||
    buildMatchAppointmentIso(date, amPm, time) ||
    '';
  const weekday =
    String(schedule.matchAppointmentWeekday || '').trim() || weekdayLabelFromYmd(date);
  return {
    matchHistoryId: mhId,
    matchAppointmentDate: date,
    matchAppointmentWeekday: weekday,
    matchAppointmentAmPm: amPm,
    matchAppointmentTime: time,
    matchAppointmentAt: appointmentAt,
  };
}

export async function syncDailyMatchOwnerScheduleToServer(
  payload: DailyMatchOwnerSchedulePayload,
): Promise<DailyMatchOwnerScheduleResponse | null> {
  const mhId = String(payload.matchHistoryId || '').trim();
  if (!mhId) return null;
  try {
    const raw = await httpClient(ENDPOINTS.DAILY_WAGE.MATCH_OWNER_SCHEDULE, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('일당');
    safeNotifyJobsListRefresh(DAILY_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('일당', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as DailyMatchOwnerScheduleResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchDailyMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncDailyMatchOwnerScheduleToServer]', e);
    return null;
  }
}

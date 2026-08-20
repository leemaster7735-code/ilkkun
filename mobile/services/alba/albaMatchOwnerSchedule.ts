/**
 * 아르바이트 V2 — 등록자 면접·출근 일정 POST /api/alba/matches/owner-schedule
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './albaListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './albaRepoAccess';
import { ALBA_MH_PAGE_TITLE } from './albaUiCanonical';
import { dispatchAlbaMhSync } from './albaMhSyncEvents';
import {
  buildMatchAppointmentIso,
  weekdayLabelFromYmd,
  type AlbaMatchAppointmentFields,
} from './albaMatchAppointment';

export type AlbaMatchOwnerSchedulePayload = AlbaMatchAppointmentFields & {
  matchHistoryId: string;
};

export type AlbaMatchOwnerScheduleResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyScheduled?: boolean;
};

export function buildAlbaMatchOwnerSchedulePayload(
  matchHistoryRow: Record<string, unknown>,
  schedule: AlbaMatchAppointmentFields,
): AlbaMatchOwnerSchedulePayload | null {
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

export async function syncAlbaMatchOwnerScheduleToServer(
  payload: AlbaMatchOwnerSchedulePayload,
): Promise<AlbaMatchOwnerScheduleResponse | null> {
  const mhId = String(payload.matchHistoryId || '').trim();
  if (!mhId) return null;
  try {
    const raw = await httpClient(ENDPOINTS.ALBA.MATCH_OWNER_SCHEDULE, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('아르바이트');
    safeNotifyJobsListRefresh(ALBA_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('아르바이트', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as AlbaMatchOwnerScheduleResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchAlbaMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncAlbaMatchOwnerScheduleToServer]', e);
    return null;
  }
}

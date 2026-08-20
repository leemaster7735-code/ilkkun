/**
 * 구직 V2 — 등록자 면접·출근 일정 POST /api/gujik/matches/owner-schedule
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './gujikListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './gujikRepoAccess';
import { SEEKER_MH_PAGE_TITLE } from './gujikUiCanonical';
import { dispatchGujikMhSync } from './gujikMhSyncEvents';
import {
  buildMatchAppointmentIso,
  weekdayLabelFromYmd,
  type GujikMatchAppointmentFields,
} from './gujikMatchAppointment';

export type GujikMatchOwnerSchedulePayload = GujikMatchAppointmentFields & {
  matchHistoryId: string;
};

export type GujikMatchOwnerScheduleResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyScheduled?: boolean;
};

export function buildGujikMatchOwnerSchedulePayload(
  matchHistoryRow: Record<string, unknown>,
  schedule: GujikMatchAppointmentFields,
): GujikMatchOwnerSchedulePayload | null {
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

export async function syncGujikMatchOwnerScheduleToServer(
  payload: GujikMatchOwnerSchedulePayload,
): Promise<GujikMatchOwnerScheduleResponse | null> {
  const mhId = String(payload.matchHistoryId || '').trim();
  if (!mhId) return null;
  try {
    const raw = await httpClient(ENDPOINTS.GUJIK.MATCH_OWNER_SCHEDULE, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('구직');
    safeNotifyJobsListRefresh(SEEKER_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('구직', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as GujikMatchOwnerScheduleResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchGujikMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncGujikMatchOwnerScheduleToServer]', e);
    return null;
  }
}

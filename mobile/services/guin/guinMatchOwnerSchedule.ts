/**
 * 구인 V2 — 등록자 면접·출근 일정(매칭확정 1단계) POST /api/guin/matches/owner-schedule
 */
import { httpClient } from '../api/httpClient';
import { ENDPOINTS } from '../api/endpoints';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import { safeNotifyJobsListRefresh } from './guinListRefresh';
import {
  invalidateJobsListLiveCache,
  invalidateJobsMatchHistoryLiveCache,
} from './guinRepoAccess';
import { GUIN_MH_PAGE_TITLE } from './guinUiCanonical';
import { dispatchGuinMhSync } from './guinMhSyncEvents';
import {
  buildMatchAppointmentIso,
  weekdayLabelFromYmd,
  type GuinMatchAppointmentFields,
} from './guinMatchAppointment';

export type GuinMatchOwnerSchedulePayload = GuinMatchAppointmentFields & {
  matchHistoryId: string;
};

export type GuinMatchOwnerScheduleResponse = {
  ok?: boolean;
  matchHistory?: Record<string, unknown>;
  ownerMatchHistory?: Record<string, unknown>;
  alreadyScheduled?: boolean;
};

export function buildGuinMatchOwnerSchedulePayload(
  matchHistoryRow: Record<string, unknown>,
  schedule: GuinMatchAppointmentFields,
): GuinMatchOwnerSchedulePayload | null {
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

export async function syncGuinMatchOwnerScheduleToServer(
  payload: GuinMatchOwnerSchedulePayload,
): Promise<GuinMatchOwnerScheduleResponse | null> {
  const mhId = String(payload.matchHistoryId || '').trim();
  if (!mhId) return null;
  try {
    const raw = await httpClient(ENDPOINTS.GUIN.MATCH_OWNER_SCHEDULE, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    invalidateJobsMatchHistoryLiveCache();
    invalidateJobsListLiveCache('구인');
    safeNotifyJobsListRefresh(GUIN_MH_PAGE_TITLE, { immediate: true });
    safeNotifyJobsListRefresh('구인', { immediate: true });
    const parsed =
      raw && typeof raw === 'object' ? (raw as GuinMatchOwnerScheduleResponse) : { ok: true };
    if (parsed?.ok !== false && parsed.matchHistory) {
      dispatchGuinMhSync({
        matchHistoryId: mhId,
        matchHistory: parsed.matchHistory,
        ...(parsed.ownerMatchHistory ? { ownerMatchHistory: parsed.ownerMatchHistory } : {}),
      });
    }
    return parsed;
  } catch (e) {
    console.error('[syncGuinMatchOwnerScheduleToServer]', e);
    return null;
  }
}

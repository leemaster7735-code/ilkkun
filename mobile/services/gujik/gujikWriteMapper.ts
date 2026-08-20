import { createMenuWriteMapper } from '../menuIsolation/createMenuWriteMapper';

/** 구직 시커 전용 — 고용형태·출근일을 비운다. 타 메뉴 스키마 금지. */
function gujikExtraFields(data: Record<string, unknown>): Record<string, unknown> {
  return {
    employmentType: null,
    commuteNegotiable: null,
    commuteStartDate: null,
    commuteEndDate: null,
    nationality: data.nationality,
    period: data.period,
    workTime: data.workTime,
    holiday: data.holiday,
    interviewStartDate: data.interviewStartDate,
    interviewEndDate: data.interviewEndDate,
    interviewTime: data.interviewTime,
    interviewHireAfter: data.interviewHireAfter,
    postingScheduleType: data.postingScheduleType,
    adStartDate: data.adStartDate,
    adEndDate: data.adEndDate,
  };
}

export const { mapFrontendToBackend } = createMenuWriteMapper({
  pageLabel: '구직',
  categoryFallback: '구직',
  forceType: 'seeker',
  extraFields: gujikExtraFields,
});

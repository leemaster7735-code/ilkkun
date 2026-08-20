import { createMenuWriteMapper } from '../menuIsolation/createMenuWriteMapper';

/** 구인 원글 전용 — 출근·면접·고용 필드만. 상품·부동산·심부름 스키마 금지. */
function guinExtraFields(data: Record<string, unknown>): Record<string, unknown> {
  return {
    employmentType: data.employmentType || '정규',
    insurance: data.insurance === true ? true : data.insurance === false ? false : undefined,
    severance: data.severance === true ? true : data.severance === false ? false : undefined,
    nationality: data.nationality,
    recruitTotal: data.recruitTotal ?? 1,
    recruitCurrent: data.recruitCurrent ?? 0,
    period: data.period,
    workTime: data.workTime,
    holiday: data.holiday,
    commuteImmediate: data.commuteImmediate,
    commuteNegotiable: data.commuteNegotiable,
    commuteStartDate: data.commuteStartDate,
    commuteEndDate: data.commuteEndDate,
    interviewStartDate: data.interviewStartDate,
    interviewEndDate: data.interviewEndDate,
    interviewTime: data.interviewTime,
    interviewHireAfter: data.interviewHireAfter,
    postingScheduleType: data.postingScheduleType,
    adStartDate: data.adStartDate,
    adEndDate: data.adEndDate,
    recruitWorkZonecode: data.recruitWorkZonecode,
    recruitWorkRoad: data.recruitWorkRoad,
    recruitWorkDetail: data.recruitWorkDetail,
  };
}

export const { mapFrontendToBackend } = createMenuWriteMapper({
  pageLabel: '구인',
  categoryFallback: '구인',
  forceType: 'posting',
  extraFields: guinExtraFields,
});

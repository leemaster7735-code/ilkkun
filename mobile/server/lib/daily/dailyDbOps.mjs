import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 일당 원글 — mobile_jobs_daily */
const api = createMenuOriginDbOps({
  label: 'dailyDbOps',
  preferredTable: 'mobile_jobs_daily',
  legacyTable: null,
  matchPreferredTable: 'mobile_jobs_daily_match',
  matchLegacyTable: null,
});

export const readDailyJobsList = api.readList;
export const getDailyJobById = api.getById;
export const insertDailyJob = api.insert;
export const updateDailyJob = api.update;
export const deleteDailyJob = api.remove;
export const getDailyMatchById = api.getMatchById;
export const deleteDailyMatch = api.removeMatch;
export const deleteDailyMatchesForOrigin = api.removeMatchesForOrigin;

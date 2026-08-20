import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 구직 원글 — mobile_jobs_gujik (레거시 mobile_jobs_search) */
const api = createMenuOriginDbOps({
  label: 'gujikDbOps',
  preferredTable: 'mobile_jobs_gujik',
  legacyTable: 'mobile_jobs_search',
  matchPreferredTable: 'mobile_jobs_gujik_match',
  matchLegacyTable: 'mobile_jobs_search_match',
});

export const readGujikJobsList = api.readList;
export const getGujikJobById = api.getById;
export const insertGujikJob = api.insert;
export const updateGujikJob = api.update;
export const deleteGujikJob = api.remove;
export const getGujikMatchById = api.getMatchById;
export const deleteGujikMatch = api.removeMatch;
export const deleteGujikMatchesForOrigin = api.removeMatchesForOrigin;

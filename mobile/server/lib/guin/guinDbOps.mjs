import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 구인 원글 — mobile_jobs_guin (레거시 mobile_jobs_recruit) */
const api = createMenuOriginDbOps({
  label: 'guinDbOps',
  preferredTable: 'mobile_jobs_guin',
  legacyTable: 'mobile_jobs_recruit',
  matchPreferredTable: 'mobile_jobs_guin_match',
  matchLegacyTable: 'mobile_jobs_recruit_match',
});

export const readGuinJobsList = api.readList;
export const getGuinJobById = api.getById;
export const insertGuinJob = api.insert;
export const updateGuinJob = api.update;
export const deleteGuinJob = api.remove;
export const getGuinMatchById = api.getMatchById;
export const deleteGuinMatch = api.removeMatch;
export const deleteGuinMatchesForOrigin = api.removeMatchesForOrigin;

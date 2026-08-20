import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 아르바이트 원글 — mobile_jobs_alba */
const api = createMenuOriginDbOps({
  label: 'albaDbOps',
  preferredTable: 'mobile_jobs_alba',
  legacyTable: null,
  matchPreferredTable: 'mobile_jobs_alba_match',
  matchLegacyTable: null,
});

export const readAlbaJobsList = api.readList;
export const getAlbaJobById = api.getById;
export const insertAlbaJob = api.insert;
export const updateAlbaJob = api.update;
export const deleteAlbaJob = api.remove;
export const getAlbaMatchById = api.getMatchById;
export const deleteAlbaMatch = api.removeMatch;
export const deleteAlbaMatchesForOrigin = api.removeMatchesForOrigin;

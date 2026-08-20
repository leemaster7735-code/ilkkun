import { createMenuOriginDbOps } from '../createMenuOriginDbOps.mjs';

/** 심부름 원글 — mobile_jobs_errand */
const api = createMenuOriginDbOps({
  label: 'errandOriginDbOps',
  preferredTable: 'mobile_jobs_errand',
  legacyTable: null,
  matchPreferredTable: 'mobile_jobs_errand_match',
  matchLegacyTable: null,
});

export const readErrandJobsList = api.readList;
export const getErrandJobById = api.getById;
export const insertErrandJob = api.insert;
export const updateErrandJob = api.update;
export const deleteErrandJob = api.remove;
export const getErrandMatchById = api.getMatchById;
export const deleteErrandMatch = api.removeMatch;
export const deleteErrandMatchesForOrigin = api.removeMatchesForOrigin;

import { applyErrandMatchHistoryEpochFields } from '@ilkkun/errand-rules';
import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';
import { resolveErrandListingAddress } from './errandListingDisplay';

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '심부름',
  resolveAddress: resolveErrandListingAddress,
  afterMap: (merged) => {
    applyErrandMatchHistoryEpochFields(merged);
  },
});

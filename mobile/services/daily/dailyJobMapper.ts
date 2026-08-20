import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';
import { resolveDailyListingAddress } from './dailyListingAddresses';
import { resolveDailyRegistrantListingImage } from './dailyRegistrantListingImage';

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '일당',
  resolveAddress: resolveDailyListingAddress,
  resolveRegistrantImage: resolveDailyRegistrantListingImage,
});

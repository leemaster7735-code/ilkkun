import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';
import { resolveAlbaListingAddress } from './albaListingAddresses';
import { resolveAlbaRegistrantListingImage } from './albaRegistrantListingImage';

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '아르바이트',
  resolveAddress: resolveAlbaListingAddress,
  resolveRegistrantImage: resolveAlbaRegistrantListingImage,
});

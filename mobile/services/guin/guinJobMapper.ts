import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';
import { resolveGuinListingAddress } from './guinListingAddresses';
import { resolveGuinRegistrantListingImage } from './guinRegistrantListingImage';

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '구인',
  resolveAddress: resolveGuinListingAddress,
  resolveRegistrantImage: resolveGuinRegistrantListingImage,
});

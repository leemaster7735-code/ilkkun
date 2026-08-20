import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';
import { resolveGujikListingAddress } from './gujikListingAddresses';
import { resolveGujikRegistrantListingImage } from './gujikRegistrantListingImage';

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '구직',
  resolveAddress: resolveGujikListingAddress,
  resolveRegistrantImage: resolveGujikRegistrantListingImage,
});

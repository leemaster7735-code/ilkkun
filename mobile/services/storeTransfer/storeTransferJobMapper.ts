import { createMenuJobMapper } from '../menuIsolation/createMenuJobMapper';
import {
  resolveStorePropertyListingImage,
  resolveStorePropertyListingMapAddress,
} from '../../components/mobile/common/storePropertyListingDisplay';

export const { mapBackendToFrontend, mapApiRowForMatchHistoryList } = createMenuJobMapper({
  pageLabel: '부동산',
  resolveAddress: resolveStorePropertyListingMapAddress,
  resolveRegistrantImage: resolveStorePropertyListingImage,
});

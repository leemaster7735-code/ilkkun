/** 아르바이트 전용 — pending 목록 */
import { createMenuPendingListings } from '../menuIsolation/createMenuPendingListings';

const api = createMenuPendingListings('alba');

export const savePendingLocalListing = api.savePendingLocalListing;
export const removePendingLocalListing = api.removePendingLocalListing;
export const prunePendingLocalListingsPresentOnServer =
  api.prunePendingLocalListingsPresentOnServer;
export const loadPendingLocalListingsForMerge = api.loadPendingLocalListingsForMerge;

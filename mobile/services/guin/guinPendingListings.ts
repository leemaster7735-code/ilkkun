/** 구인 전용 — 등록 직후 pending 목록 (sessionStorage 키 분리) */
import { createMenuPendingListings } from '../menuIsolation/createMenuPendingListings';

const api = createMenuPendingListings('guin');

export const savePendingLocalListing = api.savePendingLocalListing;
export const removePendingLocalListing = api.removePendingLocalListing;
export const prunePendingLocalListingsPresentOnServer =
  api.prunePendingLocalListingsPresentOnServer;
export const loadPendingLocalListingsForMerge = api.loadPendingLocalListingsForMerge;

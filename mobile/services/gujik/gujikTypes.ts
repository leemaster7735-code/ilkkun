/** 구직 V2 — API·UI 계약 (매칭내역은 기존 `matchHistoryRules` 유지) */

export {
  GUJIK_STATUS,
  gujikListingFromApi,
  gujikMatchFromApi,
} from './gujikDomain';

export type GujikPostingRow = Record<string, unknown> & {
  id: string | number;
  type?: 'seeker';
  name?: string;
  category?: string;
  address?: string;
  recruitWorkZonecode?: string;
  recruitWorkRoad?: string;
  recruitWorkDetail?: string;
  listingReceiptNo?: string;
  status?: string;
  recruitTotal?: number;
  recruitCurrent?: number;
  authorUserId?: string;
  userId?: string;
};

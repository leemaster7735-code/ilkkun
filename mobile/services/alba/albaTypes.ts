/** 아르바이트 V2 — API·UI 계약 (매칭내역은 기존 `matchHistoryRules` 유지) */

export {
  ALBA_STATUS,
  albaListingFromApi,
  albaMatchFromApi,
} from './albaDomain';

export type AlbaPostingRow = Record<string, unknown> & {
  id: string | number;
  type?: 'posting' | 'seeker';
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

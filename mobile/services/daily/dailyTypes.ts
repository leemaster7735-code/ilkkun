/** 일당 V2 — API·UI 계약 (매칭내역은 기존 `matchHistoryRules` 유지) */

export {
  DAILY_STATUS,
  dailyListingFromApi,
  dailyMatchFromApi,
} from './dailyDomain';

export type DailyPostingRow = Record<string, unknown> & {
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

export type DailyWagePostingRow = DailyPostingRow;

/** 구인 V2 — API·UI 계약 (매칭내역은 기존 `matchHistoryRules` 유지) */

export type GuinPostingRow = Record<string, unknown> & {
  id: string | number;
  type?: 'posting';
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

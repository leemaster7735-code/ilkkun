import { getListPagePersistenceLabel } from '../storage/listPageScope';
import { menuScopedLocalKey } from '../storage/menuScopedStorage';

/** 로컬에만 보관: 내가 마지막으로 제출한 입찰가(숫자만). 서버 동기화 없음. 현재 목록 페이지 라벨이 있으면 키를 분리합니다. */

function keyFor(listingId: string | number, userName: string) {
  const u = String(userName || '')
    .trim()
    .replace(/\s+/g, ' ');
  const page = getListPagePersistenceLabel();
  if (page) {
    return menuScopedLocalKey(page, `auction_bid:${String(listingId)}:${encodeURIComponent(u).slice(0, 48)}`);
  }
  return `ilkkun_auction_my_bid:${String(listingId)}:${u}`;
}

export function readMyAuctionBid(listingId: string | number, userName: string): string | null {
  try {
    return localStorage.getItem(keyFor(listingId, userName));
  } catch {
    return null;
  }
}

export function writeMyAuctionBid(listingId: string | number, userName: string, digits: string) {
  try {
    const d = String(digits || '').replace(/\D/g, '');
    if (!d) return;
    localStorage.setItem(keyFor(listingId, userName), d);
  } catch {
    /* ignore */
  }
}

export function clearMyAuctionBid(listingId: string | number, userName: string) {
  try {
    localStorage.removeItem(keyFor(listingId, userName));
  } catch {
    /* ignore */
  }
}

/** 현재가가 내 입찰가보다 크면(더 높은 금액으로 다른 참여자가 입찰한 경우) 참여 해제 가능 */
export function canWithdrawAuctionParticipation(
  listingId: string | number,
  userName: string,
  currentPriceDigits: string,
): boolean {
  const my = readMyAuctionBid(listingId, userName);
  if (!my) return false;
  const myN = Number(my) || 0;
  const curN = Number(String(currentPriceDigits || '').replace(/\D/g, '')) || 0;
  return myN > 0 && curN > myN;
}

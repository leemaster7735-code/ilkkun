/**
 * pageTitle → 메뉴 ChatStore (MenuPageChatTab 등).
 */
import * as guinChat from '../guin/guinChatStore';
import * as gujikChat from '../gujik/gujikChatStore';
import * as dailyChat from '../daily/dailyChatStore';
import * as albaChat from '../alba/albaChatStore';
import * as errandChat from '../errand/errandChatStore';
import * as auctionChat from '../auction/auctionChatStore';
import * as storeChat from '../storeTransfer/storeTransferChatStore';

export type MenuChatStoreModule = typeof guinChat;

export function resolveMenuChatStoreForPage(pageTitle: string): MenuChatStoreModule {
  const t = String(pageTitle || '').trim();
  if (t.includes('심부름')) return errandChat as MenuChatStoreModule;
  if (t.includes('부동산') || t.includes('양도') || t.includes('임대') || t.includes('점포') || t.includes('상가'))
    return storeChat as MenuChatStoreModule;
  if (t.includes('경매') || t.includes('폐업')) return auctionChat as MenuChatStoreModule;
  if (t === '구직' || t.includes('구직')) return gujikChat as MenuChatStoreModule;
  if (t === '일당' || t.includes('일당')) return dailyChat as MenuChatStoreModule;
  if (t === '아르바이트' || t.includes('아르바이트')) return albaChat as MenuChatStoreModule;
  if (t === '구인' || t.includes('구인')) return guinChat as MenuChatStoreModule;
  return errandChat as MenuChatStoreModule;
}

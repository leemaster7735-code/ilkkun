import type { LucideIcon } from 'lucide-react';
import {
  Building2,
  ClipboardList,
  Gavel,
  Handshake,
  MessagesSquare,
} from 'lucide-react';
import type { MenuThreeTabId } from './menuThreeTabNav';
import { isClosureAuctionSubPageTitle } from '../../../utils/closureAuctionPage';

export type MenuThreeTabDef = {
  id: MenuThreeTabId;
  label: string;
  Icon: LucideIcon;
};

export function getMenuThreeTabDefs(pageTitle: string): MenuThreeTabDef[] {
  const t = String(pageTitle || '').trim();
  if (t.includes('부동산') || t.includes('양도') || t.includes('임대') || t.includes('점포') || t.includes('상가')) {
    return [
      { id: 'list', label: '부동산', Icon: Building2 },
      { id: 'match', label: '부동산진행', Icon: Handshake },
      { id: 'chat', label: '채팅', Icon: MessagesSquare },
    ];
  }
  if (isClosureAuctionSubPageTitle(t)) {
    return [
      { id: 'list', label: '상품판매', Icon: Gavel },
      { id: 'match', label: '판매진행', Icon: Handshake },
      { id: 'chat', label: '채팅', Icon: MessagesSquare },
    ];
  }
  if (t.includes('심부름') || t === '심부룸') {
    return [
      { id: 'list', label: '심부름', Icon: ClipboardList },
      { id: 'match', label: '심부름진행', Icon: Handshake },
      { id: 'chat', label: '채팅', Icon: MessagesSquare },
    ];
  }
  return [
    { id: 'list', label: t || '목록', Icon: ClipboardList },
    { id: 'match', label: '진행', Icon: Handshake },
    { id: 'chat', label: '채팅', Icon: MessagesSquare },
  ];
}

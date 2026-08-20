/**
 * 구직 페이지 상단 3탭 스위처 — 구직 / 구직매칭 / 채팅.
 */
import React from 'react';
import { ClipboardList, Handshake, MessagesSquare } from 'lucide-react';
import { MenuTabButton, MenuTitleBarShell } from '../mobile/common/MenuTitleBar';
import type { GujikTabId } from './gujikTabNav';

export type { GujikTabId };

export type GujikTabBarProps = {
  activeTab: GujikTabId;
  onChange: (tab: GujikTabId) => void;
  matchBadge?: number;
  chatBadge?: number;
  chatTabEnabled?: boolean;
};

const TABS: ReadonlyArray<{ id: GujikTabId; label: string; Icon: typeof ClipboardList }> = [
  { id: 'list', label: '구직', Icon: ClipboardList },
  { id: 'match', label: '구직매칭', Icon: Handshake },
  { id: 'chat', label: '채팅', Icon: MessagesSquare },
];

const GujikTabBar: React.FC<GujikTabBarProps> = ({
  activeTab,
  onChange,
  matchBadge,
  chatBadge,
  chatTabEnabled = true,
}) => {
  return (
    <MenuTitleBarShell>
      {TABS.map(({ id, label, Icon }) => (
        <MenuTabButton
          key={id}
          active={activeTab === id}
          label={label}
          Icon={Icon}
          onClick={() => onChange(id)}
          badge={id === 'match' ? matchBadge : id === 'chat' ? chatBadge : undefined}
          disabled={id === 'chat' && !chatTabEnabled}
        />
      ))}
    </MenuTitleBarShell>
  );
};

export default GujikTabBar;

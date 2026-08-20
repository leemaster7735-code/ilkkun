/**
 * 일당 페이지 상단 3탭 스위처 — 일당 / 일당매칭 / 채팅.
 */
import React from 'react';
import { ClipboardList, Handshake, MessagesSquare } from 'lucide-react';
import { MenuTabButton, MenuTitleBarShell } from '../mobile/common/MenuTitleBar';
import type { DailyTabId } from './dailyTabNav';

export type { DailyTabId };

export type DailyTabBarProps = {
  activeTab: DailyTabId;
  onChange: (tab: DailyTabId) => void;
  matchBadge?: number;
  chatBadge?: number;
  chatTabEnabled?: boolean;
};

const TABS: ReadonlyArray<{ id: DailyTabId; label: string; Icon: typeof ClipboardList }> = [
  { id: 'list', label: '일당', Icon: ClipboardList },
  { id: 'match', label: '일당매칭', Icon: Handshake },
  { id: 'chat', label: '채팅', Icon: MessagesSquare },
];

const DailyTabBar: React.FC<DailyTabBarProps> = ({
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

export default DailyTabBar;

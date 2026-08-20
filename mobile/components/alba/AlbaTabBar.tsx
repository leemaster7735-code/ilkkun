/**
 * 아르바이트 페이지 상단 3탭 스위처 — 아르바이트 / 아르바이트매칭 / 채팅.
 */
import React from 'react';
import { ClipboardList, Handshake, MessagesSquare } from 'lucide-react';
import { MenuTabButton, MenuTitleBarShell } from '../mobile/common/MenuTitleBar';
import type { AlbaTabId } from './albaTabNav';

export type { AlbaTabId };

export type AlbaTabBarProps = {
  activeTab: AlbaTabId;
  onChange: (tab: AlbaTabId) => void;
  matchBadge?: number;
  chatBadge?: number;
  chatTabEnabled?: boolean;
};

const TABS: ReadonlyArray<{ id: AlbaTabId; label: string; Icon: typeof ClipboardList }> = [
  { id: 'list', label: '아르바이트', Icon: ClipboardList },
  { id: 'match', label: '아르바이트매칭', Icon: Handshake },
  { id: 'chat', label: '채팅', Icon: MessagesSquare },
];

const AlbaTabBar: React.FC<AlbaTabBarProps> = ({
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

export default AlbaTabBar;

/**
 * 구인 페이지 상단 3탭 스위처 — 구인 / 구인매칭 / 채팅.
 */
import React from 'react';
import { ClipboardList, Handshake, MessagesSquare } from 'lucide-react';
import { MenuTabButton, MenuTitleBarShell } from '../mobile/common/MenuTitleBar';
import type { GuinTabId } from './guinTabNav';

export type { GuinTabId };

export type GuinTabBarProps = {
  activeTab: GuinTabId;
  onChange: (tab: GuinTabId) => void;
  matchBadge?: number;
  chatBadge?: number;
  /** false — 진행·매칭 없으면 채팅 탭 비활성(표시 유지) */
  chatTabEnabled?: boolean;
};

const TABS: ReadonlyArray<{ id: GuinTabId; label: string; Icon: typeof ClipboardList }> = [
  { id: 'list', label: '구인', Icon: ClipboardList },
  { id: 'match', label: '구인매칭', Icon: Handshake },
  { id: 'chat', label: '채팅', Icon: MessagesSquare },
];

const GuinTabBar: React.FC<GuinTabBarProps> = ({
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

export default GuinTabBar;

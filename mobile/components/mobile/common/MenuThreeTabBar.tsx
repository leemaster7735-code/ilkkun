import React from 'react';
import { MenuTabButton, MenuTitleBarShell } from './MenuTitleBar';
import type { MenuThreeTabDef } from './menuThreeTabPresets';
import type { MenuThreeTabId } from './menuThreeTabNav';

export type MenuThreeTabBarProps = {
  tabs: readonly MenuThreeTabDef[];
  activeTab: MenuThreeTabId;
  onChange: (tab: MenuThreeTabId) => void;
  matchBadge?: number;
  chatBadge?: number;
  chatTabEnabled?: boolean;
};

const MenuThreeTabBar: React.FC<MenuThreeTabBarProps> = ({
  tabs,
  activeTab,
  onChange,
  matchBadge,
  chatBadge,
  chatTabEnabled = true,
}) => {
  return (
    <MenuTitleBarShell>
      {tabs.map(({ id, label, Icon }) => (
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

export default MenuThreeTabBar;

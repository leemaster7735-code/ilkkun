import React, { useEffect } from 'react';
import { AppView, UserRole } from '../../types';
import CommunityView from './CommunityView';

export interface CommunityPageMainProps {
  setCurrentView: (v: AppView) => void;
  onMenuClick: (title: string) => void;
  userName: string;
  userLoginId?: string;
  userRole: UserRole | null;
  showMenu: boolean;
  toggleMenu: (open: boolean) => void;
}

/** 커뮤니티 메뉴 진입점 — CSS·API 는 community/ 전용만 사용 */
export default function CommunityPageMain(props: CommunityPageMainProps) {
  useEffect(() => {
    void import('../../styles/community.css');
  }, []);

  return (
    <div
      id="community-scope"
      data-community-menu="1"
      className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
    >
      <CommunityView {...props} />
    </div>
  );
}

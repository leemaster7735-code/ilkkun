import React, { Suspense, lazy } from 'react';
import type { GujikChatOpenPayload } from '../../services/gujik/gujikChatTypes';

const GujikChatWindow = lazy(() => import('./GujikChatWindow'));

export type GujikChatShellProps = {
  payload: GujikChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

/** 구직 채팅 — MatchChatFullscreenShell 대신 구인 전용 래퍼 */
export default function GujikChatShell({
  payload,
  onBack,
  backLabel = '목록',
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}: GujikChatShellProps) {
  return (
    <Suspense fallback={null}>
      <GujikChatWindow
        payload={payload}
        onBack={onBack}
        backLabel={backLabel}
        variant={variant}
        usePortal={usePortal}
        onMessageSent={onMessageSent}
      />
    </Suspense>
  );
}

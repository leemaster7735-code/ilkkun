import React, { Suspense, lazy } from 'react';
import type { DailyChatOpenPayload } from '../../services/daily/dailyChatTypes';

const DailyChatWindow = lazy(() => import('./DailyChatWindow'));

export type DailyChatShellProps = {
  payload: DailyChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

/** 일당 채팅 — MatchChatFullscreenShell 대신 구인 전용 래퍼 */
export default function DailyChatShell({
  payload,
  onBack,
  backLabel = '목록',
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}: DailyChatShellProps) {
  return (
    <Suspense fallback={null}>
      <DailyChatWindow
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

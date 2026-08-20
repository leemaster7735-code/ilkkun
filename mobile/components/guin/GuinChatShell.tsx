import React, { Suspense, lazy } from 'react';
import type { GuinChatOpenPayload } from '../../services/guin/guinChatTypes';

const GuinChatWindow = lazy(() => import('./GuinChatWindow'));

export type GuinChatShellProps = {
  payload: GuinChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

/** 구인 채팅 — MatchChatFullscreenShell 대신 구인 전용 래퍼 */
export default function GuinChatShell({
  payload,
  onBack,
  backLabel = '목록',
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}: GuinChatShellProps) {
  return (
    <Suspense fallback={null}>
      <GuinChatWindow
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

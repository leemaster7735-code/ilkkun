import React, { Suspense, lazy } from 'react';
import type { AlbaChatOpenPayload } from '../../services/alba/albaChatTypes';

const AlbaChatWindow = lazy(() => import('./AlbaChatWindow'));

export type AlbaChatShellProps = {
  payload: AlbaChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

/** 아르바이트 채팅 — MatchChatFullscreenShell 대신 구인 전용 래퍼 */
export default function AlbaChatShell({
  payload,
  onBack,
  backLabel = '목록',
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}: AlbaChatShellProps) {
  return (
    <Suspense fallback={null}>
      <AlbaChatWindow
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

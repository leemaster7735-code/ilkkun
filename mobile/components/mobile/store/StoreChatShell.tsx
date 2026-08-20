import React, { Suspense, lazy } from 'react';
import type { StoreTransferChatOpenPayload } from '../../../services/storeTransfer/storeTransferChatTypes';

const StoreChatWindow = lazy(() => import('./StoreChatWindow'));

export type StoreChatShellProps = {
  payload: StoreTransferChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

export default function StoreChatShell({
  payload,
  onBack,
  backLabel = '목록',
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}: StoreChatShellProps) {
  return (
    <Suspense fallback={null}>
      <StoreChatWindow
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

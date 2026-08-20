import React, { Suspense, lazy } from 'react';
import type { ErrandChatOpenPayload } from '../../../services/errand/errandChatTypes';

const ErrandChatWindow = lazy(() => import('./ErrandChatWindow'));

export type ErrandChatShellProps = {
  payload: ErrandChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

export default function ErrandChatShell({
  payload,
  onBack,
  backLabel = '목록',
  variant = 'overlay',
  usePortal = true,
  onMessageSent,
}: ErrandChatShellProps) {
  return (
    <Suspense fallback={null}>
      <ErrandChatWindow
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

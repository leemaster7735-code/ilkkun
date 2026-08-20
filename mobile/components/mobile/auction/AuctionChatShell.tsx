import React, { Suspense, lazy } from 'react';
import type { AuctionChatOpenPayload } from '../../../services/auction/auctionChatTypes';

const AuctionChatWindow = lazy(() => import('./AuctionChatWindow'));

export type AuctionChatShellProps = {
  payload: AuctionChatOpenPayload;
  onBack: () => void;
  backLabel?: string;
  variant?: 'overlay' | 'embedded';
  usePortal?: boolean;
  onMessageSent?: () => void;
};

export default function AuctionChatShell(props: AuctionChatShellProps) {
  return (
    <Suspense fallback={null}>
      <AuctionChatWindow {...props} />
    </Suspense>
  );
}

import { memo, useEffect, useSyncExternalStore } from 'react';
import { UserRole } from '../../../types';
import { useErrandAiHostDemand } from '../../../context/AppRealtimeDemandContext';
import {
  getErrandAiUiSnapshot,
  getErrandAiUiServerSnapshot,
  subscribeErrandAiRuntimeUi,
} from '../../../services/errand/errandAiAutoDispatchRuntime';
import ErrandAiAutoDispatchHost from './ErrandAiAutoDispatchHost';
import ErrandAiProposalOverlay from './ErrandAiProposalOverlay';

export type ErrandAiDispatchHostGateProps = {
  isAuthenticated: boolean;
  userName: string;
  authUserId?: string;
  userRole: UserRole;
  onOpenProgress: () => void;
};

/**
 * AI 세션 ON 또는 제안 표시 중 Host·Overlay 마운트 — runtime 구독으로 ON 직후·타 메뉴에서도 전면 표시.
 */
export default memo(function ErrandAiDispatchHostGate({
  isAuthenticated,
  userName,
  authUserId,
  userRole,
  onOpenProgress,
}: ErrandAiDispatchHostGateProps) {
  const demand = useErrandAiHostDemand();
  const proposalJobId = useSyncExternalStore(
    subscribeErrandAiRuntimeUi,
    () => getErrandAiUiSnapshot().proposalJobId,
    () => getErrandAiUiServerSnapshot().proposalJobId,
  );
  const mountShell = demand || Boolean(proposalJobId);

  useEffect(() => {
    if (!demand) return;
    /** offer 수신 시 Suspense fallback 깜박임 방지 — 청크만 미리 로드 */
    void import('./modals/ErrandAiProposalModal');
  }, [demand]);

  if (!isAuthenticated || !mountShell) return null;

  return (
    <>
      {demand ? <ErrandAiAutoDispatchHost userName={userName} authUserId={authUserId} /> : null}
      <ErrandAiProposalOverlay
        userName={userName}
        userRole={userRole}
        authUserId={authUserId}
        onOpenProgress={onOpenProgress}
      />
    </>
  );
});

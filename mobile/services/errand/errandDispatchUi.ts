import type { ErrandDispatchStatus } from '../../components/mobile/errand/ui/ErrandListingCard';
import type { ErrandDispatchSnapshot } from './errandDispatchApi';

export type ErrandDispatchListView = {
  dispatchStatus?: ErrandDispatchStatus;
  candidateCount: number;
  acceptedDriverLoginId: string | null;
  runStatus: string | null;
  /** 목록 상태 칩 보조 문구 (예: 배차3) */
  dispatchBadge: string | null;
};

export function deriveErrandDispatchListView(
  snapshot: ErrandDispatchSnapshot | null | undefined,
): ErrandDispatchListView {
  if (!snapshot?.run) {
    return {
      candidateCount: 0,
      acceptedDriverLoginId: null,
      runStatus: null,
      dispatchBadge: null,
    };
  }

  const run = snapshot.run;
  const count = Number(run.candidateCount) || snapshot.candidates?.length || 0;
  const accepted = run.acceptedDriverLoginId || null;

  let dispatchStatus: ErrandDispatchStatus | undefined;
  if (accepted) {
    dispatchStatus = 'assigned';
  } else if (run.status === 'running') {
    dispatchStatus = 'pending';
  } else if (run.status === 'completed' && count > 0) {
    dispatchStatus = 'pending';
  }

  let dispatchBadge: string | null = null;
  if (accepted) {
    dispatchBadge = '배차확정';
  } else if (run.status === 'running') {
    dispatchBadge = '배차중';
  } else if (count > 0) {
    dispatchBadge = `배차${count}`;
  }

  return {
    dispatchStatus,
    candidateCount: count,
    acceptedDriverLoginId: accepted,
    runStatus: run.status,
    dispatchBadge,
  };
}

/**

 * 심부름 AI 자동배차 전역 Host (배민식).

 *

 * - GPS ON/OFF · 서버 offer 수신은 useErrandAiAutoDispatch + Native FGS 가 담당.

 * - 전용 상세는 ErrandAiProposalOverlay (offer 수신 시에만).

 * - 목록/MH 폴링은 AI 경로에서 제거(발열·동시접속 부하).

 */

import { memo, useEffect } from 'react';

import { useErrandAiAutoDispatch } from './useErrandAiAutoDispatch';

import { getItemId } from '../utils/itemHelpers';

import {
  getErrandAiProposalId,
} from '../../../services/errand/errandAiAutoDispatchRuntime';

import {
  showErrandAiProposalNotification,
} from '../../../services/errand/errandAiProposalNotification';



export type ErrandAiAutoDispatchHostProps = {

  userName: string;

  authUserId?: string;

};



/** 잠금·백그라운드에서 배차되면 고중요도 알림(커스텀 효과음)으로 앱을 다시 열게 한다 */

async function notifyAiProposalBackground(job: Record<string, unknown>): Promise<void> {

  if (typeof document === 'undefined') return;

  const title = String(job.errandTitle || job.title || '심부름').trim() || '심부름';

  const body = 'AI 자동배차 — 심부름 상세를 확인하세요';

  const jobId = String(getItemId(job) || getErrandAiProposalId(job) || '');



  try {

    if (document.visibilityState !== 'visible') {

      await showErrandAiProposalNotification(title, body, jobId);

      return;

    }



    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {

      new Notification('AI 자동배차', {

        body: `${title} — ${body}`,

        tag: 'errand-ai-proposal',

        requireInteraction: true,

      });

    } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {

      void Notification.requestPermission();

    }

  } catch {

    /* ignore */

  }

}



export default memo(function ErrandAiAutoDispatchHost({

  userName,

  authUserId,

}: ErrandAiAutoDispatchHostProps) {

  const { proposalJob } = useErrandAiAutoDispatch({

    userName,

    authUserId,

    engineActive: true,

  });



  const proposalJobId = proposalJob ? getErrandAiProposalId(proposalJob) : '';



  useEffect(() => {

    if (!proposalJobId) return;

    const hidden = typeof document !== 'undefined' && document.visibilityState !== 'visible';

    if (hidden) {

      void notifyAiProposalBackground(proposalJob!);

    }

  }, [proposalJobId, proposalJob]);



  /** UI 없음 — 제안 상세는 ErrandAiProposalOverlay 만 */

  return null;

});

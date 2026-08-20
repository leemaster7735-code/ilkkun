/**

 * FCM·로컬 알림 탭을 AI 전용 상세 전역 상태로 연결한다.

 * AI 제안은 일반 공지/상세 라우트를 거치지 않고 Overlay만 연다.

 *

 * offer/job 미확보 시 false — consumeWithRetry 가 재시도할 수 있게 한다.

 */

import { getJobDetail } from './errandRepoAccess';

import { setErrandAiProposalJob } from './errandAiAutoDispatchRuntime';

import {

  fetchErrandDispatchActiveOffer,

  listingFromDispatchOffer,

} from './errandDispatchApi';



function pickProposalId(data: Record<string, unknown>): string {

  return String(

    data.jobId ??

      data.errandJobId ??

      data.originId ??

      data.listingId ??

      (data.proposalJob as Record<string, unknown> | undefined)?.id ??

      (data.job as Record<string, unknown> | undefined)?.id ??

      '',

  ).trim();

}



function embeddedProposal(data: Record<string, unknown>): Record<string, unknown> | null {

  const raw = data.proposalJob ?? data.job;

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {

    return raw as Record<string, unknown>;

  }

  if (typeof raw === 'string') {

    try {

      const parsed = JSON.parse(raw);

      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)

        ? (parsed as Record<string, unknown>)

        : null;

    } catch {

      return null;

    }

  }

  return null;

}



export function isErrandAiProposalPush(data: Record<string, unknown> | undefined): boolean {

  const type = String(data?.type ?? data?.kind ?? data?.target ?? '').trim().toLowerCase();

  return type === 'ai-proposal' || type === 'ai_proposal' || type === 'errand_ai_proposal';

}



/**

 * active offer + listing 조립. listing 누락 시 job detail 폴백.

 */

export async function resolveErrandAiProposalFromActiveOffer(

  preferListingId?: string,

): Promise<Record<string, unknown> | null> {

  const active = await fetchErrandDispatchActiveOffer();

  let listing = active.listing;

  const offer = active.offer;

  const listingId = String(

    preferListingId || offer?.listingId || (listing as { id?: string } | null)?.id || '',

  ).trim();

  if (offer && !listing && listingId) {

    try {

      const detail = await getJobDetail(listingId);

      if (detail && typeof detail === 'object') listing = detail as Record<string, unknown>;

    } catch (e) {

      console.warn('[errand-ai] listing fallback getJobDetail failed', e);

    }

  }

  return listingFromDispatchOffer(listing, offer);

}



/** job payload 우선, 없으면 offer/active → 상세 조회 후 Overlay 주입 */

export async function openErrandAiProposalFromPush(

  data: Record<string, unknown> | undefined,

): Promise<boolean> {

  if (!data || !isErrandAiProposalPush(data)) return false;

  const embedded = embeddedProposal(data);

  const id = pickProposalId(data);

  try {

    const fromOffer = await resolveErrandAiProposalFromActiveOffer(id);

    if (fromOffer) {

      const ok = setErrandAiProposalJob(fromOffer);

      if (!ok) {

        console.warn('[errand-ai] proposal push: enqueue failed for active offer', {

          id: String(fromOffer.id || ''),

        });

      }

      return ok;

    }

    const job = embedded || (id ? await getJobDetail(id) : null);

    if (!job || typeof job !== 'object') {

      console.warn('[errand-ai] proposal push: missing offer/job — retry later', {

        id,

        hasEmbedded: !!embedded,

      });

      return false;

    }

    const proposal = { ...(job as Record<string, unknown>) };

    if (!String(proposal.id || '').trim() && id) proposal.id = id;

    if (!String(proposal.id || '').trim()) {

      console.warn('[errand-ai] proposal push: missing jobId — retry later', { id });

      return false;

    }

    const ok = setErrandAiProposalJob(proposal);

    if (!ok) {

      console.warn('[errand-ai] proposal push: enqueue failed', { id });

    }

    return ok;

  } catch (error) {

    console.warn('[errand-ai] proposal push resolution failed — retry later', error);

    return false;

  }

}



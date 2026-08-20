/**
 * 구인 등록·수정·등록비 hold — SubPageView `handleRegisterJob` 구인 분기 SSOT.
 */
import {
  resolveListingChargeForNewPost,
  loadPointBalance,
  generateListingReceiptNo,
} from './guinPlatform';
import { UserRole } from '../../types';
import { guinRepo, USE_MOCK_FLAG } from './guinRepoAccess';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  fetchFeeQuote,
  getMenuFee,
  payFeeCharge,
  refundPointHold,
} from './guinPlatform';
import { resolveRecruitTotalOnSave } from './guinFourMenuBusinessRules';
import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { getApiBaseUrl } from '../api/apiConfig';
import {
  loadMemberProfile,
  readCurrentLoginId,
} from './guinPlatform';
import {
  removePendingLocalListing,
  savePendingLocalListing,
} from './guinPendingListings';
import { showAppAlert } from '../ui/appAlertStore';
import { isErrandCategoryRow } from '@ilkkun/errand-rules';
import type { GuinPostingRow } from './guinTypes';
import {
  memberSignupAddressFromProfile,
  resolveGuinListingAddress,
} from './guinListingAddresses';
import { syncWalletBalanceFromServer } from './guinPlatform';

const GUIN_PAGE = '구인';
export const GUIN_REGISTER_REFUND_WINDOW_MS = 10 * 60 * 1000;

export type GuinRegisterViewer = {
  userName: string;
  authUserId?: string;
  memberNo?: string;
  userRole: UserRole | null;
  /** 기업 대표 이미지 URL */
  repImageUrl?: string;
};

export type GuinRegisterPaymentGate = {
  kind: 'payment_gate';
  jobData: Record<string, unknown>;
  supplyWon: number;
};

export type GuinRegisterUpdated = {
  kind: 'updated';
  row: GuinPostingRow;
};

export type GuinRegisterCreated = {
  kind: 'created';
  row: GuinPostingRow;
  localId: string;
};

export type GuinRegisterResult =
  | GuinRegisterPaymentGate
  | GuinRegisterUpdated
  | GuinRegisterCreated;

export async function resolveGuinRegisterSupplyWon(): Promise<number> {
  const quote = await fetchFeeQuote({
    kind: 'listing',
    menuKey: GUIN_PAGE,
    targetId: `quote_${GUIN_PAGE}`,
  });
  if (quote && Number.isFinite(quote.supplyWon)) {
    return Math.max(0, Math.floor(quote.supplyWon));
  }
  const charge = await resolveListingChargeForNewPost(GUIN_PAGE);
  return Math.max(
    0,
    Math.floor(charge.chargeFeeWon || getMenuFee(GUIN_PAGE).registerFee || 0),
  );
}

/** 신규 등록 1차 제출 — 결제 모달 필요 여부 */
export async function runGuinRegisterJob(
  jobData: Record<string, unknown>,
  viewer: GuinRegisterViewer,
  existingForUpdate?: GuinPostingRow | null,
): Promise<GuinRegisterResult> {
  const dataId = getItemId(jobData);
  const paid = Boolean((jobData as any)._registerPaid);
  const isEdit =
    Boolean(dataId) &&
    Boolean(existingForUpdate) &&
    String(getItemId(existingForUpdate)) === String(dataId);

  /** 신규는 결제 확인 전에는 절대 created/updated 로 가지 않는다 (잔여 id 로 수정 오인 방지) */
  if (!isEdit && !paid) {
    const supply = await resolveGuinRegisterSupplyWon();
    await syncWalletBalanceFromServer();
    return { kind: 'payment_gate', jobData, supplyWon: supply };
  }

  if (isEdit) {
    const base = existingForUpdate ?? (jobData as GuinPostingRow);
    const editStamp = Date.now();
    const updated: GuinPostingRow = {
      ...(base as GuinPostingRow),
      ...jobData,
      category: (jobData as any).category || (base as any).category,
      employmentType:
        (jobData as any).employmentType || (base as any).employmentType,
      period: (jobData as any).period,
      isLongTerm: (jobData as any).isLongTerm,
      adStartDate: (jobData as any).adStartDate,
      adEndDate: (jobData as any).adEndDate,
      skill: 'skill' in jobData ? (jobData as any).skill : (base as any).skill,
      workTime: (jobData as any).workTime || (base as any).workTime,
      payType:
        'payType' in jobData ? (jobData as any).payType : (base as any).payType,
      payAmount: (jobData as any).payAmount || (base as any).payAmount,
      comment: (jobData as any).message || (base as any).comment,
      age: (jobData as any).age || (base as any).age,
      commuteNegotiable:
        'commuteNegotiable' in jobData
          ? (jobData as any).commuteNegotiable
          : (base as any).commuteNegotiable,
      commuteImmediate:
        'commuteImmediate' in jobData
          ? (jobData as any).commuteImmediate
          : (base as any).commuteImmediate,
      commuteStartDate:
        'commuteStartDate' in jobData
          ? (jobData as any).commuteStartDate
          : (base as any).commuteStartDate,
      commuteEndDate:
        'commuteEndDate' in jobData
          ? (jobData as any).commuteEndDate
          : (base as any).commuteEndDate,
      interviewStartDate:
        'interviewStartDate' in jobData
          ? (jobData as any).interviewStartDate
          : (base as any).interviewStartDate,
      interviewEndDate:
        'interviewEndDate' in jobData
          ? (jobData as any).interviewEndDate
          : (base as any).interviewEndDate,
      interviewTime:
        'interviewTime' in jobData
          ? (jobData as any).interviewTime
          : (base as any).interviewTime,
      interviewHireAfter:
        'interviewHireAfter' in jobData
          ? (jobData as any).interviewHireAfter
          : (base as any).interviewHireAfter,
      postingScheduleType:
        'postingScheduleType' in jobData
          ? (jobData as any).postingScheduleType
          : (base as any).postingScheduleType,
      _localUpdatedAt: editStamp,
    } as GuinPostingRow;
    return { kind: 'updated', row: updated };
  }

  const row = buildGuinNewPosting(jobData, viewer);
  const localId = String(getItemId(row));
  try {
    savePendingLocalListing(row as Record<string, unknown>);
  } catch {
    /* ignore */
  }
  return { kind: 'created', row, localId };
}

export function buildGuinNewPosting(
  jobData: Record<string, unknown>,
  viewer: GuinRegisterViewer,
): GuinPostingRow {
  const listingReceivedAt = Date.now();
  const listingReceiptMeta = {
    listingReceiptNo: generateListingReceiptNo(new Date(listingReceivedAt)),
    listingReceivedAt,
  };
  const rep = String(viewer.repImageUrl || '').trim();
  const signupStorePhoto = String(
    (jobData as any).sellerStorePhoto ||
      ((jobData as any).images as { storePhoto?: string } | undefined)?.storePhoto ||
      '',
  ).trim();
  const imageRaw = String(
    signupStorePhoto ||
      (jobData as any).storeMainPhoto ||
      (jobData as any).image ||
      rep ||
      '',
  ).trim();

  const memberNo = (() => {
    const fromForm =
      String((jobData as any).memberNo || '').trim() ||
      String((jobData as any).authorMemberNo || '').trim();
    const fromAuth = String(viewer.memberNo || '').trim();
    const fromProfile = (() => {
      try {
        const lid = String(viewer.authUserId || readCurrentLoginId() || '').trim();
        if (!lid) return '';
        return String(loadMemberProfile(lid)?.memberNo || '').trim();
      } catch {
        return '';
      }
    })();
    return fromForm || fromAuth || fromProfile;
  })();

  return {
    id: String(Date.now()),
    date: new Date().toISOString().split('T')[0],
    type: 'posting',
    category: (jobData as any).category || '기타',
    name: viewer.userName,
    age: (jobData as any).age,
    employmentType: (jobData as any).employmentType || '정규직',
    insurance: (jobData as any).insurance,
    severance: (jobData as any).severance,
    image: resolveBackendMediaUrl(imageRaw) || imageRaw,
    storeMainPhoto:
      String(
        signupStorePhoto ||
          (jobData as any).storeMainPhoto ||
          (jobData as any).image ||
          '',
      ).trim() || undefined,
    ...(signupStorePhoto || (jobData as any).sellerStorePhoto
      ? {
          sellerStorePhoto:
            signupStorePhoto ||
            String((jobData as any).sellerStorePhoto || '').trim() ||
            undefined,
        }
      : {}),
    period: (jobData as any).period,
    isLongTerm: (jobData as any).isLongTerm,
    adStartDate: (jobData as any).adStartDate,
    adEndDate: (jobData as any).adEndDate,
    skill: (jobData as any).skill,
    workTime: (jobData as any).workTime,
    holiday: (jobData as any).holiday || '협의',
    address:
      resolveGuinListingAddress(jobData as Record<string, unknown>) ||
      String((jobData as any).address || '').trim() ||
      '서울 강남구 역삼동 123-45',
    recruitWorkZonecode: (jobData as any).recruitWorkZonecode,
    recruitWorkRoad: (jobData as any).recruitWorkRoad,
    recruitWorkDetail: (jobData as any).recruitWorkDetail,
    registrantSignupAddress: (() => {
      const lid = String(viewer.authUserId || readCurrentLoginId() || '').trim();
      return (
        String((jobData as any).registrantSignupAddress || '').trim() ||
        memberSignupAddressFromProfile(lid)
      );
    })(),
    payType: (jobData as any).payType,
    payAmount: (jobData as any).payAmount,
    recruitCurrent: 0,
    recruitCompletedCount: 0,
    recruitTotal: resolveRecruitTotalOnSave(jobData, { isWorkerSeeker: false }),
    nationality: (jobData as any).nationality,
    isMatching: false,
    status: isErrandCategoryRow(jobData) ? '대기중' : '구인중',
    isUrgent: (jobData as any).isUrgent || false,
    comment: (jobData as any).message,
    hasLicense: true,
    hasCert: true,
    commuteNegotiable: (jobData as any).commuteNegotiable,
    commuteImmediate: (jobData as any).commuteImmediate,
    commuteStartDate: (jobData as any).commuteStartDate,
    commuteEndDate: (jobData as any).commuteEndDate,
    interviewStartDate: (jobData as any).interviewStartDate,
    interviewEndDate: (jobData as any).interviewEndDate,
    interviewTime: (jobData as any).interviewTime,
    interviewHireAfter: (jobData as any).interviewHireAfter,
    postingScheduleType: (jobData as any).postingScheduleType,
    authorUserId: viewer.authUserId,
    userId: viewer.authUserId,
    authorAccountType:
      viewer.userRole === UserRole.EMPLOYER ? 'corporate' : 'personal',
    ...(jobData?.registerHoldId
      ? {
          registerHoldId: jobData.registerHoldId,
          registerHoldAt: (jobData as any).registerHoldAt || Date.now(),
        }
      : {}),
    /** 서버 등록 게이트가 결제 행을 찾는 키 — 빠지면 402 로 막힌다 */
    ...((jobData as any)?.feeChargeId
      ? { feeChargeId: String((jobData as any).feeChargeId) }
      : {}),
    ...(memberNo ? { memberNo, authorMemberNo: memberNo } : {}),
    matchSourcePage: GUIN_PAGE,
    page: GUIN_PAGE,
    ...listingReceiptMeta,
    _localUpdatedAt: Date.now(),
  } as GuinPostingRow;
}

/**
 * 결제 모달 [결제하고 등록] — **서버 포인트 결제** 후 `_registerPaid` 재진입용.
 *
 * 금액은 서버가 PC 관리자 등록비관리에서 계산하며(`supplyWon` 은 표시용),
 * 결제 id(`feeChargeId`)를 등록 본문에 실어 보내야 서버 등록 게이트를 통과한다.
 * 결제 실패 시 throw — 호출부가 모달을 유지하고 사유를 보여준다.
 */
export async function stampGuinRegisterAfterHold(
  jobData: Record<string, unknown>,
  supplyWon: number,
): Promise<Record<string, unknown>> {
  /** 금액은 서버(관리자 등록비)가 계산한다. 클라이언트 supplyWon 은 표시용일 뿐 결제를 건너뛰지 않는다. */
  void supplyWon;
  const targetKey =
    String((jobData as any)._feeTargetKey || '').trim() ||
    `reg_${GUIN_PAGE}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const paid = await payFeeCharge({
    kind: 'listing',
    menuKey: GUIN_PAGE,
    targetId: targetKey,
  });
  if (!paid.ok) {
    throw new Error(paid.message || '포인트 결제에 실패했습니다.');
  }
  const chargeId = String(paid.charge?.id || '').trim();
  if (!paid.free && !chargeId) {
    throw new Error('결제 기록이 확인되지 않았습니다. 다시 시도해 주세요.');
  }
  return {
    ...jobData,
    _feeTargetKey: targetKey,
    ...(chargeId
      ? { feeChargeId: chargeId, registerHoldId: chargeId, registerHoldAt: Date.now() }
      : {}),
    _registerPaid: true,
  };
}

export type GuinServerSyncResult =
  | { ok: true; serverId: string; row: GuinPostingRow }
  | { ok: false };

export async function syncGuinUpdateToServer(
  row: GuinPostingRow,
): Promise<{ ok: boolean }> {
  try {
    const id = String((row as any).id ?? '').trim();
    if (!id) return { ok: false };
    const saved = await guinRepo.updateJob(id, row as Partial<GuinPostingRow>);
    const serverId = String((saved as any)?.id ?? id).trim();
    if (!serverId) return { ok: false };
    if ((saved as Record<string, unknown>)?.ok === false) return { ok: false };
    return { ok: true };
  } catch (e) {
    console.error('[guinRegister] updateJob failed', e);
    return { ok: false };
  }
}

/** 서버 POST 성공 후에만 호출측에서 목록 새로고침 — notify 는 컨테이너가 담당 */
export async function syncGuinCreateToServer(
  row: GuinPostingRow,
  localId: string,
): Promise<GuinServerSyncResult> {
  try {
    const saved = await guinRepo.createJob(row as Partial<GuinPostingRow>);
    const serverId = String((saved as any)?.id ?? '').trim();
    if (!serverId) return { ok: false };
    const okFlag = (saved as Record<string, unknown>)?.ok;
    if (okFlag === false) return { ok: false };
    /** pending 은 목록 GET 에 실글이 보일 때까지 유지 — 여기서 지우면 직후 refresh 에 카드가 사라짐 */
    const merged = {
      ...(row as GuinPostingRow),
      ...saved,
      id: serverId,
      /** 단건 응답이 schedule 필드를 빼도 로컬 등록 값 유지 */
      commuteImmediate:
        (saved as any).commuteImmediate ?? (row as any).commuteImmediate,
      commuteNegotiable:
        (saved as any).commuteNegotiable ?? (row as any).commuteNegotiable,
      commuteStartDate:
        (saved as any).commuteStartDate ?? (row as any).commuteStartDate,
      commuteEndDate: (saved as any).commuteEndDate ?? (row as any).commuteEndDate,
      interviewStartDate:
        (saved as any).interviewStartDate ?? (row as any).interviewStartDate,
      interviewEndDate:
        (saved as any).interviewEndDate ?? (row as any).interviewEndDate,
      interviewTime: (saved as any).interviewTime ?? (row as any).interviewTime,
      interviewHireAfter:
        (saved as any).interviewHireAfter ?? (row as any).interviewHireAfter,
      postingScheduleType:
        (saved as any).postingScheduleType ?? (row as any).postingScheduleType,
      payType: (row as any).payType || (saved as any).payType,
      payAmount: (row as any).payAmount || (saved as any).payAmount,
    } as GuinPostingRow;
    return { ok: true, serverId, row: merged };
  } catch (e: unknown) {
    console.error('[guinRegister] createJob failed', e);
    const m = e instanceof Error ? e.message : String(e);
    try {
      removePendingLocalListing(localId);
      removePendingLocalListing(String((row as any).listingReceiptNo || ''));
    } catch {
      /* ignore */
    }
    showAppAlert(
      `공고 등록에 실패했습니다.\n${m}\n\n연결: ${USE_MOCK_FLAG ? '모크(로컬 저장)' : '실서버 API'} · ${getApiBaseUrl()}`,
    );
    return { ok: false };
  }
}

/** 삭제 시 등록비 hold 정산 */
export function settleGuinRegisterHoldOnDelete(
  row: Record<string, unknown> | null | undefined,
): void {
  const regHoldId = String((row as any)?.registerHoldId || '').trim();
  const regHoldAt = Number((row as any)?.registerHoldAt || 0);
  if (!regHoldId) return;
  try {
    const within =
      regHoldAt > 0 && Date.now() - regHoldAt <= GUIN_REGISTER_REFUND_WINDOW_MS;
    if (within) {
      refundPointHold(regHoldId);
    } else {
      void import('./guinPlatform').then(({ releaseHold }) => {
        releaseHold(regHoldId, 'captured');
      });
    }
  } catch (e) {
    console.warn('[guinRegister] register hold settle failed', e);
  }
}

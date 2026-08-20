/**
 * 구직 등록·수정·등록비 hold — SubPageView `handleRegisterJob` 구직 분기 SSOT.
 */
import {
  resolveListingChargeForNewPost,
  loadPointBalance,
  generateListingReceiptNo,
} from './gujikPlatform';
import { UserRole } from '../../types';
import { gujikRepo, USE_MOCK_FLAG } from './gujikRepoAccess';
import { getItemId } from '../../components/mobile/utils/itemHelpers';
import {
  getMenuFee,
  payFeeCharge,
  recruitApplySupplyVatTotal,
  refundPointHold,
} from './gujikPlatform';
import { resolveRecruitTotalOnSave } from './gujikFourMenuBusinessRules';
import { resolveBackendMediaUrl } from '../api/mediaUrl';
import { getApiBaseUrl } from '../api/apiConfig';
import {
  loadMemberProfile,
  readCurrentLoginId,
} from './gujikPlatform';
import {
  removePendingLocalListing,
  savePendingLocalListing,
} from './gujikPendingListings';
import { showAppAlert } from '../ui/appAlertStore';
import { isErrandCategoryRow } from '@ilkkun/errand-rules';
import type { GujikPostingRow } from './gujikTypes';
import {
  memberSignupAddressFromProfile,
  resolveGujikListingAddress,
} from './gujikListingAddresses';
import { syncWalletBalanceFromServer } from './gujikPlatform';

const SEEKER_PAGE = '구직';
export const SEEKER_REGISTER_REFUND_WINDOW_MS = 10 * 60 * 1000;

export type GujikRegisterViewer = {
  userName: string;
  authUserId?: string;
  memberNo?: string;
  userRole: UserRole | null;
  /** 기업 대표 이미지 URL */
  repImageUrl?: string;
};

export type GujikRegisterPaymentGate = {
  kind: 'payment_gate';
  jobData: Record<string, unknown>;
  supplyWon: number;
};

export type GujikRegisterUpdated = {
  kind: 'updated';
  row: GujikPostingRow;
};

export type GujikRegisterCreated = {
  kind: 'created';
  row: GujikPostingRow;
  localId: string;
};

export type GujikRegisterResult =
  | GujikRegisterPaymentGate
  | GujikRegisterUpdated
  | GujikRegisterCreated;

export async function resolveGujikRegisterSupplyWon(): Promise<number> {
  const charge = await resolveListingChargeForNewPost(SEEKER_PAGE);
  return Math.max(
    0,
    Math.floor(getMenuFee(SEEKER_PAGE).registerFee || charge.chargeFeeWon || 0),
  );
}

/** 신규 등록 1차 제출 — 결제 모달 필요 여부 */
export async function runGujikRegisterJob(
  jobData: Record<string, unknown>,
  viewer: GujikRegisterViewer,
  existingForUpdate?: GujikPostingRow | null,
): Promise<GujikRegisterResult> {
  const dataId = getItemId(jobData);

  if (!dataId && !(jobData as any)._registerPaid) {
    const supply = await resolveGujikRegisterSupplyWon();
    await syncWalletBalanceFromServer();
    return { kind: 'payment_gate', jobData, supplyWon: supply };
  }

  if (dataId) {
    const base = existingForUpdate ?? (jobData as GujikPostingRow);
    const editStamp = Date.now();
    const updated: GujikPostingRow = {
      ...(base as GujikPostingRow),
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
      insurance:
        'insurance' in jobData ? (jobData as any).insurance : (base as any).insurance,
      severance:
        'severance' in jobData ? (jobData as any).severance : (base as any).severance,
      nationality:
        'nationality' in jobData
          ? (jobData as any).nationality
          : (base as any).nationality,
      recruitTotal: resolveRecruitTotalOnSave(jobData, { isWorkerSeeker: true }),
      _localUpdatedAt: editStamp,
    } as GujikPostingRow;
    return { kind: 'updated', row: updated };
  }

  const row = buildGujikNewPosting(jobData, viewer);
  const localId = String(getItemId(row));
  try {
    savePendingLocalListing(row as Record<string, unknown>);
  } catch {
    /* ignore */
  }
  return { kind: 'created', row, localId };
}

export function buildGujikNewPosting(
  jobData: Record<string, unknown>,
  viewer: GujikRegisterViewer,
): GujikPostingRow {
  const listingReceivedAt = Date.now();
  const listingReceiptMeta = {
    listingReceiptNo: generateListingReceiptNo(new Date(listingReceivedAt)),
    listingReceivedAt,
  };
  const rep = String(viewer.repImageUrl || '').trim();
  const imageRaw = String(
    (jobData as any).storeMainPhoto || (jobData as any).image || rep || '',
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
    id: Date.now(),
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
      String((jobData as any).storeMainPhoto || (jobData as any).image || '').trim() ||
      undefined,
    period: (jobData as any).period,
    isLongTerm: (jobData as any).isLongTerm,
    adStartDate: (jobData as any).adStartDate,
    adEndDate: (jobData as any).adEndDate,
    skill: (jobData as any).skill,
    workTime: (jobData as any).workTime,
    holiday: (jobData as any).holiday || '협의',
    address:
      resolveGujikListingAddress(jobData as Record<string, unknown>) ||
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
    recruitTotal: resolveRecruitTotalOnSave(jobData, { isWorkerSeeker: true }),
    nationality: (jobData as any).nationality,
    isMatching: false,
    status: isErrandCategoryRow(jobData) ? '대기중' : '구직중',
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
    matchSourcePage: SEEKER_PAGE,
    page: SEEKER_PAGE,
    ...listingReceiptMeta,
    _localUpdatedAt: Date.now(),
  } as GujikPostingRow;
}

/**
 * 결제 모달 [결제하고 등록] — **서버 포인트 결제** 후 `_registerPaid` 재진입용.
 *
 * 금액은 서버가 PC 관리자 등록비관리에서 계산하며(`supplyWon` 은 표시용),
 * 결제 id(`feeChargeId`)를 등록 본문에 실어 보내야 서버 등록 게이트를 통과한다.
 * 결제 실패 시 throw — 호출부가 모달을 유지하고 사유를 보여준다.
 */
export async function stampGujikRegisterAfterHold(
  jobData: Record<string, unknown>,
  supplyWon: number,
): Promise<Record<string, unknown>> {
  const need = recruitApplySupplyVatTotal(
    Math.max(0, Math.floor(supplyWon || 0)),
  ).total;
  if (need <= 0) return { ...jobData, _registerPaid: true };
  /** 같은 등록 시도의 재시도는 같은 키 → 서버가 1회만 차감 */
  const targetKey =
    String((jobData as any)._feeTargetKey || '').trim() ||
    `reg_${SEEKER_PAGE}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const paid = await payFeeCharge({
    kind: 'listing',
    menuKey: SEEKER_PAGE,
    targetId: targetKey,
  });
  if (!paid.ok) {
    throw new Error(paid.message || '포인트 결제에 실패했습니다.');
  }
  const chargeId = String(paid.charge?.id || '').trim();
  return {
    ...jobData,
    _feeTargetKey: targetKey,
    ...(chargeId
      ? { feeChargeId: chargeId, registerHoldId: chargeId, registerHoldAt: Date.now() }
      : {}),
    _registerPaid: true,
  };
}

export type GujikServerSyncResult =
  | { ok: true; serverId: string; row: GujikPostingRow }
  | { ok: false };

export async function syncGujikUpdateToServer(
  row: GujikPostingRow,
): Promise<{ ok: boolean }> {
  try {
    const id = String((row as any).id ?? '').trim();
    if (!id) return { ok: false };
    const saved = await gujikRepo.patchGujikListing(id, row as Partial<GujikPostingRow>);
    const serverId = String((saved as any)?.id ?? id).trim();
    if (!serverId) return { ok: false };
    if ((saved as Record<string, unknown>)?.ok === false) return { ok: false };
    return { ok: true };
  } catch (e) {
    console.error('[gujikRegister] patchGujikListing failed', e);
    return { ok: false };
  }
}

/** 서버 POST 성공 후에만 호출측에서 목록 새로고침 — notify 는 컨테이너가 담당 */
export async function syncGujikCreateToServer(
  row: GujikPostingRow,
  localId: string,
): Promise<GujikServerSyncResult> {
  try {
    const saved = await gujikRepo.createGujikListing(row as Partial<GujikPostingRow>);
    const serverId = String((saved as any)?.id ?? '').trim();
    if (!serverId) return { ok: false };
    const okFlag = (saved as Record<string, unknown>)?.ok;
    if (okFlag === false) return { ok: false };
    try {
      removePendingLocalListing(localId);
      removePendingLocalListing(String((row as any).listingReceiptNo || ''));
      removePendingLocalListing(serverId);
    } catch {
      /* ignore */
    }
    return {
      ok: true,
      serverId,
      row: { ...(row as GujikPostingRow), ...saved, id: serverId } as GujikPostingRow,
    };
  } catch (e: unknown) {
    console.error('[gujikRegister] createJob failed', e);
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
export function settleGujikRegisterHoldOnDelete(
  row: Record<string, unknown> | null | undefined,
): void {
  const regHoldId = String((row as any)?.registerHoldId || '').trim();
  const regHoldAt = Number((row as any)?.registerHoldAt || 0);
  if (!regHoldId) return;
  try {
    const within =
      regHoldAt > 0 && Date.now() - regHoldAt <= SEEKER_REGISTER_REFUND_WINDOW_MS;
    if (within) {
      refundPointHold(regHoldId);
    } else {
      void import('./gujikPlatform').then(({ releaseHold }) => {
        releaseHold(regHoldId, 'captured');
      });
    }
  } catch (e) {
    console.warn('[gujikRegister] register hold settle failed', e);
  }
}

import {
    errandActivePendingApplicantCount,
    isErrandCategoryRow,
} from '@ilkkun/errand-rules';
import { getItemId } from '../utils/itemHelpers';
import { formatCurrency } from '../utils/formatter';

/**
 * 심부름 카드 행 전용 계산 모델.
 *
 * SubPageViewListRow 가 구인·구직·일당·아르바이트·상점·경매 행과 공유하던
 * "심부름 전용 파생 변수" 들을 한곳으로 모은 순수 함수입니다. JSX 렌더는
 * 그대로 SubPageViewListRow 에 남고, 이 함수는 동일한 값(동작 100% 동일)을
 * 반환하여 심부름 표시 로직을 다른 메뉴와 분리합니다.
 */
export type ErrandRowModelDeps = {
    isErrandMode: boolean;
    isMatchCompleteMode: boolean;
    isMatching: boolean;
    userName?: string;
    auth?: any;
    items: any[];
    getErrandDispatchViewForListing?: (id: any) => any;
    mergeErrandOriginIntoMatchRow: (item: any, origin: any) => any;
    isErrandMatchHistoryRow: (item: any) => boolean;
};

export type ErrandRowModel = {
    isErrandCategory: boolean;
    showErrandListUi: boolean;
    isErrandListingOrigin: boolean;
    errandApplyCount: number;
    errandApplyBadgeCount: number;
    errandPayDigits: string;
    errandPayDisplay: any;
    errandListingFrozen: boolean;
    errandApplicantGoldBlink: boolean;
    errandMineCardGlow: boolean;
    errandViewerIsApplicant: boolean;
    errandEqualOfferAwaitingPosterConfirm: boolean;
    errandDispatchView: any;
    errandApplicantMatchingArrows: boolean;
    errandOriginHasApplicants: boolean;
    errandDeadlineMs: number;
    errandNegotiationPendingOnCard: boolean;
    errandPosterOnMhCard: boolean;
    showErrandMhNegotiationCountdown: boolean;
    errandMhAsListingCard: boolean;
    originForErrandListingCard: any;
    errandListingCardMerged: any;
};

export function computeErrandRowModel(
    item: any,
    deps: ErrandRowModelDeps,
): ErrandRowModel {
    const {
        isErrandMode,
        isMatchCompleteMode,
        isMatching,
        userName,
        auth,
        items,
        getErrandDispatchViewForListing,
        mergeErrandOriginIntoMatchRow,
        isErrandMatchHistoryRow,
    } = deps;

    const isErrandCategory = isErrandCategoryRow(item);

    /** 심부룸 탭·매칭내역 원글 스냅샷 — MH 행은 구인형 악수 카드로 별도 렌더 */
    const showErrandListUi =
        isErrandCategory &&
        (isErrandMode || (isMatchCompleteMode && !isErrandMatchHistoryRow(item)));

    /** 원글만 신청 인원 집계(매칭 행 제외) */
    const isErrandListingOrigin =
        isErrandCategory && !(item as any).isMatchHistory;

    const errandApplyCount = isErrandListingOrigin
        ? errandActivePendingApplicantCount(getItemId(item), items)
        : 0;

    /** 심부름 매칭 행은 신청 1건으로 동일 하단 칩 정렬 */
    const errandApplyBadgeCount = isErrandCategory
        ? isErrandListingOrigin
            ? errandApplyCount
            : (item as any).isMatchHistory
              ? 1
              : 0
        : 0;

    const errandPayDigits = String(
        (item as any).errandCurrentOfferDigits ||
            (item as any).errandPriceDigits ||
            String(item.payAmount || '').replace(/\D/g, ''),
    ).replace(/\D/g, '');

    const errandPayDisplay = isErrandCategory
        ? errandPayDigits
            ? formatCurrency(errandPayDigits)
            : item.payAmount
        : item.payAmount;

    const errandListingFrozen =
        isErrandListingOrigin &&
        (item.status === '매칭확정' ||
            item.status === '매칭완료' ||
            String((item as any).errandStatus || '') === 'matched');

    const errandPendingApplicantCount = isErrandListingOrigin
        ? errandActivePendingApplicantCount(getItemId(item), items)
        : 0;

    /** 진행 중 매칭 신청 1건 이상 → 매칭중 표시, 없으면 대기중 */
    const errandOriginHasApplicants =
        isErrandListingOrigin && errandPendingApplicantCount > 0;

    /** 심부름 원글 + 신청자 있음: 카드 테두리 황금색 깜박임(샘플·실데이터 공통) */
    const errandApplicantGoldBlink =
        isErrandListingOrigin &&
        errandPendingApplicantCount > 0 &&
        !errandListingFrozen;

    const errandMineCardGlow =
        showErrandListUi &&
        item.name === userName &&
        !isMatching &&
        !errandApplicantGoldBlink;

    /** 진행내역·심부름 매칭행: 본인이 신청자면 확정대기 표기를 매칭중으로 */
    const errandViewerIsApplicant =
        isErrandCategory &&
        !!(item as any).isMatchHistory &&
        (() => {
            const uid = String(auth?.user?.id || '').trim();
            const reqUid = String(
                (item as any).matchRequesterUserId || '',
            ).trim();
            if (uid && reqUid && uid === reqUid) return true;
            const reqName = String(
                (item as any).matchRequesterName || '',
            ).trim();
            return (
                reqName !== '' &&
                reqName === String(userName || '').trim()
            );
        })();

    /** 등록 제시액(원글 스냅샷)과 신청 제시액이 같을 때 — 등록자 「금액확정」 전까지 신청자 카드에만 「매칭완료」로 표시 */
    const errandEqualOfferAwaitingPosterConfirm =
        isErrandCategory &&
        !!(item as any).isMatchHistory &&
        String(item.status || '') === '확정대기' &&
        (() => {
            const pd = String(
                (item as any).errandPriceDigits || '',
            ).replace(/\D/g, '');
            const ad = String(
                (item as any).errandApplicantSuggestedDigits || '',
            ).replace(/\D/g, '');
            return pd.length > 0 && ad.length > 0 && pd === ad;
        })();

    const errandDispatchView =
        isErrandListingOrigin && typeof getErrandDispatchViewForListing === 'function'
            ? getErrandDispatchViewForListing(getItemId(item))
            : null;

    const errandApplicantMatchingArrows =
        errandViewerIsApplicant &&
        !errandEqualOfferAwaitingPosterConfirm &&
        (String(item.status || '') === '확정대기' ||
            String(item.status || '') === '매칭중');

    const errandDeadlineMs =
        Number((item as any).errandDeadlineAt || 0) || 0;

    const errandNegotiationPendingOnCard =
        isErrandCategory &&
        !!(item as any).isMatchHistory &&
        errandDeadlineMs > 0 &&
        (String(item.status || '') === '확정대기' ||
            String(item.status || '') === '매칭중' ||
            !!(item as any).isMatching);

    const uidMh = String(auth?.user?.id || '').trim();
    const authorMh = String((item as any).authorUserId || '').trim();
    const errandPosterOnMhCard =
        isErrandCategory &&
        !!(item as any).isMatchHistory &&
        ((uidMh && authorMh && uidMh === authorMh) ||
            String(item.name || '').trim() ===
                String(userName || '').trim());

    const showErrandMhNegotiationCountdown =
        isMatchCompleteMode &&
        errandNegotiationPendingOnCard &&
        (errandViewerIsApplicant || errandPosterOnMhCard);

    /** 매칭내역 심부름 MH — 구인과 동일 `RecruitMatchHistoryHandshakeCard` (목록 카드형 UI 아님) */
    const errandMhAsListingCard = false;

    const originForErrandListingCard = errandMhAsListingCard
        ? items.find(
              (i: any) =>
                  !(i as any).isMatchHistory &&
                  String(getItemId(i)) ===
                      String((item as any).matchOriginId || '').trim(),
          ) || null
        : null;

    const errandListingCardMerged =
        errandMhAsListingCard && originForErrandListingCard
            ? mergeErrandOriginIntoMatchRow(
                  item,
                  originForErrandListingCard,
              )
            : item;

    return {
        isErrandCategory,
        showErrandListUi,
        isErrandListingOrigin,
        errandApplyCount,
        errandApplyBadgeCount,
        errandPayDigits,
        errandPayDisplay,
        errandListingFrozen,
        errandApplicantGoldBlink,
        errandMineCardGlow,
        errandViewerIsApplicant,
        errandEqualOfferAwaitingPosterConfirm,
        errandDispatchView,
        errandApplicantMatchingArrows,
        errandOriginHasApplicants,
        errandDeadlineMs,
        errandNegotiationPendingOnCard,
        errandPosterOnMhCard,
        showErrandMhNegotiationCountdown,
        errandMhAsListingCard,
        originForErrandListingCard,
        errandListingCardMerged,
    };
}

import React, { memo } from 'react';
import ErrandTileGlyph from './ErrandTileGlyph';
import { formatCompanyMemberNoForDisplay } from '../../../../services/errand/errandPlatform';
import { formatPersonalMemberNoDisplay } from '../../../../services/errand/errandPlatform';
import { registrantMemberNoRaw } from '../../utils/listingAuthorDisplay';
import {
  formatErrandTaskDateTimeLine,
  formatErrandListingDeadlineLine,
  getEnterpriseErrandReceiptNo,
  getErrandCardPosterAmountDisplay,
  getErrandDepartureLines,
  getErrandDestinationLines,
  getErrandGlyphVariant,
  getErrandListTitle,
  getErrandRegistrantDisplayName,
  getErrandStraightLineLabel,
  isEnterpriseErrandListing,
  isErrandImmediateAvailable,
  type ErrandEndpointAddressLines,
} from '../../../../services/errand/errandListingDisplay';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import ErrandMatchStatusBar from './ErrandMatchStatusBar';
import ErrandListingRatingChip from './ErrandListingRatingChip';
import { resolveMobileListingCardBorderClass } from '../../common/mobileListingCardShell';

/**
 * AI 배차 상태 타입
 */
export type ErrandDispatchStatus = 'pending' | 'assigned' | 'moving' | 'arrived' | 'completed' | 'cancelled';

/**
 * 라이더 정보 타입
 */
export type ErrandRiderInfo = {
  id: string;
  name: string;
  phone?: string;
  currentLocation?: {
    lat: number;
    lng: number;
    address?: string;
  };
  vehicleType?: string;
};

type ErrandListingCardProps = {
  item: any;
  /** 모서리/상태 표시 줄임 — 모달 안에서 단순 정보 카드로 쓸 때 */
  compact?: boolean;
  className?: string;
  /** 좌측 글리프 박스 안에 오버레이(예: 진행내역 협상 남은 시간) */
  glyphOverlay?: React.ReactNode;
  /** AI 배차 상태 - 추후 AI 자동 배차 시스템 연동용 */
  dispatchStatus?: ErrandDispatchStatus;
  /** 배차된 라이더 정보 - 추후 라이더 매칭 시스템 연동용 */
  riderInfo?: ErrandRiderInfo;
  /** 예상 도착 시간 (분 단위) - 추후 실시간 추적용 */
  estimatedArrivalMinutes?: number;
  /** 진행 중 매칭 신청 건수 — 설정 시 대기중/매칭중 상태 바 표시 */
  inProgressMatchCount?: number;
};

/** 출발·도착 — 라벨(우편번호) · 도로명 · 상세 */
function ErrandEndpointAddressBox({
  label,
  labelClassName,
  lines,
}: {
  label: string;
  labelClassName: string;
  lines: ErrandEndpointAddressLines;
}) {
  const zoneDisp = lines.zonecode || '—';
  return (
    <div className="min-w-0 rounded-lg border border-white/[0.06] bg-black/20 px-2 py-1.5">
      <p className={`text-[10px] font-bold ${labelClassName}`}>
        {label}({zoneDisp})
      </p>
      <p className="mt-1 break-words text-[10px] leading-snug text-white/95">
        {lines.line1}
      </p>
      {lines.line2 ? (
        <p className="mt-0.5 break-words border-t border-white/[0.05] pt-0.5 text-[10px] leading-snug text-white/65">
          {lines.line2}
        </p>
      ) : null}
    </div>
  );
}

/**
 * 심부름 페이지 목록 카드 — 모달(심부름상세 페이지)에서도 동일한 디자인이 그대로
 * 나오도록 단일 컴포넌트로 추출.
 *
 * 시각 구조:
 *   │ [Glyph]    제목(글 제목)            │
 *   │ 즉시|긴급  개인/기업회원 # · 접수#  │
 *   │ (성명/상호) ┌─ 출발지(우편번호) ─┐    │
 *   │  [평점]    │ 도로명             │    │
 *   │           │ 상세               │    │
 *   │           └─ 도착지(우편번호) ─┘    │
 *   └────────────────────────────────────┘
 *
 *   ⓘ 우측 상단 h3 = 심부름 제목만. 등록자(개인 성명·기업 상호명)는
 *      사진(글리프) 아래 「등록자」 박스에만 표시.
 */
const ErrandListingCard = memo(function ErrandListingCard({
  item,
  compact = false,
  className = '',
  glyphOverlay,
  dispatchStatus,
  riderInfo,
  estimatedArrivalMinutes,
  inProgressMatchCount,
}: ErrandListingCardProps) {
  const isEnterprise = isEnterpriseErrandListing(item);
  /** 심부름 제목 — 등록자 아래에 보조 표시. 비어 있으면 기본값 「심부름」. */
  const cardTitle = getErrandListTitle(item);
  /** 회원번호 표시 — 기업은 `UN-…` 10자리, 개인은 `IL-…` 8자리.
   *  PC 관리자 전체회원관리 동기화 값(`memberNo`·`authorMemberNo`·…)을 우선 사용. */
  const memberNoRaw = registrantMemberNoRaw(item as Record<string, unknown>);
  const authorUserIdHint = String((item as any).authorUserId || (item as any).userId || '').trim();
  const memberNoDisp = isEnterprise
    ? formatCompanyMemberNoForDisplay(memberNoRaw)
    : formatPersonalMemberNoDisplay(
        memberNoRaw ?? (authorUserIdHint || undefined),
      );
  const receiptNo = getEnterpriseErrandReceiptNo(item);
  const registrantNameRaw = getErrandRegistrantDisplayName(item);
  /**
   * 과거·오염 데이터: name 필드에 심부름 제목이 들어간 경우 등록자로 쓰지 않음.
   * 제목은 우측 h3 전용 — 등록자 박스에 제목을 넣지 않는다.
   */
  const registrantName =
    registrantNameRaw &&
    registrantNameRaw !== cardTitle &&
    registrantNameRaw !== String((item as any)?.errandTitle || '').trim() &&
    registrantNameRaw !== String((item as any)?.title || '').trim()
      ? registrantNameRaw
      : '';
  /** 사진 아래 「등록자」 값 — 개인=성명, 기업=상호명. 없으면 — (문자 '등록자' 금지) */
  const registrantDisplay = registrantName || '—';
  const scheduleLine = formatErrandTaskDateTimeLine(item);
  const listingDeadlineLine = formatErrandListingDeadlineLine(item);
  const distLabel = getErrandStraightLineLabel(item);
  const urgentOn = !!item?.isUrgent;
  const immediateOn = isErrandImmediateAvailable(item);
  const dep = getErrandDepartureLines(item);
  const dest = getErrandDestinationLines(item);
  const posterAmount = getErrandCardPosterAmountDisplay(item);

  // AI 배차 상태 오버레이 컴포넌트
  const dispatchStatusOverlay = (() => {
    if (!dispatchStatus || dispatchStatus === 'pending') return null;

    const statusLabels: Record<ErrandDispatchStatus, { label: string; color: string }> = {
      pending: { label: '대기중', color: 'bg-slate-500/90 text-white' },
      assigned: { label: '배차완료', color: 'bg-emerald-500/90 text-white' },
      moving: { label: '이동중', color: 'bg-blue-500/90 text-white' },
      arrived: { label: '도착', color: 'bg-amber-500/90 text-white' },
      completed: { label: '완료', color: 'bg-slate-500/90 text-white' },
      cancelled: { label: '취소', color: 'bg-red-500/90 text-white' },
    };

    const status = statusLabels[dispatchStatus];
    if (!status) return null;

    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm z-20">
        <div className={`px-3 py-1.5 rounded-full text-[10px] font-black ${status.color} shadow-lg`}>
          {status.label === '대기중' ? (
            <span className="listing-status-text-waiting">{status.label}</span>
          ) : (
            status.label
          )}
          {estimatedArrivalMinutes && dispatchStatus === 'moving' && (
            <span className="ml-1 opacity-80">
              {estimatedArrivalMinutes}분 예상
            </span>
          )}
        </div>
      </div>
    );
  })();

  const isMatching =
    typeof inProgressMatchCount === 'number' && inProgressMatchCount >= 1;
  const isWaiting =
    typeof inProgressMatchCount === 'number' && inProgressMatchCount === 0 && !isMatching;

  return (
    <div
      className={`relative overflow-hidden rounded-[1.5rem] bg-gradient-to-b from-slate-900/95 via-[#0b1528] to-slate-950 ring-1 ring-white/[0.04] ${resolveMobileListingCardBorderClass({ isMatching, isWaiting, highlightProgress: isMatching })} ${className}`}
    >
      <div className={`relative z-10 ${compact ? 'p-3' : 'p-3.5 pt-4'}`}>
        {/** ① 상단 — 좌측 글리프 컬럼 + 우측 정보 컬럼 */}
        <div className="mb-3 flex gap-3.5">
          {/** 좌측 컬럼: 글리프 박스 + 직선거리 + 평점 */}
          <div className="flex w-28 shrink-0 flex-col gap-1">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg isolate [contain:layout]">
              <ErrandTileGlyph
                lite
                fill
                iconSize={48}
                variant={getErrandGlyphVariant(item)}
                className="min-h-0 min-w-0"
              />
              {glyphOverlay}
              {/** 사진(글리프) 모서리 — 즉시가능(좌상) · 긴급(우상) */}
              <span
                className={`pointer-events-none absolute left-0 top-0 z-10 rounded-br-lg rounded-tl-xl border border-emerald-400/80 border-l-0 border-t-0 px-1.5 py-[3px] text-[7px] font-black leading-none shadow-[0_4px_10px_rgba(52,211,153,0.28),inset_0_1px_0_rgba(255,255,255,0.12)] ${
                  immediateOn
                    ? 'bg-gradient-to-br from-emerald-600/95 via-emerald-700/92 to-emerald-950/95 text-emerald-50'
                    : 'bg-black/50 text-white/28'
                }`}
                aria-hidden={!immediateOn}
              >
                즉시가능
              </span>
              <span
                className={`pointer-events-none absolute right-0 top-0 z-10 rounded-bl-lg rounded-tr-xl border border-red-500/75 border-r-0 border-t-0 px-1.5 py-[3px] text-[7px] font-black leading-none shadow-[0_4px_10px_rgba(239,68,68,0.28),inset_0_1px_0_rgba(255,255,255,0.12)] ${
                  urgentOn
                    ? 'bg-gradient-to-bl from-red-600/95 via-red-700/92 to-red-950/95 text-red-50'
                    : 'bg-black/50 text-white/28'
                }`}
                aria-hidden={!urgentOn}
              >
                긴급
              </span>
            </div>
            <div className="w-full rounded-lg border border-white/10 bg-black/40 px-1.5 py-1 text-center">
              <p className="text-[8px] font-semibold leading-tight text-white/45">등록자</p>
              <p
                className={`mt-0.5 line-clamp-2 text-[9px] font-bold leading-tight ${
                  registrantName
                    ? isEnterprise
                      ? 'text-amber-200/95'
                      : 'text-cyan-200/95'
                    : 'text-white/45'
                }`}
                title={registrantDisplay}
              >
                {registrantDisplay}
              </p>
            </div>
            <div className="flex w-full flex-col gap-1">
              <div
                className={`w-full rounded-lg border px-1.5 py-1 text-center ${
                  distLabel ? 'border-cyan-500/25 bg-black/50' : 'border-dashed border-white/12 bg-black/25'
                }`}
              >
                <p
                  className={`text-[8px] font-semibold leading-tight tabular-nums ${
                    distLabel ? 'text-cyan-200/95' : 'text-white/35'
                  }`}
                >
                  {distLabel || '주소검색 시 직선거리'}
                </p>
              </div>
              <ErrandListingRatingChip item={item as Record<string, unknown>} />
            </div>
          </div>

          {/** 우측 컬럼: 제목 + 회원·접수번호 + 출발지/도착지 박스 (등록자는 좌측 박스만) */}
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <h3 className="mb-1 break-words text-[15px] font-black leading-snug text-white">
              {cardTitle}
            </h3>

            <div className="mb-1 flex flex-col gap-0.5">
              {memberNoDisp ? (
                <span className="font-mono text-[10px] tabular-nums text-amber-200/90">
                  {isEnterprise ? '기업회원' : '개인회원'} {memberNoDisp}
                </span>
              ) : null}
              <span className="font-mono text-[10px] tabular-nums text-cyan-200/85">
                접수번호 {receiptNo}
              </span>
            </div>

            <div className="mt-1 mb-0.5 space-y-1">
              <ErrandEndpointAddressBox
                label="출발지"
                labelClassName="text-cyan-300/90"
                lines={dep}
              />
              <ErrandEndpointAddressBox
                label="도착지"
                labelClassName="text-amber-300/90"
                lines={dest}
              />
            </div>
          </div>
        </div>

        {/** ② 심부름일정 (구 접수시간 자리) */}
        {scheduleLine ? (
          <div className="mt-1 w-full min-w-0 rounded-lg border border-cyan-500/20 bg-cyan-950/25 px-2 py-1">
            <p className="flex w-full min-w-0 flex-nowrap items-center justify-start gap-x-1.5 text-left text-[10px] leading-tight tabular-nums text-white/90">
              <span className="shrink-0 whitespace-nowrap font-bold text-cyan-200/90">{`${ERRAND_CATEGORY_CANONICAL}일정`}</span>
              <span className="min-w-0 flex-1 truncate text-left font-semibold text-white/88">
                {scheduleLine}
              </span>
            </p>
          </div>
        ) : null}

        {/** ③ 심부름마감일 */}
        {listingDeadlineLine ? (
          <div className="mt-1 w-full min-w-0 rounded-lg border border-violet-500/20 bg-violet-950/25 px-2 py-1">
            <p className="flex w-full min-w-0 flex-nowrap items-center justify-start gap-x-1.5 text-left text-[10px] leading-tight tabular-nums text-white/90">
              <span className="shrink-0 whitespace-nowrap font-bold text-violet-200/90">{`${ERRAND_CATEGORY_CANONICAL}마감일`}</span>
              <span className="min-w-0 flex-1 truncate text-left font-semibold text-white/88">
                {listingDeadlineLine}
              </span>
            </p>
          </div>
        ) : null}

        {typeof inProgressMatchCount === 'number' ? (
          <ErrandMatchStatusBar inProgressCount={inProgressMatchCount} className="mt-2" />
        ) : null}

        {/** ④ 카드 푸터 — 심부름/제시 라벨 + 등록자 제시금액 */}
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
          <div className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[10px] font-black text-amber-200">
            {ERRAND_CATEGORY_CANONICAL}
          </div>
          <div className="rounded-lg border border-cyan-400/55 bg-cyan-500/15 px-2 py-1 text-[10px] font-black text-cyan-200">
            제시
          </div>
          <div className="ml-auto flex items-baseline gap-0.5">
            <span className="text-[18px] font-black leading-tight tabular-nums text-amber-200">
              {posterAmount}
            </span>
            <span className="text-[12px] font-bold text-amber-200/80">원</span>
          </div>
        </div>
      </div>

      {/* AI 배차 상태 오버레이 */}
      {dispatchStatusOverlay}
    </div>
  );
});

export default memo(ErrandListingCard);

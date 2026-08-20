import React from 'react';
import { ChevronLeft, ChevronRight, Handshake, MapPin, Pencil, Trash2, X } from 'lucide-react';
import GuinListingUrgentChip from '../../guin/ui/GuinListingUrgentChip';
import GuinListingRatingStars from '../../guin/ui/GuinListingRatingStars';
import JobLocationMap from '../../common/map/JobLocationMap';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../../constants/mapUi';
import {
  resolveStorePropertyListingGeocodeAddress,
  resolveStorePropertyListingMapAddress,
} from '../../../services/listing/storePropertyListingAddress';
import {
  RECRUIT_MEMBER_PHOTO_BOX,
  RECRUIT_MEMBER_PHOTO_COL,
} from '../constants/recruitMemberPhotoLayout';
import {
  MOBILE_TRADE_DETAIL_CARD_INNER_CLASS,
  MOBILE_TRADE_DETAIL_CARD_SHELL_CLASS,
  MOBILE_TRADE_DETAIL_MAP_FRAME_CLASS,
  MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL,
} from './mobileListingCardShell';
import {
  STORE_DETAIL_FOOTER_BTN,
  STORE_DETAIL_FOOTER_ICON_SIZE,
  STORE_DETAIL_FOOTER_ICON_STROKE,
} from '../store/ui/storeDetailFooterStyles';

export function TradeDetailBorderBox({ label, value }: { label: string; value: unknown }) {
  const text = value == null ? '' : String(value).trim();
  if (!text) return null;
  return (
    <div className="min-w-0 rounded-md border border-white/18 bg-black/35 px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="truncate text-[9px] leading-snug">
        <span className="font-bold text-yellow-400">{label}</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{text}</span>
      </p>
    </div>
  );
}

export function TradeDetailBorderBoxBlock({ label, value }: { label: string; value: unknown }) {
  const text = value == null ? '' : String(value).trim();
  if (!text) return null;
  return (
    <div className="w-full min-w-0 rounded-md border border-white/18 bg-black/35 px-2 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="text-[9px] leading-snug whitespace-pre-wrap break-words">
        <span className="font-bold text-yellow-400">{label}</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{text}</span>
      </p>
    </div>
  );
}

export function TradeListingDetailCard({ children }: { children: React.ReactNode }) {
  return (
    <div className={MOBILE_TRADE_DETAIL_CARD_SHELL_CLASS}>
      <div className="relative w-full overflow-hidden bg-slate-900">
        <div className={MOBILE_TRADE_DETAIL_CARD_INNER_CLASS}>{children}</div>
      </div>
    </div>
  );
}

export type TradeListingDetailHeroProps = {
  imageUrl?: string;
  imageAlt?: string;
  title: string;
  isUrgent?: boolean;
  idBlock?: React.ReactNode;
  addressLine?: string;
  addressBadgeClass?: string;
  rating?: number | null;
  titleRight?: React.ReactNode;
};

export function TradeListingDetailHero({
  imageUrl,
  imageAlt = '',
  title,
  isUrgent = false,
  idBlock,
  addressLine,
  addressBadgeClass = 'bg-slate-950 border border-amber-400/90 text-white shadow-none',
  rating,
  titleRight,
}: TradeListingDetailHeroProps) {
  return (
    <div className="mb-2 flex items-end gap-3">
      <div className={`flex ${RECRUIT_MEMBER_PHOTO_COL} flex-col`}>
        <div
          className={`relative ${RECRUIT_MEMBER_PHOTO_BOX} overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-950 shadow-lg isolate [contain:layout]`}
        >
          {imageUrl ? (
            <>
              <img
                src={imageUrl}
                className="ilk-sharp-media block h-full w-full min-h-0 min-w-0 select-none object-cover object-center"
                alt={imageAlt}
                loading="lazy"
                decoding="async"
                draggable={false}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              {isUrgent ? <GuinListingUrgentChip imageCorner /> : null}
            </>
          ) : (
            <div className="relative flex h-full w-full items-center justify-center text-[10px] font-bold text-white/20">
              등록된 사진 없음
              {isUrgent ? <GuinListingUrgentChip imageCorner /> : null}
            </div>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-end gap-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 break-words text-[15px] font-black leading-snug text-white">
            {title}
          </h3>
          {titleRight ? <div className="flex shrink-0 flex-col items-end gap-1">{titleRight}</div> : null}
        </div>
        {idBlock ? <div className="space-y-0.5">{idBlock}</div> : null}
        {addressLine ? (
          <div
            className={`inline-flex max-w-full items-start gap-1 rounded-lg px-2 py-1 text-[10px] font-medium leading-snug ${addressBadgeClass}`}
          >
            <MapPin size={11} className="mt-0.5 shrink-0 text-amber-300/90" aria-hidden />
            <span className="min-w-0 break-words">{addressLine}</span>
          </div>
        ) : null}
        <GuinListingRatingStars rating={rating} className="w-full justify-center" />
      </div>
    </div>
  );
}

export function TradeListingDetailMap({
  address,
  item,
  chrome,
  noTopMargin,
}: {
  address?: string;
  /** 목록 API에 `address` 가 없을 때 recruitWork*·summary 등으로 fallback */
  item?: Record<string, unknown> | null;
  chrome?: 'listingDetail' | 'default';
  /** 상단 여백(space-y-5) 없이 지도만 붙일 때 */
  noTopMargin?: boolean;
}) {
  const displayAddr = (
    String(address || '').trim() ||
    (item ? resolveStorePropertyListingMapAddress(item) : '')
  ).trim();
  const geocodeAddr = (
    item ? resolveStorePropertyListingGeocodeAddress(item) : displayAddr
  ).trim() || displayAddr;
  return (
    <div className={noTopMargin ? undefined : 'mt-4'}>
      <div className={MOBILE_TRADE_DETAIL_MAP_FRAME_CLASS}>
        <div className="ilkkun-double-frame-inner">
          {displayAddr && displayAddr !== '\uBBF8\uC815' ? (
            <JobLocationMap
              address={displayAddr}
              geocodeAddress={geocodeAddr}
              height={ILKKUN_MAP_SLOT_HEIGHT}
              className="relative isolate w-full min-h-[300px] min-w-0"
              chrome={chrome === 'listingDetail' ? 'listingDetail' : undefined}
              infoBadgeLabel={chrome === 'listingDetail' ? '\uB3C4\uCC29\uC9C0' : undefined}
            />
          ) : (
            <div
              className="flex items-center justify-center text-[11px] text-white/40"
              style={{ height: ILKKUN_MAP_SLOT_HEIGHT }}
            >
              주소가 없어 지도를 표시할 수 없습니다.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailActionFooterShell({
  embedded,
  children,
  ringClass = 'ring-white/[0.05]',
}: {
  embedded?: boolean;
  children: React.ReactNode;
  ringClass?: string;
}) {
  if (embedded) {
    return <div className={`${MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL}`}>{children}</div>;
  }
  const shell = (
    <div className={`${MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL} rounded-[1.35rem] border border-white/45 bg-gradient-to-b from-slate-900/92 via-slate-950/96 to-[#070b12] p-2.5 shadow-[0_24px_56px_-28px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ${ringClass} backdrop-blur-md`}>{children}</div>
  );
  return <div className="mt-4 space-y-2 w-full">{shell}</div>;
}

export function TradeListingDetailOwnerFooter({
  onClose,
  onEdit,
  onDelete,
  deleteDisabled = false,
  deleteDisabledReason,
  editDisabled = false,
  editDisabledReason,
  embedded = false,
}: {
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  deleteDisabled?: boolean;
  deleteDisabledReason?: string;
  editDisabled?: boolean;
  editDisabledReason?: string;
  embedded?: boolean;
}) {
  return (
    <DetailActionFooterShell embedded={embedded}>
      <div className="grid w-full grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className={`${STORE_DETAIL_FOOTER_BTN} border-white/30 bg-transparent text-white/88 hover:border-white/45 hover:bg-white/[0.06]`}
            aria-label="닫기"
          >
            <X
              size={STORE_DETAIL_FOOTER_ICON_SIZE}
              className="text-white/70 transition-colors group-hover:text-white/95"
              strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
            />
            <span className="font-bold text-white/72 group-hover:text-white/92">닫기</span>
          </button>
          <button
            type="button"
            disabled={deleteDisabled}
            title={deleteDisabled ? deleteDisabledReason : undefined}
            onClick={() => {
              if (deleteDisabled) return;
              onDelete();
            }}
            className={`${STORE_DETAIL_FOOTER_BTN} ${
              deleteDisabled
                ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25'
                : 'border-rose-300/40 bg-rose-400/[0.08] text-rose-100 hover:border-rose-300/55 hover:bg-rose-400/[0.12]'
            }`}
            aria-label="삭제"
          >
            <Trash2
              size={STORE_DETAIL_FOOTER_ICON_SIZE}
              className={
                deleteDisabled
                  ? 'text-white/20'
                  : 'text-rose-300/70 transition-colors group-hover:text-rose-200/95'
              }
              strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
            />
            <span
              className={
                deleteDisabled
                  ? 'font-bold text-white/25'
                  : 'font-bold text-rose-200/65 group-hover:text-rose-100/90'
              }
            >
              {deleteDisabled ? '삭제 불가' : '삭제'}
            </span>
          </button>
          <button
            type="button"
            disabled={editDisabled}
            title={editDisabled ? editDisabledReason : undefined}
            onClick={() => {
              if (editDisabled) return;
              onEdit();
            }}
            className={`${STORE_DETAIL_FOOTER_BTN} ${
              editDisabled
                ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25'
                : 'border-sky-300/40 bg-sky-400/[0.08] text-sky-100 hover:border-sky-300/55 hover:bg-sky-400/[0.12]'
            }`}
            aria-label="수정"
          >
            <Pencil
              size={STORE_DETAIL_FOOTER_ICON_SIZE}
              className={
                editDisabled
                  ? 'text-white/20'
                  : 'text-sky-300/70 transition-colors group-hover:text-sky-200/95'
              }
              strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
            />
            <span
              className={
                editDisabled
                  ? 'font-bold text-white/25'
                  : 'font-bold text-sky-200/65 group-hover:text-sky-100/90'
              }
            >
              수정
            </span>
          </button>
        </div>
    </DetailActionFooterShell>
  );
}

export function RecruitListingDetailMatchFooter({
  embedded = false,
  onClose,
  onMatch,
  matchDisabledReason,
  matchDisabledButtonLabel,
  showMatchDisabledLabel,
  buttonLabel,
}: {
  embedded?: boolean;
  onClose: () => void;
  onMatch: () => void;
  matchDisabledReason?: string;
  matchDisabledButtonLabel: string;
  showMatchDisabledLabel: boolean;
  buttonLabel: string;
}) {
  return (
    <DetailActionFooterShell embedded={embedded} ringClass="ring-cyan-500/[0.07]">
      <div className="grid w-full grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={onClose}
          className={`${STORE_DETAIL_FOOTER_BTN} border-white/30 bg-transparent text-white/88 hover:border-white/45 hover:bg-white/[0.06]`}
          aria-label="닫기"
        >
          <X
            size={STORE_DETAIL_FOOTER_ICON_SIZE}
            className="text-white/70 transition-colors group-hover:text-white/95"
            strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
          />
          <span className="font-bold text-white/72 group-hover:text-white/92">닫기</span>
        </button>
        <button
          type="button"
          disabled={!!matchDisabledReason}
          title={matchDisabledReason || undefined}
          onClick={() => {
            if (matchDisabledReason) return;
            onMatch();
          }}
          className={`relative col-span-3 flex min-h-[3rem] h-12 items-center justify-center gap-2 overflow-hidden rounded-xl border py-3 text-[14px] font-semibold tracking-wide backdrop-blur-md transition-[transform,background-color,border-color] active:scale-[0.99] ${
            matchDisabledReason
              ? 'cursor-not-allowed border-white/12 bg-white/[0.02] text-white/28 shadow-none'
              : 'border-cyan-300/45 bg-cyan-400/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
          }`}
        >
          {!matchDisabledReason ? (
            <>
              <span
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_80%_at_50%_0%,rgba(34,211,238,0.09),transparent_55%)]"
                aria-hidden
              />
              <span
                className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-400/25 to-transparent"
                aria-hidden
              />
              <span
                className="pointer-events-none absolute inset-y-0 left-1 z-[2] flex items-center gap-0"
                aria-hidden
              >
                <ChevronRight size={14} strokeWidth={2.75} className="text-cyan-200/95" />
              </span>
              <span
                className="pointer-events-none absolute inset-y-0 right-1 z-[2] flex items-center"
                aria-hidden
              >
                <ChevronLeft size={14} strokeWidth={2.75} className="text-cyan-200/95" />
              </span>
            </>
          ) : null}
          <Handshake
            size={19}
            className="relative z-[3] shrink-0 text-cyan-100/90"
            strokeWidth={2.25}
          />
          <span className="relative z-[3] text-white/95">
            {showMatchDisabledLabel ? matchDisabledButtonLabel : buttonLabel}
          </span>
        </button>
      </div>
    </DetailActionFooterShell>
  );
}

export function ErrandListingDetailOwnerFooter({
  embedded = false,
  onClose,
  onEdit,
  onDelete,
  editDisabled = false,
  deleteDisabled = false,
}: {
  embedded?: boolean;
  onClose: () => void;
  onEdit: () => void;
  /** 등록 글 삭제(등록자 상세) */
  onDelete: () => void;
  editDisabled?: boolean;
  deleteDisabled?: boolean;
}) {
  return (
    <DetailActionFooterShell embedded={embedded} ringClass="ring-amber-500/[0.07]">
      <div className="grid w-full min-w-0 grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onClose}
          className={`${STORE_DETAIL_FOOTER_BTN} border-white/30 bg-transparent text-white/88 hover:border-white/45 hover:bg-white/[0.06]`}
          aria-label="닫기"
        >
          <X
            size={STORE_DETAIL_FOOTER_ICON_SIZE}
            className="text-white/70 transition-colors group-hover:text-white/95"
            strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
          />
          <span className="font-bold text-white/72 group-hover:text-white/92">닫기</span>
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={editDisabled}
          className={`${STORE_DETAIL_FOOTER_BTN} ${
            editDisabled
              ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25'
              : 'border-sky-300/40 bg-sky-400/[0.08] text-sky-100 hover:border-sky-300/55 hover:bg-sky-400/[0.12]'
          }`}
          aria-label="수정"
        >
          <Pencil
            size={STORE_DETAIL_FOOTER_ICON_SIZE}
            className={
              editDisabled
                ? 'text-white/20'
                : 'text-sky-300/70 transition-colors group-hover:text-sky-200/95'
            }
            strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
          />
          <span className="font-bold text-sky-200/65 group-hover:text-sky-100/90">수정</span>
        </button>
        <button
          type="button"
          disabled={deleteDisabled}
          onClick={() => {
            if (deleteDisabled) return;
            onDelete();
          }}
          className={`${STORE_DETAIL_FOOTER_BTN} ${
            deleteDisabled
              ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25'
              : 'border-rose-300/40 bg-rose-400/[0.08] text-rose-100 hover:border-rose-300/55 hover:bg-rose-400/[0.12]'
          }`}
          aria-label="삭제"
        >
          <Trash2
            size={STORE_DETAIL_FOOTER_ICON_SIZE}
            className={
              deleteDisabled
                ? 'text-white/20'
                : 'text-rose-300/70 transition-colors group-hover:text-rose-200/95'
            }
            strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
          />
          <span className="font-bold text-rose-200/65 group-hover:text-rose-100/90">삭제</span>
        </button>
      </div>
    </DetailActionFooterShell>
  );
}

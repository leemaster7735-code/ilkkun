import React from 'react';
import { Trash2 } from 'lucide-react';
import type { Banner } from '../../../types';
import { displayBannerManagementNo } from '../../../services/banners/bannerManagementNo';
import {
  BANNER_ADMIN_FIELD_CHARS,
  bannerAdminBadgeMinStyle,
} from '../utils/bannerAdminFieldSizing';

type Props = {
  banner: Banner;
  /** 상단배너 / 하단배너 등 — No·관리번호·삭제와 같은 줄 */
  slotBadge?: string;
  slotBadgeClassName?: string;
  canDelete?: boolean;
  onDelete?: () => void;
};

/** 광고관리메인·배너광고 공통 — No / 관리번호 / (슬롯) / 삭제 가로 한 줄 (스크롤 없음) */
export default function BannerAdminPreviewBadges({
  banner,
  slotBadge,
  slotBadgeClassName = 'bg-blue-500/20 text-white border-blue-500/30',
  canDelete = false,
  onDelete,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span
        className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded border border-white/10 bg-white/5 px-2 text-[10px] font-semibold tabular-nums text-white"
        title="저장 시 구역별 자동 번호"
        style={bannerAdminBadgeMinStyle(BANNER_ADMIN_FIELD_CHARS.orderNo + 2)}
      >
        No.{banner.order || 0}
      </span>
      <span
        className="inline-flex h-7 max-w-full min-w-0 items-center whitespace-nowrap rounded border border-cyan-500/20 bg-cyan-500/10 px-2 text-[10px] font-bold text-cyan-300"
        title="등록일(시작일) YYYYMMDD + 영문·숫자 7자리 — 앱 미노출"
        style={bannerAdminBadgeMinStyle(BANNER_ADMIN_FIELD_CHARS.managementNo + 4)}
      >
        <span className="shrink-0 text-cyan-400/80">관리번호</span>
        <span className="ml-1 min-w-0 truncate font-mono tabular-nums tracking-tight text-white">
          {displayBannerManagementNo(banner)}
        </span>
      </span>
      {slotBadge ? (
        <span
          className={`inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded border px-2 text-[10px] font-bold ${slotBadgeClassName}`}
          style={bannerAdminBadgeMinStyle(BANNER_ADMIN_FIELD_CHARS.slotBadge)}
        >
          {slotBadge}
        </span>
      ) : null}
      {canDelete && onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-red-500/25 bg-red-500/10 text-red-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
          title="배너 삭제"
        >
          <Trash2 size={14} />
        </button>
      ) : null}
    </div>
  );
}

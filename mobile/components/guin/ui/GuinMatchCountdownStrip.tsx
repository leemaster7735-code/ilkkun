import React from 'react';
import { Clock } from 'lucide-react';
import { resolveRecruitMatchWindowEndMs } from '@ilkkun/api';
import DomCountdownText from '../../mobile/common/DomCountdownText';
import {
  isRecruitMatchFullyComplete,
  isRecruitMatchPendingStatus,
} from '../../../services/guin/guinMatchProgressStatus';
import { GUIN_LIVE_MATCH_ACTIVE_STATUSES } from '../../../services/guin/guinUiCanonical';

export type RecruitMatchCountdownStripProps = {
  matchRow: Record<string, unknown> | null | undefined;
  /** 등록자·신청자 동일 만료 시각 — 원글 스냅샷 */
  originRow?: Record<string, unknown> | null;
  /** 등록자 화면 문구 */
  isOwner?: boolean;
  /** 매칭내역 악수 카드용 소형 */
  compact?: boolean;
  /** 00:00 도달 시 1회 (자동 취소·재조회 트리거) */
  onExpire?: () => void;
};

/** @deprecated — `@ilkkun/api` `resolveRecruitMatchWindowEndMs` 와 동일 SSOT */
export function resolveRecruitMatchExpiryMs(
  row: Record<string, unknown> | null | undefined,
  opts?: { originRow?: Record<string, unknown> | null },
): number {
  return resolveRecruitMatchWindowEndMs(row, {
    originRow: opts?.originRow ?? null,
    allowOriginFallback: false,
  });
}

function countdownActiveForStatus(st: string): boolean {
  if (!st) return false;
  if (isRecruitMatchPendingStatus(st)) return true;
  if (GUIN_LIVE_MATCH_ACTIVE_STATUSES.has(st)) return true;
  return st === '매칭중' || st === '일정협의중' || st === '확인중';
}

const STALE_GRACE_MS = 6 * 60 * 1000;

const RecruitMatchCountdownStrip: React.FC<RecruitMatchCountdownStripProps> = ({
  matchRow,
  originRow = null,
  isOwner = false,
  compact = false,
  onExpire,
}) => {
  const st = String((matchRow as { status?: string })?.status || '').trim();
  const expMsServer = Number((matchRow as { uiDeadlineAt?: number })?.uiDeadlineAt || 0);
  const expMs =
    Number.isFinite(expMsServer) && expMsServer > 0
      ? expMsServer
      : resolveRecruitMatchWindowEndMs(matchRow, {
          originRow,
          allowOriginFallback: false,
        });
  const show =
    !!matchRow &&
    expMs > 0 &&
    !isRecruitMatchFullyComplete(matchRow) &&
    countdownActiveForStatus(st);

  if (!show) return null;

  const digits = (
    <DomCountdownText
      endMs={expMs}
      onExpire={onExpire}
      staleGraceMs={STALE_GRACE_MS}
      className={
        compact
          ? 'font-mono text-[11px] font-black tabular-nums leading-none'
          : 'font-mono text-[36px] font-black tabular-nums leading-none tracking-wide'
      }
    />
  );

  if (compact) {
    return (
      <div
        className="mt-1 inline-flex w-full items-center justify-center rounded-2xl border border-amber-500/40 bg-transparent px-1.5 py-1 text-center text-amber-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center gap-1">
          <Clock size={10} className="opacity-80" />
          {digits}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full rounded-2xl border border-amber-500/40 bg-transparent px-4 py-5 text-center text-amber-200">
      <div className="mb-1.5 flex items-center justify-center gap-2">
        <Clock size={14} className="opacity-80" />
        <span className="text-[11px] font-bold tracking-wider opacity-80">
          {isOwner ? '매칭 승인 처리' : '매칭 승인 대기'}
        </span>
      </div>
      {digits}
      <div className="mt-2 text-[10px] opacity-65">
        {isOwner
          ? '30분 이내 일정·승인을 진행하지 않으면 매칭이 자동 취소됩니다.'
          : '등록자가 30분 이내 승인하지 않으면 매칭이 자동 취소됩니다.'}
      </div>
    </div>
  );
};

export default RecruitMatchCountdownStrip;

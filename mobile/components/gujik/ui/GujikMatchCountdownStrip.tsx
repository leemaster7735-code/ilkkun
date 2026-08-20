import React from 'react';
import { Clock } from 'lucide-react';
import DomCountdownText from '../../mobile/common/DomCountdownText';
import {
  isRecruitMatchFullyComplete,
  isRecruitMatchPendingStatus,
} from '../../../services/gujik/gujikMatchProgressStatus';
import { SEEKER_LIVE_MATCH_ACTIVE_STATUSES } from '../../../services/gujik/gujikUiCanonical';

export type RecruitMatchCountdownStripProps = {
  matchRow: Record<string, unknown> | null | undefined;
  /** 등록자 화면 문구 */
  isOwner?: boolean;
  /** 매칭내역 악수 카드용 소형 */
  compact?: boolean;
  /** 00:00 도달 시 1회 (자동 취소·재조회 트리거) */
  onExpire?: () => void;
};

/** matchWindowExpiresAt — ISO·epoch ms·초 단위 모두 허용, 없으면 matchedAt+30분 */
export function resolveRecruitMatchExpiryMs(
  row: Record<string, unknown> | null | undefined,
): number {
  if (!row) return 0;
  const raw = (row as { matchWindowExpiresAt?: unknown }).matchWindowExpiresAt;
  if (raw != null && raw !== '') {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw > 1e12 ? raw : raw * 1000;
    }
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) {
      return n > 1e12 ? n : n * 1000;
    }
    const parsed = new Date(String(raw)).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  const matchedRaw = (row as { matchedAt?: unknown }).matchedAt;
  if (matchedRaw != null && matchedRaw !== '') {
    if (typeof matchedRaw === 'number' && Number.isFinite(matchedRaw)) {
      const ms = matchedRaw > 1e12 ? matchedRaw : matchedRaw * 1000;
      if (ms > 0) return ms + 30 * 60 * 1000;
    } else {
      const parsed = new Date(String(matchedRaw)).getTime();
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed + 30 * 60 * 1000;
      }
    }
  }
  return 0;
}

function countdownActiveForStatus(st: string): boolean {
  if (!st) return false;
  if (isRecruitMatchPendingStatus(st)) return true;
  if (SEEKER_LIVE_MATCH_ACTIVE_STATUSES.has(st)) return true;
  return st === '매칭중' || st === '일정협의중' || st === '확인중';
}

const RecruitMatchCountdownStrip: React.FC<RecruitMatchCountdownStripProps> = ({
  matchRow,
  isOwner = false,
  compact = false,
  onExpire,
}) => {
  const st = String((matchRow as { status?: string })?.status || '').trim();
  const expMsServer = Number((matchRow as { uiDeadlineAt?: number })?.uiDeadlineAt || 0);
  const expMs =
    Number.isFinite(expMsServer) && expMsServer > 0
      ? expMsServer
      : resolveRecruitMatchExpiryMs(matchRow);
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
      staleGraceMs={6 * 60 * 1000}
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
        className="mt-1 w-full rounded-lg border border-amber-500/40 bg-slate-950/80 px-1.5 py-1 text-center text-amber-200"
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
    <div className="w-full rounded-2xl border-2 border-amber-500/40 bg-slate-900/80 px-4 py-5 text-center text-amber-200 shadow-xl">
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

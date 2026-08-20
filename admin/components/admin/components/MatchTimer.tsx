import React, { useState, useEffect } from 'react';
import { Timer } from 'lucide-react';
import { resolveRecruitMatchWindowEndMs } from '@ilkkun/api';
import { formatFullDateTime, formatKoreanDetailedDateTime } from '../utils/adminFormatters';

function formatShortMatchClock(isoString: string): string {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${mm}/${dd} ${hours}:${minutes}:${seconds}`;
  } catch {
    return '';
  }
}

const MatchTimer = ({
  dateStr,
  expiresAtIso,
  /** `inline`: 매칭 시각 + 남은 시간 한 줄 — 실시간매칭 행 중앙 정렬용 */
  /** `liveRow`: 접수일자·남은시간 한 줄(30분 안내 문구 없음) — 실시간매칭 전용 */
  /** `liveRowDetailed`: 한국식 장문 일시 + 남은시간 한 줄 — 완료조회 행과 동일 톤 */
  layout = 'stack',
  showCountdown = true,
}: {
  dateStr: string;
  /** 서버 `matchWindowExpiresAt` — 있으면 이 시각까지 카운트다운 */
  expiresAtIso?: string | null;
  layout?: 'stack' | 'inline' | 'liveRow' | 'liveRowDetailed';
  /** false면 접수 시각만 표시(실시간매칭 구인중/대기중 행) */
  showCountdown?: boolean;
}) => {
  const [timeLeft, setTimeLeft] = useState(0);
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (!showCountdown) {
      setTimeLeft(0);
      setIsExpired(false);
      return;
    }
    const endMs = resolveRecruitMatchWindowEndMs({
      matchWindowExpiresAt: expiresAtIso || undefined,
      matchedAt: dateStr,
      errandMatchRequestedAt: dateStr,
    });
    if (!Number.isFinite(endMs) || endMs <= 0) {
      setTimeLeft(0);
      setIsExpired(true);
      return;
    }

    const tick = () => {
      const diff = Math.floor((endMs - Date.now()) / 1000);
      if (diff <= 0) {
        setTimeLeft(0);
        setIsExpired(true);
        return false;
      }
      setTimeLeft(diff);
      setIsExpired(false);
      return true;
    };

    tick();
    const interval = setInterval(() => {
      if (!tick()) clearInterval(interval);
    }, 1000);

    return () => clearInterval(interval);
  }, [dateStr, expiresAtIso, showCountdown]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const shortWhen = formatShortMatchClock(dateStr);

  /** 실시간매칭 행 — 접수 시각 한 줄 전체(스크롤·말줄임 없음) */
  const liveRowDetailedShell =
    'admin-live-match-receipt-time inline-flex w-max max-w-none flex-nowrap items-center justify-center gap-x-1 overflow-visible text-[10px] font-bold tabular-nums leading-tight tracking-tight text-emerald-200/95';
  const liveRowDetailedLabel = 'shrink-0 whitespace-nowrap text-emerald-400/95';
  const liveRowDetailedWhen = 'shrink-0 whitespace-nowrap text-emerald-100/90';

  if (!showCountdown && (layout === 'liveRow' || layout === 'liveRowDetailed')) {
    const detailed = formatKoreanDetailedDateTime(dateStr);
    if (layout === 'liveRowDetailed') {
      return (
        <div className={liveRowDetailedShell} title="접수 시각">
          <span className={liveRowDetailedLabel}>접수</span>
          <span className={liveRowDetailedWhen}>{detailed}</span>
        </div>
      );
    }
    return (
      <div
        className="flex max-w-full flex-nowrap items-center justify-center gap-x-1.5 font-['Gugi'] text-[9px] tabular-nums leading-tight text-white/85"
        title="접수 시각"
      >
        <span className="shrink-0 font-semibold text-white/45">접수</span>
        <span className="max-w-[11rem] shrink truncate text-white/60">{formatFullDateTime(dateStr)}</span>
      </div>
    );
  }

  if (layout === 'inline') {
    return (
      <div
        className={`flex max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0 font-['Gugi'] text-[9px] tabular-nums ${
          isExpired ? 'text-red-400' : 'text-orange-300/95'
        }`}
        title="매칭 시점부터 30분 이내 처리"
      >
        <span className="shrink-0 text-white/35">매칭</span>
        <span className="max-w-[11rem] shrink truncate text-white/50">{shortWhen || formatFullDateTime(dateStr)}</span>
        <span className="shrink-0 text-white/25">·</span>
        {isExpired ? (
          <span className="shrink-0 font-bold text-red-400">30분 초과</span>
        ) : (
          <span className="flex shrink-0 items-center gap-0.5 font-bold">
            <Timer size={11} className="shrink-0 opacity-80" />
            <span className="text-orange-200">남음 {formattedTime}</span>
          </span>
        )}
      </div>
    );
  }

  if (layout === 'liveRow') {
    if (isExpired) {
      return (
        <div
          className="flex max-w-full flex-nowrap items-center justify-center gap-x-1.5 font-['Gugi'] text-[9px] tabular-nums leading-tight text-white/85"
          title="접수 시각"
        >
          <span className="shrink-0 font-semibold text-white/45">접수</span>
          <span className="max-w-[11rem] shrink truncate text-white/60">{formatFullDateTime(dateStr)}</span>
        </div>
      );
    }
    return (
      <div
        className={`flex max-w-full flex-nowrap items-center justify-center gap-x-1.5 gap-y-0 overflow-x-auto font-['Gugi'] text-[9px] tabular-nums leading-tight ${
          isExpired ? 'text-red-400' : 'text-white/85'
        }`}
        title="접수 시점 기준 남은 처리 시간"
      >
        <span className="shrink-0 font-semibold text-white/45">접수</span>
        <span className="max-w-[11rem] shrink truncate text-white/60">{formatFullDateTime(dateStr)}</span>
        <span className="shrink-0 text-white/25">·</span>
        {isExpired ? (
          <span className="shrink-0 font-bold text-red-400">기한 초과</span>
        ) : (
          <span className="flex shrink-0 items-center gap-0.5 font-bold text-orange-200/95">
            <Timer size={11} className="shrink-0 opacity-80" />
            <span>남음 {formattedTime}</span>
          </span>
        )}
      </div>
    );
  }

  if (layout === 'liveRowDetailed') {
    const detailed = formatKoreanDetailedDateTime(dateStr);
    if (isExpired) {
      return (
        <div className={liveRowDetailedShell} title="접수 시각">
          <span className={liveRowDetailedLabel}>접수</span>
          <span className={liveRowDetailedWhen}>{detailed}</span>
        </div>
      );
    }
    return (
      <div className={liveRowDetailedShell} title="접수 시점 기준 남은 처리 시간">
        <span className={liveRowDetailedLabel}>접수</span>
        <span className={liveRowDetailedWhen}>{detailed}</span>
        <span className="shrink-0 whitespace-nowrap text-emerald-500/55">·</span>
        {isExpired ? (
          <span className="shrink-0 whitespace-nowrap text-red-400">기한 초과</span>
        ) : (
          <span className="flex shrink-0 items-center gap-0.5 whitespace-nowrap text-emerald-100">
            <Timer size={11} className="shrink-0 text-emerald-400/90 opacity-90" />
            <span>남음 {formattedTime}</span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-[8px] font-bold uppercase tracking-wide text-orange-200/70">매칭 시점부터 30분</span>
      <span className="mb-0.5 text-[9px] font-['Gugi'] text-white/40">{formatFullDateTime(dateStr)}</span>
      <div
        className={`flex flex-col items-center gap-0.5 font-['Gugi'] ${
          isExpired ? 'text-red-500' : 'animate-pulse text-orange-400'
        }`}
      >
        {isExpired ? (
          <span className="text-xs font-bold">30분 초과 · 자동 취소</span>
        ) : (
          <>
            <span className="text-[9px] font-semibold text-white/45">남은 시간</span>
            <div className="flex items-center gap-1 text-sm font-bold tabular-nums">
              <Timer size={12} />
              {formattedTime}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MatchTimer;

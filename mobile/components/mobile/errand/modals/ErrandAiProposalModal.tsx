import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useMatchCountdownTick } from '../../../../hooks/useSharedSecondTick';
import ErrandNativeMapPoC from '../../../common/map/ErrandNativeMapPoC';
import type { ErrandProgressMapRoute } from '../../../common/map/ErrandProgressMultiRouteMap';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { serverNow } from '../../../../services/time/serverClock';
import {
    startErrandAiProposalLoop,
    stopErrandAiProposalLoop,
} from '../../../../services/ui/playRegistrationSound';
import { getErrandAiProposalId } from '../../../../services/errand/errandAiAutoDispatchRuntime';
import { getErrandAiProposalTimeoutMs } from '../../../../services/errand/errandAiDispatchConfigStore';
import { MobileListingDetailFooterDock } from '../../common/MobileListingDetailFooterDock';
import { readErrandEndpointCoords } from '../../../../services/errand/errandListingDisplay';

export type ErrandAiProposalModalProps = {
    open: boolean;
    job: Record<string, unknown> | null;
    onReject: () => void;
    onTimeout?: () => void;
    /** 전역 오버레이가 브라우저에 실제 paint 된 뒤에만 음향을 시작한다. */
    onPainted?: () => void;
    /** 신청자 제시 금액(숫자만); 빈 문자열 허용 — 매칭 시 서버 로직과 동일하게 처리 */
    onMatch: (applicantOfferDigits: string) => void | Promise<void>;
    /** 진행 중 + 현재 제안 경로(색상 페어) */
    mapRoutes?: ReadonlyArray<ErrandProgressMapRoute>;
};

function errandAddressLine(job: Record<string, unknown>, kind: 'departure' | 'destination'): string {
    if (kind === 'departure') {
        return [job.errandDepartureRoad, job.errandDepartureDetail].filter(Boolean).join(' ').trim();
    }
    return [job.errandDestinationRoad, job.errandDestinationDetail].filter(Boolean).join(' ').trim();
}

function errandBodyText(job: Record<string, unknown>): string {
    const m = String(job.message || '').trim();
    const c = String(job.comment || '').trim();
    return m || c || '';
}

const AiProposalCountdownRing = memo(function AiProposalCountdownRing({
    remainSec,
    totalSec,
}: {
    remainSec: number;
    totalSec: number;
}) {
    const total = Math.max(1, totalSec);
    const clamped = Math.max(0, Math.min(total, remainSec));
    const ratio = clamped / total;
    const r = 34;
    const c = 2 * Math.PI * r;
    const dash = c * ratio;
    const urgent = clamped <= 10;

    return (
        <div
            className="errand-ai-countdown-ring pointer-events-none absolute right-3 top-[max(env(safe-area-inset-top),0.65rem)] z-[5] flex flex-col items-center"
            aria-live="polite"
            aria-label={`응답 남은 시간 ${clamped}초`}
        >
            {/* backdrop-blur 는 매초 카운트다운 갱신마다 재합성돼 발열 원인 — 불투명 배경 */}
            <div className="relative flex h-[88px] w-[88px] items-center justify-center rounded-full border border-white/10 bg-slate-950/95">
                <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 88 88" aria-hidden>
                    <defs>
                        <linearGradient id="errandAiCountdownGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor={urgent ? '#fb7185' : '#67e8f9'} />
                            <stop offset="100%" stopColor={urgent ? '#ef4444' : '#22d3ee'} />
                        </linearGradient>
                    </defs>
                    <circle
                        className="errand-ai-countdown-ring__track"
                        cx="44"
                        cy="44"
                        r={r}
                        fill="none"
                        strokeWidth="4"
                    />
                    <circle
                        className="errand-ai-countdown-ring__progress"
                        cx="44"
                        cy="44"
                        r={r}
                        fill="none"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={`${dash} ${c}`}
                    />
                </svg>
                <span
                    className={`errand-digital-countdown errand-ai-countdown-lcd relative text-[34px] font-bold leading-none tabular-nums tracking-[0.08em] ${
                        urgent ? 'text-rose-400' : 'text-cyan-200'
                    }`}
                >
                    {String(clamped).padStart(2, '0')}
                </span>
            </div>
            <span className="mt-1 rounded-full border border-white/10 bg-black/45 px-2 py-0.5 text-[9px] font-bold tracking-[0.14em] text-white/75">
                SEC
            </span>
        </div>
    );
});

/** 1초 틱을 링·타임아웃에만 가둬 지도·거절/매칭 패널이 매초 리렌더되지 않게 한다 */
const AiProposalCountdownController = memo(function AiProposalCountdownController({
    open,
    timeoutMs,
    deadlineMs,
    onTimeout,
}: {
    open: boolean;
    timeoutMs: number;
    deadlineMs: number;
    onTimeout?: () => void;
}) {
    const countdownTick = useMatchCountdownTick(open);
    const timeoutFiredRef = useRef(false);
    const onTimeoutRef = useRef(onTimeout);
    onTimeoutRef.current = onTimeout;

    const remainSec = useMemo(() => {
        if (!open) return 0;
        if (deadlineMs <= 0) return Math.max(1, Math.floor(timeoutMs / 1000));
        return Math.max(0, Math.floor((deadlineMs - countdownTick) / 1000));
    }, [countdownTick, deadlineMs, open, timeoutMs]);

    useEffect(() => {
        timeoutFiredRef.current = false;
    }, [deadlineMs]);

    useEffect(() => {
        if (!open || deadlineMs <= 0 || remainSec > 0 || timeoutFiredRef.current) return;
        timeoutFiredRef.current = true;
        stopErrandAiProposalLoop();
        onTimeoutRef.current?.();
    }, [open, remainSec, deadlineMs]);

    return <AiProposalCountdownRing remainSec={remainSec} totalSec={Math.max(1, Math.floor(timeoutMs / 1000))} />;
});

const ErrandAiProposalModal: React.FC<ErrandAiProposalModalProps> = ({
    open,
    job,
    onReject,
    onTimeout,
    onMatch,
    onPainted,
    mapRoutes = [],
}) => {
    /** Wake Lock 제거 — AI 상세만으로 화면 고정하면 발열·배터리 부담 */
    const [offerDigits, setOfferDigits] = useState('');
    const [submittingMatch, setSubmittingMatch] = useState(false);
    const [deadlineMs, setDeadlineMs] = useState(0);
    /** PC 관리자 「제안 응답 시간」 — 제안이 열리는 시점 값으로 고정(진행 중 변경에 흔들리지 않게) */
    const [timeoutMs, setTimeoutMs] = useState(() => getErrandAiProposalTimeoutMs());
    const [painted, setPainted] = useState(false);
    const jobId = useMemo(() => getErrandAiProposalId(job), [job]);

    const title = useMemo(
        () => String(job?.errandTitle || job?.title || ERRAND_CATEGORY_CANONICAL).trim() || ERRAND_CATEGORY_CANONICAL,
        [job],
    );

    const departureAddr = job ? errandAddressLine(job, 'departure') : '';
    const destinationAddr = job ? errandAddressLine(job, 'destination') : '';
    const departureCoords = job ? readErrandEndpointCoords(job, 'departure') : null;
    const destinationCoords = job ? readErrandEndpointCoords(job, 'destination') : null;
    const body = job ? errandBodyText(job) : '';

    const posterDigits = useMemo(() => {
        if (!job) return '';
        return String(
            (job as any).errandCurrentOfferDigits ||
                (job as any).errandPriceDigits ||
                String(job.payAmount || '').replace(/\D/g, '') ||
                '',
        ).replace(/\D/g, '');
    }, [job]);
    const posterDisplay = posterDigits ? Number(posterDigits).toLocaleString('ko-KR') : '—';
    const jobStatus = String((job as any)?.status || (job as any)?.errandStatus || '').trim().toLowerCase();
    const matchInProgress =
        ['matched', 'in_progress', 'in-progress', 'matching', '매칭완료', '매칭확정', '진행중', '매칭중'].includes(jobStatus) ||
        (job as any)?.isMatching === true;

    /** 제안 열릴 때 항상 30초(관리자 proposalTimeoutSec)부터 — 서버 expiresAt 은 실제 TTL만 반영 */
    useLayoutEffect(() => {
        if (!open || !jobId) {
            setDeadlineMs(0);
            return;
        }
        const ms = getErrandAiProposalTimeoutMs();
        setTimeoutMs(ms);
        const serverExpiresRaw = job?.__errandDispatchExpiresAt;
        const serverExpiresMs = serverExpiresRaw
            ? new Date(String(serverExpiresRaw)).getTime()
            : NaN;
        const clientDeadline = serverNow() + ms;
        if (Number.isFinite(serverExpiresMs) && serverExpiresMs > serverNow()) {
            setDeadlineMs(Math.min(clientDeadline, serverExpiresMs));
        } else {
            setDeadlineMs(clientDeadline);
        }
    }, [open, jobId, job?.__errandDispatchExpiresAt]);

    useEffect(() => {
        if (!open) return;
        setOfferDigits(posterDigits);
    }, [open, jobId, posterDigits]);

    useEffect(() => {
        if (!open) {
            setPainted(false);
            return;
        }
        let cancelled = false;
        let raf1 = 0;
        let raf2 = 0;
        raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                if (cancelled) return;
                setPainted(true);
                onPainted?.();
            });
        });
        return () => {
            cancelled = true;
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [open, jobId, onPainted]);

    useEffect(() => {
        if (!open) {
            stopErrandAiProposalLoop();
            return;
        }
        if (!painted) return;
        startErrandAiProposalLoop();
        const onVis = () => {
            if (document.visibilityState === 'visible') {
                startErrandAiProposalLoop();
            } else {
                /** 백그라운드에서 TTS 루프 유지 금지 — 발열·배터리 */
                stopErrandAiProposalLoop();
            }
        };
        document.addEventListener('visibilitychange', onVis);
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            stopErrandAiProposalLoop();
        };
    }, [open, jobId, painted]);

    const handleRejectClick = () => {
        stopErrandAiProposalLoop();
        onReject();
    };

    const handleMatchClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        if (matchInProgress || submittingMatch || !offerDigits.replace(/\D/g, '')) return;
        stopErrandAiProposalLoop();
        setSubmittingMatch(true);
        try {
            await onMatch(offerDigits.replace(/\D/g, ''));
        } finally {
            setSubmittingMatch(false);
        }
    };

    if (!open || !job) return null;

    return (
        <div
            className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#030712]"
            style={{ pointerEvents: 'auto', contain: 'layout paint' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="errand-ai-proposal-title"
            data-errand-ai-proposal="1"
        >
            {/*
              지도 — ErrandNativeMapPoC 경유(격리 검증 SSOT).
              fullScreenNative=false → Native underlay 미사용, 내부 웹 지도(출발·도착·내위치)로 표시.
            */}
            <div className="absolute inset-0 z-0 bg-[#030712]">
                {mapRoutes.length > 0 ? (
                    <ErrandNativeMapPoC
                        routes={mapRoutes}
                        height="100%"
                        className="h-full min-h-full rounded-none border-0"
                        embedded={false}
                        mapInteractive
                        fullScreenNative={false}
                        enableUserGps
                    />
                ) : (
                    <ErrandNativeMapPoC
                        singleRoute={{
                            departureLine: departureAddr || undefined,
                            destinationLine: destinationAddr || departureAddr || '서울',
                            departureCoords,
                            destinationCoords,
                        }}
                        height="100%"
                        className="h-full min-h-full rounded-none border-0"
                        mapInteractive
                        fullScreenNative={false}
                        enableUserGps
                    />
                )}
            </div>

            <AiProposalCountdownController
                open={open}
                timeoutMs={timeoutMs}
                deadlineMs={deadlineMs}
                onTimeout={onTimeout}
            />

            {/* 하단 플로팅 — 래퍼는 투명, 각 카드·버튼만 배경 */}
            <div className="relative z-10 flex h-full min-h-0 flex-col pointer-events-none">
                <div className="min-h-0 flex-1" aria-hidden />

                <div className="pointer-events-auto flex max-h-[48vh] min-h-0 shrink-0 flex-col">
                    <div className="mx-auto mb-1 h-1 w-10 shrink-0 rounded-full bg-white/25" aria-hidden />
                    <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pb-2 pt-1">
                        <div className="space-y-2.5">
                            <div className="rounded-2xl border border-cyan-400/25 bg-slate-950/96 px-3.5 py-3">
                                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-cyan-200/90">
                                    AI 자동배차 · 의뢰내용
                                </p>
                                <h3
                                    id="errand-ai-proposal-title"
                                    className="mt-1 text-[16px] font-black leading-snug text-white"
                                >
                                    {title}
                                </h3>
                                <p className="mt-1 whitespace-pre-wrap text-[13px] leading-[1.55] text-white/88">
                                    {body || '—'}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-white/12 bg-slate-950/96 px-3 py-2.5">
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="min-w-0 rounded-xl border border-amber-400/35 bg-amber-950/70 px-2.5 py-1.5">
                                        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-amber-100/90">
                                            등록자제시금액
                                        </p>
                                        <div className="mt-1 flex items-end justify-end gap-1">
                                            <span className="truncate font-mono text-[15px] font-black tabular-nums text-amber-50">
                                                {posterDisplay}
                                            </span>
                                            <span className="shrink-0 text-[11px] font-black text-amber-100/90">원</span>
                                        </div>
                                    </div>

                                    <label className="min-w-0 rounded-xl border border-cyan-400/35 bg-sky-950/70 px-2.5 py-1.5">
                                        <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-cyan-100/90">
                                            신청자제시금액
                                        </span>
                                        <div className="mt-1 flex items-end justify-end gap-1">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete="off"
                                                placeholder="금액 입력"
                                                value={
                                                    offerDigits
                                                        ? Number(offerDigits.replace(/\D/g, '') || '0').toLocaleString('ko-KR')
                                                        : ''
                                                }
                                                onChange={(e) => {
                                                    const digits = String(e.target.value || '')
                                                        .replace(/\D/g, '')
                                                        .slice(0, 12);
                                                    setOfferDigits(digits);
                                                }}
                                                className="min-w-0 flex-1 bg-transparent text-right font-mono text-[15px] font-black tabular-nums text-white outline-none placeholder:text-white/50"
                                            />
                                            <span className="shrink-0 text-[11px] font-black text-cyan-100/90">원</span>
                                        </div>
                                    </label>
                                </div>
                                <p className="mt-2 text-[10px] leading-snug text-white/55">
                                    신청자제시금액에는 등록자제시금액이 자동 입력되며, 필요하면 수정할 수 있습니다.
                                </p>
                            </div>
                        </div>
                    </div>

                    <MobileListingDetailFooterDock className="!mt-0 shrink-0">
                        <div className="grid w-full grid-cols-2 gap-1.5">
                            <button
                                type="button"
                                onClick={handleRejectClick}
                                aria-label="닫기"
                                title="닫으면 이 오퍼는 거절되고 다음 라이더에게 전달됩니다"
                                className="flex h-12 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-white/28 bg-white/[0.045] px-2 text-[15px] font-black text-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md transition active:scale-[0.99]"
                            >
                                <X size={17} strokeWidth={2.5} className="shrink-0 text-white/70" />
                                닫기
                            </button>
                            <button
                                type="button"
                                disabled={matchInProgress || submittingMatch || !offerDigits.replace(/\D/g, '')}
                                onClick={handleMatchClick}
                                className={`flex h-12 w-full min-w-0 items-center justify-center rounded-xl border-2 px-2 text-[14px] font-black transition active:scale-[0.99] ${
                                    matchInProgress || submittingMatch || !offerDigits.replace(/\D/g, '')
                                        ? 'cursor-not-allowed border-white/25 bg-white/[0.06] text-white/45'
                                        : 'border-cyan-300/45 bg-cyan-400/[0.1] text-cyan-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md'
                                }`}
                            >
                                {matchInProgress
                                    ? '심부름 매칭 진행 중'
                                    : submittingMatch
                                      ? '매칭 신청 중…'
                                      : '심부름매칭'}
                            </button>
                        </div>
                    </MobileListingDetailFooterDock>
                </div>
            </div>
        </div>
    );
};

export default memo(ErrandAiProposalModal);

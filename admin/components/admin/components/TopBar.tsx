import React, { useState, useEffect } from 'react';
import { Search, Clock, User, Building2, Footprints, MessageCircle, Gavel, Archive } from 'lucide-react';
import { AdminGrade } from '../../../types';
import { GRADE_THEME } from '../styles/adminTheme';
import NotificationBell from '../../common/NotificationBell';
import type { AdminTopBarCounts, MatchingTypeKey } from '../../../services/admin/adminJobCounts';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

const MATCHING_TYPE_KEYS: MatchingTypeKey[] = ['구인', '구직', '일당', '아르바이트'];

interface TopBarProps {
    adminId: string;
    adminGrade: AdminGrade;
    topBarCounts?: AdminTopBarCounts | null;
    pendingApproval?: number;
    /** 금일 관리자 승인(activatedAt 기준) */
    approvedToday?: number;
    /** 금일 가입 신청(승인대기 목록 기준) — 당일 변화 시 테두리 효과 */
    pendingSignupToday?: number;
    /** 상황판 박스 클릭 시 사이드바 탭과 동일하게 페이지 이동 */
    onNavigate?: (tabKey: string) => void;
}

type IconTone = {
    ring: string;
    border: string;
    bg: string;
    glow: string;
    icon: string;
};

const TONE: Record<'estate' | 'errand' | 'community' | 'pending' | 'transfer' | 'auction', IconTone> = {
    estate: {
        ring: 'ring-amber-400/35',
        border: 'border-amber-400/45',
        bg: 'bg-amber-500/10',
        glow: 'shadow-[0_0_14px_rgba(245,158,11,0.22)]',
        icon: 'text-amber-200',
    },
    errand: {
        ring: 'ring-lime-400/30',
        border: 'border-lime-400/40',
        bg: 'bg-lime-500/10',
        glow: 'shadow-[0_0_14px_rgba(163,230,53,0.2)]',
        icon: 'text-lime-200',
    },
    community: {
        ring: 'ring-emerald-400/30',
        border: 'border-emerald-400/40',
        bg: 'bg-emerald-500/10',
        glow: 'shadow-[0_0_14px_rgba(52,211,153,0.2)]',
        icon: 'text-emerald-200',
    },
    pending: {
        ring: 'ring-rose-400/35',
        border: 'border-rose-400/45',
        bg: 'bg-rose-500/10',
        glow: 'shadow-[0_0_14px_rgba(251,113,133,0.2)]',
        icon: 'text-rose-200',
    },
    transfer: {
        ring: 'ring-amber-300/30',
        border: 'border-amber-300/40',
        bg: 'bg-amber-500/10',
        glow: 'shadow-[0_0_14px_rgba(251,191,36,0.2)]',
        icon: 'text-amber-200',
    },
    auction: {
        ring: 'ring-violet-400/30',
        border: 'border-violet-400/40',
        bg: 'bg-violet-500/10',
        glow: 'shadow-[0_0_14px_rgba(167,139,250,0.2)]',
        icon: 'text-violet-200',
    },
};

function MetricDualBody({
    leftLabel,
    rightLabel,
    leftNum,
    rightNum,
    leftClass = 'text-white',
    rightClass = 'text-white',
}: {
    leftLabel: string;
    rightLabel: string;
    leftNum: number;
    rightNum: number;
    leftClass?: string;
    rightClass?: string;
}) {
    return (
        <div className="topbar-metric-card__body topbar-metric-card__body--dual">
            <div className="topbar-metric-card__dual-col">
                <span className="topbar-metric-card__dual-label">{leftLabel}</span>
                <p className={`font-['Gugi'] text-xl font-bold tabular-nums leading-none md:text-2xl ${leftClass}`}>
                    {leftNum}
                </p>
            </div>
            <div className="topbar-metric-card__dual-col">
                <span className="topbar-metric-card__dual-label">{rightLabel}</span>
                <p className={`font-['Gugi'] text-xl font-bold tabular-nums leading-none md:text-2xl ${rightClass}`}>
                    {rightNum}
                </p>
            </div>
        </div>
    );
}

function MetricIconBox({
    tone,
    children,
}: {
    tone: IconTone;
    children: React.ReactNode;
}) {
    return (
        <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${tone.border} ${tone.bg} ${tone.ring} ring-1 ${tone.glow}`}
        >
            <span className={tone.icon}>{children}</span>
        </span>
    );
}

const TopBar: React.FC<TopBarProps> = ({
    adminId,
    adminGrade,
    topBarCounts = null,
    pendingApproval = 0,
    approvedToday = 0,
    pendingSignupToday = 0,
    onNavigate,
}) => {
    const goTab = (tabKey: string): React.MouseEventHandler<HTMLDivElement> => (e) => {
        if (!onNavigate) return;
        // 카드 안의 인터랙티브 요소 클릭은 무시
        const target = e.target as HTMLElement;
        if (target.closest('input, button, a, select, textarea, [data-noclick]')) return;
        onNavigate(tabKey);
    };
    const interactiveCellClass = onNavigate
        ? ' cursor-pointer hover:scale-[1.02] hover:shadow-[0_18px_48px_rgba(0,0,0,0.55)] active:scale-[0.99]'
        : '';
    const [currentTime, setCurrentTime] = useState(new Date());

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const formatTime = (date: Date) => {
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        const hh = String(date.getHours()).padStart(2, '0');
        const min = String(date.getMinutes()).padStart(2, '0');
        const ss = String(date.getSeconds()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
    };

    const re = topBarCounts?.realEstate;
    const auctionTotal = topBarCounts?.productAuctionTotal ?? 0;
    const storeDeal = topBarCounts?.storeTransferTodayDeal ?? 0;
    const auctionDeal = topBarCounts?.productAuctionTodayDeal ?? 0;
    const storeReg = topBarCounts?.storeTransferTodayReg ?? 0;
    const auctionReg = topBarCounts?.productAuctionTodayReg ?? 0;
    const errandTotal = topBarCounts?.errandTotal ?? 0;
    const errandTodayReg = topBarCounts?.errandTodayReg ?? 0;
    const errandTodayCompleted = topBarCounts?.errandTodayCompleted ?? 0;
    const communityTotal = topBarCounts?.communityTotal ?? 0;
    const communityToday = topBarCounts?.communityToday ?? 0;

    const mt = topBarCounts?.matchingByType ?? {
        구인: 0,
        구직: 0,
        일당: 0,
        아르바이트: 0,
    };
    const mtToday = topBarCounts?.matchingTodayByType ?? {
        구인: 0,
        구직: 0,
        일당: 0,
        아르바이트: 0,
    };
    const mTotal = topBarCounts?.matchingInProgressTotal ?? 0;
    const goldIkun = MATCHING_TYPE_KEYS.some((k) => (mtToday[k] ?? 0) > 0);
    const goldErrand = errandTodayCompleted > 0 || errandTodayReg > 0;
    const goldCommunity = communityToday > 0;
    const goldPending = approvedToday > 0 || pendingSignupToday > 0;
    const goldStore = storeDeal > 0 || storeReg > 0;
    const goldAuction = auctionDeal > 0 || auctionReg > 0;

    const metricCell = (borderIdle: string) =>
        `group relative overflow-hidden rounded-2xl border min-h-[128px] h-full flex flex-col p-0 transition-all duration-300 w-full min-w-0 backdrop-blur-xl ${borderIdle} hover:border-[#6a9e5a]/45 bg-gradient-to-br from-[#07120c]/95 via-[#0a1810]/92 to-[#030806]/95 shadow-[inset_0_1px_0_rgba(143,224,106,0.08),0_12px_40px_rgba(0,0,0,0.45)] before:pointer-events-none before:absolute before:inset-0 before:rounded-2xl before:bg-[linear-gradient(125deg,rgba(143,224,106,0.06)_0%,transparent_42%,transparent_58%,rgba(0,0,0,0.15)_100%)] before:opacity-90`;

    return (
        <header className="relative shrink-0 overflow-hidden border-b border-[#4a8a52]/35 bg-[#060d09]/95 backdrop-blur-2xl">
            <div
                className="pointer-events-none absolute inset-0 opacity-[0.5]"
                style={{
                    backgroundImage: `
            linear-gradient(rgba(100,200,120,0.07) 1px, transparent 1px),
            linear-gradient(90deg, rgba(100,200,120,0.06) 1px, transparent 1px)
          `,
                    backgroundSize: '28px 28px',
                }}
            />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_85%_55%_at_50%_-8%,rgba(100,200,90,0.14),transparent_55%)]" />
            <div className="pointer-events-none absolute bottom-0 left-[10%] right-[10%] h-px bg-gradient-to-r from-transparent via-[#8fe06a]/50 to-transparent shadow-[0_0_18px_rgba(143,224,106,0.35)]" />

            <div className="relative flex flex-col gap-4 py-3.5 px-5 md:px-8">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between xl:gap-6">
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3 sm:flex-row sm:items-center sm:gap-5">
                        <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                            <div className="flex items-center gap-3">
                                <span
                                    className="h-2 w-2 shrink-0 rounded-full bg-[#8fe06a] shadow-[0_0_14px_#8fe06a]"
                                    aria-hidden
                                />
                                <h1 className="font-['Gugi'] text-xl font-semibold tracking-[0.06em] text-white/95 sm:text-2xl md:text-3xl whitespace-nowrap">
                                    <span className="bg-gradient-to-r from-[#c8ff9a] via-[#e8ffe0] to-[#9dca88] bg-clip-text text-transparent">
                                        일꾼
                                    </span>
                                    <span className="mx-2 text-[#6a9e5a]/75 md:mx-3">·</span>
                                    <span className="font-medium tracking-wide text-[#e8f5e4] normal-case">실시간 현황</span>
                                </h1>
                            </div>
                            <p className="pl-[1.15rem] text-[11px] font-bold uppercase tracking-[0.12em] text-[#a8d4a0] sm:pl-0 sm:text-xs md:text-sm">
                                :: operation control · unit admin
                            </p>
                        </div>

                        <div className="relative min-w-0 flex-1 max-w-xl">
                            <Search
                                size={17}
                                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6a9e5a]/55"
                            />
                            <input
                                type="text"
                                placeholder="검색…"
                                className="h-11 w-full rounded-xl border border-[#3d6b47]/40 bg-black/35 pl-10 pr-3 text-[15px] md:text-base text-[#e8f5e4] placeholder:text-[#6a8a62]/55 shadow-[inset_0_1px_0_rgba(143,224,106,0.06)] backdrop-blur-md transition focus:border-[#8fe06a]/45 focus:outline-none focus:ring-1 focus:ring-[#8fe06a]/22"
                            />
                        </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3 sm:gap-4 xl:border-l xl:border-[#3d6b47]/40 xl:pl-6">
                        <div className="flex flex-col items-end gap-0.5">
                            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.16em] text-[#8fe06a]/88">
                                system clock
                            </span>
                            <div className="flex items-center gap-2 text-lg font-semibold tabular-nums tracking-tight text-[#e8f5e4] sm:text-xl">
                                <Clock size={20} className="shrink-0 text-[#8fe06a]/88" />
                                {formatTime(currentTime)}
                            </div>
                        </div>
                        <div className="hidden h-8 w-px bg-gradient-to-b from-transparent via-[#5a8a52]/35 to-transparent sm:block" />
                        <div className="flex items-center gap-2.5">
                            <NotificationBell userId={adminId} variant="admin" />
                            <div className="hidden flex-col items-end sm:flex">
                                <span className="text-[15px] font-semibold text-[#e8f5e4]">{adminId}</span>
                                <div className="flex items-center gap-1">
                                    <span className="text-[11px] uppercase tracking-wider text-[#a8d4a0]/85">Grade</span>
                                    <span
                                        className={`rounded border px-2 py-0.5 text-xs font-bold ${
                                            GRADE_THEME[adminGrade] || GRADE_THEME.C
                                        }`}
                                    >
                                        {adminGrade}
                                    </span>
                                </div>
                            </div>
                            <div className="rounded-full bg-gradient-to-br from-[#8fe06a] via-[#5cb85c] to-[#2d6a3e] p-[2px] shadow-[0_0_18px_rgba(143,224,106,0.35)]">
                                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#061208]">
                                    <User size={18} className="text-[#b8f0a0]" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className={`topbar-ilkun-strip w-full ${goldIkun ? 'topbar-metric--gold-delta' : ''}`}>
                    <div className="topbar-ilkun-strip__head">
                        <div className="topbar-ilkun-strip__title-block">
                            <span className="topbar-tac-glyph" aria-hidden />
                            <div className="min-w-0">
                                <h2 className="font-['Gugi'] text-base font-bold tracking-wide text-[#e8f5e4] md:text-lg">
                                    일꾼 합계
                                </h2>
                                <p className="mt-0.5 text-xs font-semibold leading-snug text-[#c8e8bc] md:text-sm">
                                    구인 · 구직 · 일당 · 아르바이트 매칭 진행 (종합)
                                </p>
                            </div>
                        </div>
                        <div className="topbar-ilkun-strip__stats">
                            {MATCHING_TYPE_KEYS.map((key) => (
                                <div key={key} className="topbar-ilkun-stat">
                                    <span className="topbar-ilkun-stat__label">{key}</span>
                                    <span className="topbar-ilkun-stat__num tabular-nums">{mt[key]}</span>
                                </div>
                            ))}
                            <div className="topbar-ilkun-stat topbar-ilkun-stat--total">
                                <span className="topbar-ilkun-stat__label">합계</span>
                                <span className="topbar-ilkun-stat__num tabular-nums text-[#f0fff0]">{mTotal}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid w-full grid-cols-2 items-stretch gap-2.5 md:grid-cols-3 md:gap-3 xl:grid-cols-6">
                    <div
                        role={onNavigate ? 'button' : undefined}
                        tabIndex={onNavigate ? 0 : undefined}
                        onClick={goTab('errand_info')}
                        onKeyDown={(e) => {
                            if (!onNavigate) return;
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('errand_info'); }
                        }}
                        className={`${metricCell('border-lime-500/30')}${interactiveCellClass} ${goldErrand ? 'topbar-metric--gold-delta' : ''}`}
                        title={`${ERRAND_CATEGORY_CANONICAL} 페이지로 이동`}
                    >
                        <div className="topbar-metric-card__head topbar-metric-card__head--lime">
                            <span className="topbar-tac-glyph" aria-hidden />
                            <MetricIconBox tone={TONE.errand}>
                                <Footprints size={17} strokeWidth={2.2} />
                            </MetricIconBox>
                            <span className="min-w-0 text-sm font-extrabold tracking-wide text-lime-100 md:text-base">
                                {ERRAND_CATEGORY_CANONICAL}
                            </span>
                        </div>
                        <MetricDualBody
                            leftLabel="등록"
                            rightLabel="금일완료"
                            leftNum={errandTotal}
                            rightNum={errandTodayCompleted}
                            leftClass="text-white"
                            rightClass="text-lime-100"
                        />
                    </div>

                    <div
                        role={onNavigate ? 'button' : undefined}
                        tabIndex={onNavigate ? 0 : undefined}
                        onClick={goTab('community_info')}
                        onKeyDown={(e) => {
                            if (!onNavigate) return;
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('community_info'); }
                        }}
                        className={`${metricCell('border-emerald-500/30')}${interactiveCellClass} ${goldCommunity ? 'topbar-metric--gold-delta' : ''}`}
                        title="커뮤니티 페이지로 이동"
                    >
                        <div className="topbar-metric-card__head topbar-metric-card__head--emerald">
                            <span className="topbar-tac-glyph" aria-hidden />
                            <MetricIconBox tone={TONE.community}>
                                <MessageCircle size={17} strokeWidth={2.2} />
                            </MetricIconBox>
                            <span className="min-w-0 text-sm font-extrabold tracking-wide text-emerald-100 md:text-base">
                                커뮤니티
                            </span>
                        </div>
                        <MetricDualBody
                            leftLabel="누적등록"
                            rightLabel="당일등록"
                            leftNum={communityTotal}
                            rightNum={communityToday}
                            leftClass="text-white"
                            rightClass="text-emerald-100"
                        />
                    </div>

                    <div
                        role={onNavigate ? 'button' : undefined}
                        tabIndex={onNavigate ? 0 : undefined}
                        onClick={goTab('new_members')}
                        onKeyDown={(e) => {
                            if (!onNavigate) return;
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('new_members'); }
                        }}
                        className={`${metricCell('border-rose-500/30')}${interactiveCellClass} ${goldPending ? 'topbar-metric--gold-delta' : ''}`}
                        title="신규가입(승인대기) 페이지로 이동"
                    >
                        <div className="topbar-metric-card__head topbar-metric-card__head--rose">
                            <span className="topbar-tac-glyph" aria-hidden />
                            <MetricIconBox tone={TONE.pending}>
                                <Clock size={17} strokeWidth={2.2} />
                            </MetricIconBox>
                            <span className="min-w-0 text-sm font-extrabold tracking-wide text-rose-100 md:text-base">
                                가입승인대기
                            </span>
                        </div>
                        <MetricDualBody
                            leftLabel="승인대기"
                            rightLabel="금일승인"
                            leftNum={pendingApproval}
                            rightNum={approvedToday}
                            leftClass="text-white"
                            rightClass="text-rose-100"
                        />
                    </div>

                    <div
                        role={onNavigate ? 'button' : undefined}
                        tabIndex={onNavigate ? 0 : undefined}
                        onClick={goTab('real_estate_info')}
                        onKeyDown={(e) => {
                            if (!onNavigate) return;
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('real_estate_info'); }
                        }}
                        className={`${metricCell('border-amber-400/28')}${interactiveCellClass} ${goldStore ? 'topbar-metric--gold-delta' : ''}`}
                        title="부동산등록 페이지로 이동"
                    >
                        <div className="topbar-metric-card__head topbar-metric-card__head--amber">
                            <span className="topbar-tac-glyph" aria-hidden />
                            <MetricIconBox tone={TONE.transfer}>
                                <Archive size={17} strokeWidth={2.2} />
                            </MetricIconBox>
                            <span className="min-w-0 text-sm font-extrabold tracking-wide text-amber-100 md:text-base">
                                부동산
                            </span>
                        </div>
                        <MetricDualBody
                            leftLabel="등록"
                            rightLabel="금일성사"
                            leftNum={re?.storeTransfer ?? 0}
                            rightNum={storeDeal}
                            leftClass="text-white"
                            rightClass="text-amber-100"
                        />
                    </div>

                    <div
                        role={onNavigate ? 'button' : undefined}
                        tabIndex={onNavigate ? 0 : undefined}
                        onClick={goTab('product_auction')}
                        onKeyDown={(e) => {
                            if (!onNavigate) return;
                            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('product_auction'); }
                        }}
                        className={`${metricCell('border-violet-500/28')}${interactiveCellClass} ${goldAuction ? 'topbar-metric--gold-delta' : ''}`}
                        title="상품판매등록 페이지로 이동"
                    >
                        <div className="topbar-metric-card__head topbar-metric-card__head--purple">
                            <span className="topbar-tac-glyph" aria-hidden />
                            <MetricIconBox tone={TONE.auction}>
                                <Gavel size={17} strokeWidth={2.2} />
                            </MetricIconBox>
                            <span className="min-w-0 text-sm font-extrabold tracking-wide text-violet-100 md:text-base">
                                상품판매
                            </span>
                        </div>
                        <MetricDualBody
                            leftLabel="등록"
                            rightLabel="금일성사"
                            leftNum={auctionTotal}
                            rightNum={auctionDeal}
                            leftClass="text-white"
                            rightClass="text-violet-100"
                        />
                    </div>
                </div>
            </div>
        </header>
    );
};

export default TopBar;

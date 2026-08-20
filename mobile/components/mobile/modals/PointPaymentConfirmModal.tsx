import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ChevronLeft, ChevronRight, Coins, Handshake, ShieldCheck, X } from 'lucide-react';
import {
  loadPointBalance,
  subscribePointBalance,
} from '../../../services/payment/paymentClientStore';
import { recruitApplySupplyVatTotal } from '../../../services/payment/menuFeeConfig';
import { syncWalletBalanceFromServer } from '../../../services/listingFee/registerListingPayment';

export type PointPaymentConfirmModalProps = {
  isOpen: boolean;
  /** 표시용 제목 — 호출부에서 `@ilkkun/errand-rules` 카테고리 상수 + 「신청 콜잡 결제」 패턴으로 넘김 */
  title: string;
  /** 표시용 부제 — 예: "매칭완료 시점에 실제 차감되며, 매칭 미완료 시 자동 환불됩니다." */
  subtitle?: string;
  /** 차감(예약) 포인트 */
  amount: number;
  /** 유료 시 확인 버튼 라벨 (기본: 결제) */
  confirmPaidLabel?: string;
  /** 0P(무료) 시 확인 버튼 라벨 — 미지정 시 `confirmPaidLabel` 또는 「매칭 진행」 */
  confirmFreeLabel?: string;
  /** 유료 시 금액 행 왼쪽 라벨 (기본: 결제 포인트) */
  paymentPointsLabel?: string;
  /** 호출자가 [결제] 클릭 시 실행할 작업. true 반환하면 모달 닫음. false/throw 시 그대로 유지(에러 표시). */
  onConfirm: () => Promise<boolean | void> | boolean | void;
  /** 결제 버튼 pointerdown 시점 제스처 훅 (오디오 unlock 등) */
  onConfirmPointerDown?: () => void;
  /** [취소] 또는 닫기 X 클릭 */
  onCancel: () => void;
  /**
   * - `recruitMatch` 구직매칭결제 — `amount`는 공급가(결재 포인트), 부가세 10%·최종 합계는 내부 계산.
   * - `feeCharge` 건당매칭비용 — 구분·비용·부가세·합계 4행을 표로 보여준다.
   * - `listingFee` 건당등록비 — 현재 포인트·결제 포인트·부가세·잔여 포인트 4행.
   */
  variant?: 'default' | 'recruitMatch' | 'feeCharge' | 'listingFee';
  /** `feeCharge` — 「구분」 행 값 (예: 구인·심부름) */
  categoryLabel?: string;
  /** `feeCharge` — 비용 행 라벨 (기본: 건당매칭비용) */
  feeRowLabel?: string;
};

/**
 * 메뉴별 등록·신청(콜잡) 시 노출하는 포인트 결제 확인 팝업.
 *
 * 디자인:
 *   ┌──────────────────────────────────┐
 *   │   ⓘ 「카테고리명 신청 콜잡 결제」      │
 *   │   매칭완료 시 차감 · 미완료 시 환불 │
 *   │   ────────────────────────────  │
 *   │   현재 포인트     12,500P        │
 *   │   결제 포인트     ▼   300P       │
 *   │   잔여 포인트     12,200P        │
 *   │   ────────────────────────────  │
 *   │   [   취소   ]   [    결제    ]  │
 *   └──────────────────────────────────┘
 *
 * 포인트 부족 시 [결제] 버튼 비활성화 + 「포인트 부족」 안내.
 */
const PointPaymentConfirmModal: React.FC<PointPaymentConfirmModalProps> = ({
  isOpen,
  title,
  subtitle,
  amount,
  confirmPaidLabel = '결제',
  confirmFreeLabel,
  paymentPointsLabel = '결제 포인트',
  onConfirm,
  onConfirmPointerDown,
  onCancel,
  variant = 'default',
  categoryLabel,
  feeRowLabel = '건당매칭비용',
}) => {
  const [balance, setBalance] = useState<number>(() => loadPointBalance());
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  /** 등록 버튼과 같은 탭이 결제확인을 관통하지 않도록 잠시 잠근다 */
  const [confirmArmed, setConfirmArmed] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmArmed(false);
      return;
    }
    setErrorMsg('');
    setConfirmArmed(false);
    /** 등록 버튼 탭이 결제확인을 관통하지 않도록(모바일 WebView ghost click) */
    const arm = window.setTimeout(() => setConfirmArmed(true), 900);
    void syncWalletBalanceFromServer().finally(() => {
      setBalance(loadPointBalance());
    });
    const off = subscribePointBalance(() => setBalance(loadPointBalance()));
    return () => {
      window.clearTimeout(arm);
      off();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  /** 건당비용 표는 공급가+부가세 계산·하단 버튼 톤을 구직매칭결제와 공유한다 */
  const feeChargeVariant = variant === 'feeCharge';
  /** 등록비 결제창 — 현재/결제/부가세/잔여 4행 (구직매칭결제와 같은 표) */
  const listingFeeVariant = variant === 'listingFee';
  const recruitMatch = variant === 'recruitMatch' || feeChargeVariant || listingFeeVariant;
  const supplyIn = Math.max(0, Math.floor(Number(amount) || 0));
  const { supply: supplyPts, vat: vatPts, total: totalDueRecruit } = recruitApplySupplyVatTotal(supplyIn);

  /** 기본 모달: `amount` = 차감 예정 포인트 한 줄 */
  const needDefault = supplyIn;
  const remainDefault = balance - needDefault;
  const insufficientDefault = remainDefault < 0;
  const isFreeDefault = needDefault === 0;

  const isFreeRecruit = totalDueRecruit === 0;
  const insufficientRecruit = balance < totalDueRecruit;
  const remainRecruit = balance - totalDueRecruit;

  const insufficient = recruitMatch ? insufficientRecruit : insufficientDefault;
  const isFree = recruitMatch ? isFreeRecruit : isFreeDefault;
  const freeConfirmLabel = confirmFreeLabel || confirmPaidLabel || '매칭 진행';
  const recruitMatchSubtitle =
    subtitle ||
    '결제 포인트는 매칭완료 시점에 실제 차감됩니다. 매칭 신청 취소·만료·미완료 시 예약 포인트는 자동 환불됩니다.';

  const handleConfirm = async () => {
    if (!confirmArmed || insufficient || busy) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const ok = await onConfirm();
      if (ok === false) {
        setBusy(false);
        return;
      }
      setBusy(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e || '결제 실패');
      setErrorMsg(msg);
      setBusy(false);
    }
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    (
      <div className="fixed inset-0 z-[300] flex items-end justify-center bg-black/65 backdrop-blur-sm px-3 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)]">
        <style>{`
          @keyframes pointPayPopupSlide {
            0% { transform: translateY(24px) scale(0.97); opacity: 0; }
            100% { transform: translateY(0) scale(1); opacity: 1; }
          }
        `}</style>
        <div
          role="dialog"
          aria-modal="true"
          className="relative mx-auto w-full max-w-[22rem] rounded-t-3xl border border-amber-400/35 bg-gradient-to-b from-slate-900 via-[#0c1424] to-slate-950 px-5 pb-4 pt-6 shadow-[0_-18px_64px_rgba(0,0,0,0.65)]"
          style={{ animation: 'pointPayPopupSlide 0.28s cubic-bezier(0.22,1,0.36,1) both' }}
        >
        <div className="absolute right-3 top-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full p-2 text-white/55 transition hover:bg-white/8 hover:text-white"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mb-3 flex items-center gap-2 pr-8">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-400/45 bg-amber-500/15 text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <Coins size={16} strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[14px] font-black tracking-tight text-white">{title}</h3>
            {recruitMatch ? (
              <p className="mt-0.5 text-[10px] leading-snug text-white/55">{recruitMatchSubtitle}</p>
            ) : subtitle ? (
              <p className="mt-0.5 text-[10px] leading-snug text-white/55">{subtitle}</p>
            ) : null}
          </div>
        </div>

        {feeChargeVariant ? (
          <div className="rounded-xl border border-white/25 bg-black/35 p-3">
            {categoryLabel ? (
              <>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">
                    구분
                  </span>
                  <span className="text-[13px] font-black text-white">{categoryLabel}</span>
                </div>
                <div className="my-2 border-t border-dashed border-white/10" />
              </>
            ) : null}
            <Row label={feeRowLabel} value={supplyPts} accent="amber" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row label="부가세 (10%)" value={vatPts} accent="white" />
            <div className="my-2 border-t border-white/20" />
            <Row label={`${feeRowLabel}합계`} value={totalDueRecruit} accent="amber" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row label="현재 포인트" value={balance} accent="white" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row
              label="잔여 포인트"
              value={remainRecruit}
              accent={insufficientRecruit ? 'rose' : 'cyan'}
            />
          </div>
        ) : recruitMatch ? (
          <div className="rounded-xl border border-white/25 bg-black/35 p-3">
            <Row label="현재 포인트" value={balance} accent="white" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row label="결제 포인트" value={supplyPts} accent="amber" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row label="부가세 (10%)" value={vatPts} accent="white" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row
              label="잔여 포인트"
              value={remainRecruit}
              accent={insufficientRecruit ? 'rose' : 'cyan'}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-white/25 bg-black/35 p-4">
            <Row label="현재 포인트" value={balance} accent="white" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row label={paymentPointsLabel} value={needDefault} accent="amber" prefix="-" />
            <div className="my-2 border-t border-dashed border-white/10" />
            <Row
              label="잔여 포인트"
              value={remainDefault}
              accent={insufficient ? 'rose' : 'cyan'}
            />
          </div>
        )}

        {recruitMatch && !insufficientRecruit && !isFreeRecruit ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/25 px-3 py-2.5 text-[11px] leading-snug text-emerald-100/85">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-300/90" />
            <span>
              {listingFeeVariant
                ? '「결제등록」을 누르면 포인트가 즉시 차감되고 결제가 완료된 뒤 등록됩니다. 등록비는 환급되지 않습니다.'
                : feeChargeVariant
                  ? '결제 즉시 포인트가 차감되고 결제 내역이 기록됩니다. 매칭 신청자가 신청을 취소하면 결제 포인트는 자동으로 환급됩니다.'
                  : '지금은 포인트가 예약(hold)되며, 매칭완료 시에만 최종 차감됩니다. 취소·만료·미완료 시 예약 포인트는 반환됩니다.'}
            </span>
          </div>
        ) : !recruitMatch && insufficient ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-950/35 px-3 py-2.5 text-[11px] leading-snug text-rose-100">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>포인트가 부족합니다. 충전 후 다시 시도해 주세요.</span>
          </div>
        ) : !recruitMatch && !insufficient && !isFree ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/25 px-3 py-2.5 text-[11px] leading-snug text-emerald-100/85">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-300/90" />
            <span>
              매칭완료 시점에만 실제 차감되며, 매칭 미완료·취소·만료 시 포인트는 자동 환불됩니다.
            </span>
          </div>
        ) : recruitMatch && insufficientRecruit ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-950/35 px-3 py-2.5 text-[11px] leading-snug text-rose-100">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>포인트가 부족합니다. 충전 후 다시 시도해 주세요.</span>
          </div>
        ) : null}

        {errorMsg ? (
          <p className="mt-2 text-center text-[11px] font-semibold text-rose-300">{errorMsg}</p>
        ) : null}

        {recruitMatch ? (
          <div className="mt-4 w-full rounded-[1.35rem] border border-white/20 bg-white/[0.03] p-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="grid w-full grid-cols-4 gap-2">
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="group col-span-1 flex min-h-[3.2rem] flex-col items-center justify-center gap-0.5 rounded-xl border border-white/25 bg-transparent py-2 text-[11px] font-semibold tracking-wide text-white/88 backdrop-blur-md transition-[transform,background-color,border-color] active:scale-[0.98] hover:border-white/40 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X
                  size={16}
                  className="text-white/70 transition-colors group-hover:text-white/95"
                  strokeWidth={2.1}
                />
                <span className="font-bold text-white/72 group-hover:text-white/92">취소</span>
              </button>
              <button
                type="button"
                onPointerDown={onConfirmPointerDown}
                onClick={() => void handleConfirm()}
                disabled={!confirmArmed || insufficient || busy}
                className={`relative col-span-3 flex min-h-[3.2rem] items-center justify-center gap-2 overflow-hidden rounded-xl border py-3 text-[15px] font-semibold tracking-wide backdrop-blur-md transition-[transform,filter,background-color] active:scale-[0.99] ${
                  !confirmArmed || insufficient || busy
                    ? 'pointer-events-none cursor-not-allowed border-white/15 bg-transparent text-white/28'
                    : 'recruit-detail-match-border-soft border-cyan-300/45 bg-cyan-400/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-cyan-400/[0.14]'
                }`}
              >
                {!insufficient && !busy ? (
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
                      <ChevronRight
                        size={14}
                        strokeWidth={2.75}
                        className="recruit-detail-match-chevron-l -mr-[9px] text-cyan-200/95"
                      />
                      <ChevronRight
                        size={14}
                        strokeWidth={2.75}
                        className="recruit-detail-match-chevron-l recruit-detail-match-chevron-l--1 -mr-[9px] text-cyan-200/95"
                      />
                      <ChevronRight
                        size={14}
                        strokeWidth={2.75}
                        className="recruit-detail-match-chevron-l recruit-detail-match-chevron-l--2 text-cyan-200/95"
                      />
                    </span>
                    <span
                      className="pointer-events-none absolute inset-y-0 right-1 z-[2] flex items-center gap-0"
                      aria-hidden
                    >
                      <ChevronLeft
                        size={14}
                        strokeWidth={2.75}
                        className="recruit-detail-match-chevron-r -ml-[9px] text-cyan-200/95"
                      />
                      <ChevronLeft
                        size={14}
                        strokeWidth={2.75}
                        className="recruit-detail-match-chevron-r recruit-detail-match-chevron-r--1 -ml-[9px] text-cyan-200/95"
                      />
                      <ChevronLeft
                        size={14}
                        strokeWidth={2.75}
                        className="recruit-detail-match-chevron-r recruit-detail-match-chevron-r--2 text-cyan-200/95"
                      />
                    </span>
                  </>
                ) : null}
                <Handshake
                  size={19}
                  className="relative z-[3] shrink-0 text-cyan-100/90"
                  strokeWidth={2.25}
                />
                <span className="relative z-[3] text-white/95">
                  {insufficient ? '포인트 부족' : busy ? '처리 중…' : isFree ? freeConfirmLabel : confirmPaidLabel}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="flex min-h-[3rem] items-center justify-center rounded-2xl border border-white/25 bg-transparent text-[14px] font-black text-white/85 backdrop-blur-md transition hover:bg-white/[0.07] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="button"
              onPointerDown={onConfirmPointerDown}
              onClick={() => void handleConfirm()}
              disabled={!confirmArmed || insufficient || busy}
              className={`relative flex min-h-[3rem] items-center justify-center overflow-hidden rounded-2xl border text-[14px] font-black backdrop-blur-md transition active:scale-[0.99] ${
                insufficient
                  ? 'pointer-events-none cursor-not-allowed border-red-500/30 bg-transparent text-red-400/80'
                  : !confirmArmed || busy
                    ? 'pointer-events-none cursor-not-allowed border-white/15 bg-transparent text-white/30'
                    : isFree
                      ? 'border-emerald-300/45 bg-emerald-400/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-emerald-400/[0.16]'
                      : 'border-amber-300/45 bg-amber-400/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-amber-400/[0.16]'
              }`}
            >
              {!insufficient && !busy ? (
                <span
                  className="pointer-events-none absolute inset-0 opacity-30"
                  style={{
                    background:
                      'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.4) 48%, transparent 62%)',
                  }}
                />
              ) : null}
              <span className="relative">{busy ? '처리 중…' : isFree ? freeConfirmLabel : confirmPaidLabel}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  ),
  document.body
);
};

function Row({
  label,
  value,
  accent,
  prefix = '',
}: {
  label: string;
  value: number;
  accent: 'white' | 'amber' | 'cyan' | 'rose';
  prefix?: string;
}) {
  const accentMap: Record<typeof accent, string> = {
    white: 'text-white',
    amber: 'text-amber-200',
    cyan: 'text-cyan-200',
    rose: 'text-rose-300',
  };
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">{label}</span>
      <span
        className={`font-mono text-[16px] font-black tabular-nums ${accentMap[accent]}`}
      >
        {prefix}
        {Math.max(-9999999, Math.floor(Number(value) || 0)).toLocaleString('ko-KR')}
        <span className="ml-0.5 text-[11px] font-bold opacity-70">P</span>
      </span>
    </div>
  );
}

export default PointPaymentConfirmModal;

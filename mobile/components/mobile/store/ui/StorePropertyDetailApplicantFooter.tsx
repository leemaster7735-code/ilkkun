import React, { useEffect, useState } from 'react';
import { Ban, ChevronDown, Handshake, MessageSquare, X } from 'lucide-react';
import { MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS } from '../../constants/mobileContentLayout';
import { MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL } from '../../common/mobileListingCardShell';
import { showAppAlert, showAppConfirm } from '../../../../services/ui/appAlertStore';
import {
  STORE_DETAIL_FOOTER_BTN,
  STORE_DETAIL_FOOTER_ICON_SIZE,
  STORE_DETAIL_FOOTER_ICON_STROKE,
} from './storeDetailFooterStyles';

export type StorePropertyDetailApplicantFooterProps = {
  hasMyProgress: boolean;
  progressBusy?: boolean;
  onClose: () => void;
  onStartProgress?: () => void;
  onCancelTransfer?: () => void;
  onOpenMessage?: () => void;
};

/** 부동산 상세 — 신청자: 닫기·승계진행 + 접기(진행취소·메세지) */
export function StorePropertyDetailApplicantFooter({
  hasMyProgress,
  progressBusy = false,
  onClose,
  onStartProgress,
  onCancelTransfer,
  onOpenMessage,
}: StorePropertyDetailApplicantFooterProps) {
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    if (hasMyProgress) setCollapsed(false);
  }, [hasMyProgress]);

  const handleStart = () => {
    if (hasMyProgress) {
      setCollapsed((v) => !v);
      return;
    }
    if (onStartProgress) {
      onStartProgress();
      return;
    }
    showAppAlert('승계 진행 기능을 준비 중입니다.');
  };

  const handleCancel = () => {
    if (!hasMyProgress) return;
    if (onCancelTransfer) {
      onCancelTransfer();
      return;
    }
    showAppConfirm('진행 중인 부동산 진행을 취소할까요?', {
      onYes: () => showAppAlert('진행 취소 기능은 곧 제공됩니다.'),
    });
  };

  const handleMessage = () => {
    if (!hasMyProgress) return;
    if (onOpenMessage) {
      onOpenMessage();
      return;
    }
    showAppAlert('채팅 탭에서 등록자와 대화할 수 있습니다.');
  };

  const disabledCls =
    'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25';

  return (
    <div className="w-full min-w-0 max-w-full space-y-0">
        <button
          type="button"
          onClick={() => hasMyProgress && setCollapsed((v) => !v)}
          aria-label={collapsed ? '승계 액션 메뉴 펼치기' : '승계 액션 메뉴 접기'}
          aria-expanded={hasMyProgress ? !collapsed : false}
          disabled={!hasMyProgress}
          className={`${MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS} ${
            !hasMyProgress ? 'cursor-default opacity-70' : ''
          }`}
        >
          <ChevronDown
            size={19}
            strokeWidth={2.5}
            className={`text-amber-200/95 transition-transform duration-300 ease-out ${
              !hasMyProgress || collapsed ? 'rotate-180' : 'rotate-0'
            }`}
            aria-hidden
          />
        </button>

      <div
        className={`-mt-0.5 grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          collapsed || !hasMyProgress ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className={`${MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL} pt-2`}>
            <div className="grid w-full grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCancel}
                disabled={!hasMyProgress}
                className={`${STORE_DETAIL_FOOTER_BTN} ${
                  hasMyProgress
                    ? 'border-rose-300/40 bg-rose-400/[0.08] text-rose-100 hover:border-rose-300/55 hover:bg-rose-400/[0.12]'
                    : disabledCls
                }`}
              >
                <Ban
                  size={STORE_DETAIL_FOOTER_ICON_SIZE}
                  strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
                  className={hasMyProgress ? 'text-rose-300/70' : 'text-white/20'}
                />
                <span className={`font-bold ${hasMyProgress ? 'text-rose-200/65' : 'text-white/25'}`}>
                  진행취소
                </span>
              </button>
              <button
                type="button"
                onClick={handleMessage}
                disabled={!hasMyProgress}
                className={`${STORE_DETAIL_FOOTER_BTN} ${
                  hasMyProgress
                    ? 'border-emerald-300/40 bg-emerald-400/[0.08] text-emerald-50 hover:border-emerald-300/55 hover:bg-emerald-400/[0.12]'
                    : disabledCls
                }`}
              >
                <MessageSquare
                  size={STORE_DETAIL_FOOTER_ICON_SIZE}
                  strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
                  className={hasMyProgress ? 'text-emerald-300/70' : 'text-white/20'}
                />
                <span className={`font-bold ${hasMyProgress ? 'text-emerald-200/65' : 'text-white/25'}`}>
                  메세지
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className={`${MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL} mt-2`}>
        <div className="grid w-full grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className={`${STORE_DETAIL_FOOTER_BTN} border-white/30 bg-transparent text-white/88 hover:border-white/45 hover:bg-white/[0.06]`}
            aria-label="닫기"
          >
            <X
              size={STORE_DETAIL_FOOTER_ICON_SIZE}
              strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
              className="text-white/70 transition-colors group-hover:text-white/95"
            />
            <span className="font-bold text-white/72 group-hover:text-white/92">닫기</span>
          </button>
          <button
            type="button"
            disabled={progressBusy}
            onClick={handleStart}
            className={`${STORE_DETAIL_FOOTER_BTN} ${
              hasMyProgress
                ? 'border-amber-300/40 bg-amber-400/[0.1] text-amber-50 hover:border-amber-300/55 hover:bg-amber-400/[0.14]'
                : 'border-violet-300/40 bg-violet-400/[0.08] text-violet-50 hover:border-violet-300/55 hover:bg-violet-400/[0.12]'
            } ${progressBusy ? 'cursor-wait opacity-70' : ''}`}
            aria-label={hasMyProgress ? '승계 액션 펼치기' : '승계진행'}
          >
            <Handshake
              size={STORE_DETAIL_FOOTER_ICON_SIZE}
              strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
              className={hasMyProgress ? 'text-amber-300/70' : 'text-violet-300/75'}
            />
            <span className={`font-bold ${hasMyProgress ? 'text-amber-200/65' : 'text-violet-200/70'}`}>
              {progressBusy ? '처리 중…' : hasMyProgress ? '승계진행' : '승계진행'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default StorePropertyDetailApplicantFooter;

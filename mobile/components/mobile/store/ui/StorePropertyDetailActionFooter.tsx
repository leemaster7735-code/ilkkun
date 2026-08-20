import React, { useState } from 'react';
import { Ban, BadgeCheck, CheckCircle2, ChevronDown, MessageSquare } from 'lucide-react';
import { MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS } from '../../constants/mobileContentLayout';
import { MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL } from '../../common/mobileListingCardShell';
import { showAppAlert, showAppConfirm } from '../../../../services/ui/appAlertStore';
import {
  STORE_DETAIL_FOOTER_BTN,
  STORE_DETAIL_FOOTER_ICON_SIZE,
  STORE_DETAIL_FOOTER_ICON_STROKE,
} from './storeDetailFooterStyles';

export type StorePropertyDetailActionFooterProps = {
  inProgressCount: number;
  showCompleteButton?: boolean;
  onOpenMessage?: () => void;
  onCancelTransfer?: () => void;
  onCompleteTransfer?: () => void;
  onFinalComplete?: () => void;
};

/** 부동산 상세 — 등록자: 진행취소·메세지·진행완료·최종완료 */
export function StorePropertyDetailActionFooter({
  inProgressCount,
  showCompleteButton = true,
  onOpenMessage,
  onCancelTransfer,
  onCompleteTransfer,
  onFinalComplete,
}: StorePropertyDetailActionFooterProps) {
  const [collapsed, setCollapsed] = useState(true);
  const hasProgress = inProgressCount >= 1;

  const handleCancel = () => {
    if (onCancelTransfer) {
      onCancelTransfer();
      return;
    }
    showAppConfirm('진행 중인 부동산 진행을 취소할까요?', {
      onYes: () => showAppAlert('진행 취소 기능은 곧 제공됩니다.'),
    });
  };

  const handleComplete = () => {
    if (onCompleteTransfer) {
      onCompleteTransfer();
      return;
    }
    showAppConfirm('이 진행 건을 완료할까요?', {
      onYes: () => showAppAlert('진행 완료 기능은 곧 제공됩니다.'),
    });
  };

  const handleFinalComplete = () => {
    if (onFinalComplete) {
      onFinalComplete();
      return;
    }
    showAppConfirm('최종완료 처리할까요?', {
      onYes: () => showAppAlert('최종완료 기능은 곧 제공됩니다.'),
    });
  };

  const handleMessage = () => {
    if (onOpenMessage) {
      onOpenMessage();
      return;
    }
    showAppAlert('진행 탭 또는 채팅 탭에서 메시지를 확인해 주세요.');
  };

  const disabledCls =
    'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-white/25';

  return (
    <div className="w-full min-w-0 max-w-full space-y-0">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? '진행 액션 메뉴 펼치기' : '진행 액션 메뉴 접기'}
          aria-expanded={!collapsed}
          className={MOBILE_MATCH_BOTTOM_ACTION_BAR_CLASS}
        >
          <ChevronDown
            size={19}
            strokeWidth={2.5}
            className={`text-amber-200/95 transition-transform duration-300 ease-out ${
              collapsed ? 'rotate-180' : 'rotate-0'
            }`}
            aria-hidden
          />
        </button>

      <div
        className={`-mt-0.5 grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className={`${MOBILE_TRADE_DETAIL_OWNER_FOOTER_SHELL} pt-2`}>
            {hasProgress ? (
              <p className="mb-2 text-center text-[10px] font-bold tracking-wide text-amber-200/90">
                부동산 진행 {inProgressCount}건
              </p>
            ) : null}
            <div className="grid w-full grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleCancel}
                disabled={!hasProgress}
                className={`${STORE_DETAIL_FOOTER_BTN} ${
                  hasProgress
                    ? 'border-rose-300/40 bg-rose-400/[0.08] text-rose-100 hover:border-rose-300/55 hover:bg-rose-400/[0.12]'
                    : disabledCls
                }`}
              >
                <Ban
                  size={STORE_DETAIL_FOOTER_ICON_SIZE}
                  strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
                  className={hasProgress ? 'text-rose-300/70' : 'text-white/20'}
                />
                <span className={`font-bold ${hasProgress ? 'text-rose-200/65' : 'text-white/25'}`}>
                  진행취소
                </span>
              </button>
              <button
                type="button"
                onClick={handleMessage}
                disabled={!hasProgress}
                className={`${STORE_DETAIL_FOOTER_BTN} ${
                  hasProgress
                    ? 'border-emerald-300/40 bg-emerald-400/[0.08] text-emerald-50 hover:border-emerald-300/55 hover:bg-emerald-400/[0.12]'
                    : disabledCls
                }`}
              >
                <MessageSquare
                  size={STORE_DETAIL_FOOTER_ICON_SIZE}
                  strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
                  className={hasProgress ? 'text-emerald-300/70' : 'text-white/20'}
                />
                <span className={`font-bold ${hasProgress ? 'text-emerald-200/65' : 'text-white/25'}`}>
                  메세지
                </span>
              </button>
              {showCompleteButton ? (
                <button
                  type="button"
                  onClick={handleComplete}
                  disabled={!hasProgress}
                  className={`${STORE_DETAIL_FOOTER_BTN} ${
                    hasProgress
                      ? 'border-amber-300/40 bg-amber-400/[0.1] text-amber-50 hover:border-amber-300/55 hover:bg-amber-400/[0.14]'
                      : disabledCls
                  }`}
                >
                  <CheckCircle2
                    size={STORE_DETAIL_FOOTER_ICON_SIZE}
                    strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
                    className={hasProgress ? 'text-amber-300/70' : 'text-white/20'}
                  />
                  <span className={`font-bold ${hasProgress ? 'text-amber-200/65' : 'text-white/25'}`}>
                    진행완료
                  </span>
                </button>
              ) : null}
              {showCompleteButton ? (
                <button
                  type="button"
                  onClick={handleFinalComplete}
                  disabled={!hasProgress}
                  className={`${STORE_DETAIL_FOOTER_BTN} ${
                    hasProgress
                      ? 'border-violet-300/40 bg-violet-400/[0.08] text-violet-50 hover:border-violet-300/55 hover:bg-violet-400/[0.12]'
                      : disabledCls
                  }`}
                >
                  <BadgeCheck
                    size={STORE_DETAIL_FOOTER_ICON_SIZE}
                    strokeWidth={STORE_DETAIL_FOOTER_ICON_STROKE}
                    className={hasProgress ? 'text-violet-300/70' : 'text-white/20'}
                  />
                  <span className={`font-bold ${hasProgress ? 'text-violet-200/65' : 'text-white/25'}`}>
                    최종완료
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StorePropertyDetailActionFooter;

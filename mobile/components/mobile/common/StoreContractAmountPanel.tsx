import React from 'react';
import { chunkStoreListingAmountRows } from './storePropertyListingDisplay';

export type StoreContractAmountPanelProps = {
  amounts: Array<{ label: string; value: string }>;
  className?: string;
  /** 상세 등 — 칩 글자 크기 약간 확대 */
  size?: 'card' | 'detail';
};

/** 부동산·점포임대 — 계약유형별 금액 2열×N행 패널 */
export function StoreContractAmountPanel({
  amounts,
  className = '',
  size = 'card',
}: StoreContractAmountPanelProps) {
  if (!amounts.length) return null;
  const rows = chunkStoreListingAmountRows(amounts, 2);
  const labelCls = size === 'detail' ? 'text-[10px] text-amber-200/70' : 'text-[9px] text-amber-200/65';
  const valueCls =
    size === 'detail'
      ? 'text-xs font-black text-amber-100 font-mono tabular-nums truncate'
      : 'text-[11px] font-black text-amber-100 font-mono tabular-nums truncate';

  return (
    <div
      className={`w-full min-w-0 max-w-full rounded-xl border border-amber-400/45 bg-gradient-to-b from-amber-950/45 to-black/30 p-2.5 space-y-2 ${className}`}
    >
      {rows.map((row, rowIdx) => (
        <div key={rowIdx} className="grid w-full min-w-0 max-w-full grid-cols-2 gap-2">
          {row.map((amt) => (
            <div
              key={`${rowIdx}-${amt.label}`}
              className="min-w-0 w-full rounded-lg border border-amber-400/30 bg-black/25 px-2 py-1.5"
            >
              <p className={`${labelCls} mb-0.5`}>{amt.label}</p>
              <p className={valueCls}>{amt.value}</p>
            </div>
          ))}
          {row.length === 1 ? <div className="min-w-0" aria-hidden /> : null}
        </div>
      ))}
    </div>
  );
}

export default StoreContractAmountPanel;

import React, { useMemo } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  DollarSign,
  ExternalLink,
  LayoutTemplate,
} from 'lucide-react';
import type { Banner } from '../../../types';
import {
  BANNER_ADMIN_COMPOSITE_CHARS,
  BANNER_ADMIN_FIELD_CHARS,
  BANNER_ADMIN_MAX_LENGTH,
  bannerAdminDateInputClass,
  bannerAdminFieldStyle,
} from '../utils/bannerAdminFieldSizing';
import {
  calcBannerPaymentTotalAmount,
  calcBannerVat10Amount,
  formatBannerCostDisplay,
  stripBannerCostDigits,
} from '../utils/bannerCostFormat';
import {
  AdminCompactField,
  adminCompactInputClass,
  adminCompactSelectClass,
  type AdminCompactTheme,
} from './AdminCompactField';
import BannerMonthCountInput from './BannerMonthCountInput';

type Props = {
  banner: Banner;
  theme?: AdminCompactTheme;
  onUpdate: (field: keyof Banner, value: string | number | boolean) => void;
  periodMode: 'months' | 'days';
  layoutSection?: 'headline' | 'details' | 'all';
  spread?: boolean;
  pageBannerLayout?: boolean;
  billingMode?: 'inherit' | 'monthly';
  onMonthsChange?: (monthsStr: string) => void;
  onDaysChange?: (daysStr: string) => void;
  onStartDateChange?: (startDate: string) => void;
  onEndDateChange?: (endDate: string) => void;
  showPosition?: boolean;
  showInquiryToggle?: boolean;
  orderHint?: string;
  showOrderControls?: boolean;
  onShiftOrder?: (dir: 'up' | 'down') => void;
  onOrderChange?: (orderStr: string) => void;
  orderCanUp?: boolean;
  orderCanDown?: boolean;
  slotOrderSize?: number;
  onOpenLink?: () => void;
};

function ReadOnlyCostField({
  label,
  amount,
  theme,
  contentChars,
}: {
  label: React.ReactNode;
  amount: number;
  theme: AdminCompactTheme;
  contentChars: number;
}) {
  const isLight = theme === 'light';

  return (
    <AdminCompactField label={label} theme={theme} controlVariant="cost" contentChars={contentChars}>
      <div className="flex w-full min-w-0 items-center gap-0.5 overflow-hidden">
        <span
          className={`w-full text-right text-sm font-semibold tabular-nums ${isLight ? 'text-neutral-800' : 'text-white/90'}`}
        >
          {amount > 0 ? amount.toLocaleString('ko-KR') : '0'}
        </span>
        <span className={`ml-0.5 shrink-0 text-[11px] font-bold ${isLight ? 'text-neutral-500' : 'text-white/55'}`}>
          원
        </span>
      </div>
    </AdminCompactField>
  );
}

export default function BannerAdminCompactMetaFields({
  banner,
  theme = 'dark',
  onUpdate,
  periodMode,
  layoutSection = 'all',
  spread = false,
  pageBannerLayout = false,
  billingMode = 'inherit',
  onMonthsChange,
  onDaysChange,
  onStartDateChange,
  onEndDateChange,
  showPosition = false,
  showInquiryToggle = false,
  orderHint,
  showOrderControls = false,
  onShiftOrder,
  onOrderChange,
  orderCanUp = false,
  orderCanDown = false,
  slotOrderSize = 1,
  onOpenLink,
}: Props) {
  const isLight = theme === 'light';
  const inputCls = adminCompactInputClass(theme);
  const selectCls = adminCompactSelectClass(theme);
  const optClass = isLight ? 'bg-white text-neutral-900' : 'bg-slate-900';
  const dateCls = bannerAdminDateInputClass(theme);
  const dateStyle = bannerAdminFieldStyle(BANNER_ADMIN_FIELD_CHARS.date);
  const dayValue = banner.adPeriodDays != null && banner.adPeriodDays >= 1 ? banner.adPeriodDays : 30;

  const showMonthlyBilling = billingMode === 'monthly' || periodMode === 'months';
  const vatAmount = useMemo(() => calcBannerVat10Amount(banner.cost), [banner.cost]);
  const paymentAmount = useMemo(() => calcBannerPaymentTotalAmount(banner.cost), [banner.cost]);

  const useFlexRows = spread || layoutSection === 'details';
  const pageTopRow = pageBannerLayout && useFlexRows && showInquiryToggle;
  const rowCls = 'banner-admin-meta__row flex w-full min-w-0 flex-wrap items-end gap-x-3 gap-y-2';

  const headlineBlock = (
    <>
      <AdminCompactField label="배너 타이틀" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.title}>
        <input
          type="text"
          value={banner.title}
          onChange={(e) => onUpdate('title', e.target.value)}
          maxLength={BANNER_ADMIN_MAX_LENGTH.title}
          className={`w-full min-w-0 ${inputCls}`}
        />
      </AdminCompactField>
      <AdminCompactField label="서브 텍스트" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.subtitle}>
        <input
          type="text"
          value={banner.subtitle}
          onChange={(e) => onUpdate('subtitle', e.target.value)}
          maxLength={BANNER_ADMIN_MAX_LENGTH.subtitle}
          className={`w-full min-w-0 ${inputCls}`}
        />
      </AdminCompactField>
    </>
  );

  if (layoutSection === 'headline') {
    return (
      <div className="banner-admin-meta banner-admin-meta--headline flex w-full flex-col items-start gap-2">
        {headlineBlock}
      </div>
    );
  }

  const detailsRootCls =
    layoutSection === 'details'
      ? 'banner-admin-meta banner-admin-meta--details banner-admin-meta--flex'
      : 'banner-admin-meta banner-admin-meta--flex flex flex-col gap-2';

  const periodField = (
    <AdminCompactField
      label={
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
          <Calendar size={12} className={isLight ? 'text-amber-600' : 'text-amber-400/95'} />
          광고기간
        </span>
      }
      theme={theme}
      controlVariant="period"
      contentChars={BANNER_ADMIN_COMPOSITE_CHARS.periodRange}
    >
      <div className="banner-admin-period-row flex w-full min-w-0 flex-nowrap items-center gap-1 overflow-hidden">
        <input
          type="date"
          value={banner.startDate}
          onChange={(e) => {
            const start = e.target.value;
            if (onStartDateChange) onStartDateChange(start);
            else onUpdate('startDate', start);
          }}
          className={dateCls}
          style={dateStyle}
        />
        <span className={`shrink-0 text-xs font-medium ${isLight ? 'text-amber-600/70' : 'text-amber-300/50'}`}>~</span>
        <input
          type="date"
          value={banner.endDate}
          min={banner.startDate || undefined}
          onChange={(e) => {
            const end = e.target.value;
            if (!end) return;
            if (banner.startDate && end < banner.startDate) return;
            if (onEndDateChange) onEndDateChange(end);
            else onUpdate('endDate', end);
          }}
          className={dateCls}
          style={dateStyle}
        />
      </div>
    </AdminCompactField>
  );

  const monthsField =
    periodMode === 'months' ? (
      <AdminCompactField
        label={<span className="whitespace-nowrap">출력개월·일</span>}
        theme={theme}
        contentChars={BANNER_ADMIN_COMPOSITE_CHARS.monthCountUi}
      >
        <BannerMonthCountInput
          banner={banner}
          theme={theme}
          onMonthsChange={onMonthsChange}
          onDaysChange={onDaysChange}
        />
      </AdminCompactField>
    ) : (
      <AdminCompactField
        label={<span className="whitespace-nowrap">출력일</span>}
        theme={theme}
        contentChars={BANNER_ADMIN_FIELD_CHARS.monthCount + 4}
      >
        <div className="flex w-full min-w-0 items-center gap-0.5 overflow-hidden">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className={`min-w-0 flex-1 ${inputCls} text-center tabular-nums`}
            value={String(dayValue)}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '');
              onDaysChange?.(v);
            }}
          />
          <span
            className={`shrink-0 pl-0.5 pr-1 text-[10px] font-bold leading-none whitespace-nowrap ${isLight ? 'text-neutral-500' : 'text-slate-400'}`}
          >
            일
          </span>
        </div>
      </AdminCompactField>
    );

  const costInner = 'flex w-full min-w-0 items-center gap-0.5 overflow-hidden';
  const orderInner = 'flex w-full min-w-0 items-center justify-center gap-0.5 overflow-hidden';

  const orderField = showOrderControls ? (
    <AdminCompactField
      label={<span className="whitespace-nowrap">출력순서</span>}
      theme={theme}
      controlVariant="order"
      contentChars={BANNER_ADMIN_COMPOSITE_CHARS.orderControls}
    >
      <div className={orderInner}>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          title={`같은 ${banner.position === 'bottom' ? '하단' : '상단'} 구역 1~${slotOrderSize}`}
          className="w-9 min-w-[2.25rem] bg-transparent py-1 text-center text-xs font-bold tabular-nums outline-none"
          value={String(banner.order ?? 1)}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 3);
            onOrderChange?.(v);
          }}
          onBlur={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            if (!v || parseInt(v, 10) <= 0) onOrderChange?.(String(banner.order ?? 1));
          }}
        />
        <button
          type="button"
          title="한 칸 위 (먼저 노출)"
          disabled={!orderCanUp}
          onClick={() => onShiftOrder?.('up')}
          className={`flex h-7 w-7 items-center justify-center rounded ${orderCanUp ? (isLight ? 'text-neutral-600 hover:bg-neutral-100' : 'text-white/70 hover:bg-white/10') : 'cursor-not-allowed opacity-30'}`}
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          title="한 칸 아래 (나중 노출)"
          disabled={!orderCanDown}
          onClick={() => onShiftOrder?.('down')}
          className={`flex h-7 w-7 items-center justify-center rounded ${orderCanDown ? (isLight ? 'text-neutral-600 hover:bg-neutral-100' : 'text-white/70 hover:bg-white/10') : 'cursor-not-allowed opacity-30'}`}
        >
          <ChevronDown size={14} />
        </button>
      </div>
    </AdminCompactField>
  ) : orderHint ? (
    <span
      className={`inline-flex shrink-0 items-center rounded-lg border border-dashed px-2.5 py-1.5 text-[10px] font-semibold leading-none whitespace-nowrap ${
        isLight ? 'border-neutral-300 bg-neutral-100 text-neutral-600' : 'border-white/20 bg-black/30 text-white/60'
      }`}
      title={orderHint}
    >
      {orderHint}
    </span>
  ) : null;

  const billingFields = (
    <>
      <AdminCompactField
        label={
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <DollarSign size={12} className={isLight ? 'text-emerald-600' : 'text-emerald-300/90'} />
            월광고금액
          </span>
        }
        theme={theme}
        controlVariant="cost"
        contentChars={BANNER_ADMIN_FIELD_CHARS.cost}
      >
        <div className={costInner}>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={formatBannerCostDisplay(banner.cost)}
            onChange={(e) => onUpdate('cost', stripBannerCostDigits(e.target.value))}
            placeholder="0"
            maxLength={BANNER_ADMIN_MAX_LENGTH.cost}
            className={`min-w-0 w-full bg-transparent text-right text-sm font-semibold outline-none tabular-nums ${isLight ? 'text-neutral-900' : 'text-white'}`}
          />
          <span className={`ml-0.5 shrink-0 text-[11px] font-bold whitespace-nowrap ${isLight ? 'text-neutral-500' : 'text-white/55'}`}>
            원
          </span>
        </div>
      </AdminCompactField>

      {showMonthlyBilling ? (
        <>
          <ReadOnlyCostField
            label={<span className="whitespace-nowrap">부가세(10%)</span>}
            amount={vatAmount}
            theme={theme}
            contentChars={BANNER_ADMIN_FIELD_CHARS.vat}
          />
          <ReadOnlyCostField
            label={<span className="whitespace-nowrap">월광고결제금액</span>}
            amount={paymentAmount}
            theme={theme}
            contentChars={BANNER_ADMIN_FIELD_CHARS.paymentTotal}
          />
        </>
      ) : null}
    </>
  );

  const billingNote = showMonthlyBilling ? (
    <p
      className={`banner-admin-field--full w-full text-[10px] leading-snug ${isLight ? 'text-neutral-500' : 'text-white/40'}`}
    >
      월광고결제금액 = 월광고금액 + 부가세(10%), 자동 계산·표시만 합니다.
    </p>
  ) : null;

  const linkFields = (
    <>
      {showPosition ? (
        <AdminCompactField label="광고 위치" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.positionSelect}>
          <div className="relative">
            <select
              value={banner.position}
              onChange={(e) => onUpdate('position', e.target.value)}
              className={`${selectCls} w-full pr-7`}
            >
              <option value="top" className={optClass}>
                상단 (Top)
              </option>
              <option value="bottom" className={optClass}>
                하단 (Bottom)
              </option>
            </select>
            <ChevronRight
              className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rotate-90 ${isLight ? 'text-neutral-400' : 'text-white/30'}`}
              size={12}
            />
          </div>
        </AdminCompactField>
      ) : null}

      <AdminCompactField
        label={
          <span className="inline-flex items-center gap-1 min-w-0">
            <LayoutTemplate size={12} className={isLight ? 'text-cyan-600' : 'text-cyan-400'} />
            연결 링크
          </span>
        }
        theme={theme}
        contentChars={BANNER_ADMIN_FIELD_CHARS.url}
      >
        <div className="flex w-full min-w-0 items-center gap-1 overflow-hidden">
          {onOpenLink ? (
            <button
              type="button"
              onClick={onOpenLink}
              className={`shrink-0 ${isLight ? 'text-cyan-600 hover:text-cyan-800' : 'text-cyan-400 hover:text-cyan-300'}`}
            >
              <ExternalLink size={13} />
            </button>
          ) : null}
          <input
            type="text"
            value={banner.linkUrl}
            onChange={(e) => onUpdate('linkUrl', e.target.value)}
            placeholder="https://"
            maxLength={BANNER_ADMIN_MAX_LENGTH.url}
            className={`min-w-0 flex-1 bg-transparent text-sm outline-none ${isLight ? 'text-neutral-900 placeholder:text-neutral-400' : 'text-white placeholder:text-white/30'}`}
          />
        </div>
      </AdminCompactField>

      {showInquiryToggle ? (
        <AdminCompactField label="문의 팝업" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.inquiryToggle + 2}>
          <label className="banner-admin-inquiry-toggle inline-flex h-full w-full min-w-0 cursor-pointer items-center justify-center gap-1 overflow-hidden whitespace-nowrap text-[10px] font-semibold">
            <input
              type="checkbox"
              checked={Boolean(banner.enableInquiryForm)}
              onChange={(e) => onUpdate('enableInquiryForm', e.target.checked)}
              className="h-3.5 w-3.5 shrink-0 accent-cyan-500"
            />
            사용
          </label>
        </AdminCompactField>
      ) : null}
    </>
  );

  if (useFlexRows) {
    if (pageTopRow) {
      return (
        <div className={detailsRootCls}>
          <div className="banner-admin-page-top-row">
            {periodField}
            {monthsField}
            {orderField}
            {linkFields}
          </div>
          <div className="banner-admin-meta__row">{billingFields}</div>
          {billingNote}
        </div>
      );
    }
    return (
      <div className={detailsRootCls}>
        {periodField}
        {monthsField}
        {orderField}
        {billingFields}
        {billingNote}
        {linkFields}
      </div>
    );
  }

  return (
    <div className={detailsRootCls}>
      {layoutSection === 'all' ? <div className={rowCls}>{headlineBlock}</div> : null}
      <div className={rowCls}>
        {periodField}
        {monthsField}
        {orderField}
      </div>
      <div className={rowCls}>{billingFields}</div>
      {billingNote}
      <div className={`${rowCls} banner-admin-meta__row--link`}>{linkFields}</div>
    </div>
  );
}

import React from 'react';
import { User } from 'lucide-react';
import type { Banner } from '../../../types';
import {
  KOREA_LANDLINE_AREA_CODES,
  digitsOnly,
  formatKoreanMobileDisplay,
  parseMobileDigitsFromInput,
} from '../../../services/banners/bannerContactUtils';
import {
  BANNER_ADMIN_COMPOSITE_CHARS,
  BANNER_ADMIN_FIELD_CHARS,
  BANNER_ADMIN_MAX_LENGTH,
} from '../utils/bannerAdminFieldSizing';
import {
  AdminCompactField,
  adminCompactInputClass,
  adminCompactSelectClass,
  type AdminCompactTheme,
} from './AdminCompactField';

type Props = {
  banner: Banner;
  onUpdate: (field: keyof Banner, value: string | number) => void;
  theme?: AdminCompactTheme;
  spread?: boolean;
};

export default function BannerAdManagerFields({ banner, onUpdate, theme = 'dark', spread = false }: Props) {
  const isLight = theme === 'light';
  const titleCls = isLight
    ? 'banner-admin-manager-title flex w-full items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-cyan-800'
    : 'banner-admin-manager-title flex w-full items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-cyan-300/95';
  const cardShell = spread
    ? 'banner-admin-manager-block banner-admin-meta--flex'
    : isLight
      ? 'rounded-lg border border-neutral-200 bg-neutral-50/90 px-2.5 py-2'
      : 'rounded-lg border border-white/10 bg-black/20 px-2.5 py-2';
  const iconClass = isLight ? 'text-cyan-700' : 'text-cyan-400';
  const inputCls = adminCompactInputClass(theme);
  const selectCls = adminCompactSelectClass(theme);
  const optClass = isLight ? 'bg-white text-neutral-900' : 'bg-slate-900';
  const mobileDigits = banner.adManagerMobile ?? '';
  const mobileDisplay = formatKoreanMobileDisplay(mobileDigits);
  const landRest = banner.adLandlineNumber ?? '';

  const fields = (
    <>
      <AdminCompactField label="담당자 성명" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.managerName}>
        <input
          type="text"
          value={banner.adManagerName ?? ''}
          onChange={(e) => onUpdate('adManagerName', e.target.value)}
          placeholder="성명"
          maxLength={BANNER_ADMIN_MAX_LENGTH.managerName}
          className={`w-full min-w-0 ${inputCls}`}
        />
      </AdminCompactField>

      <AdminCompactField label="연락처" theme={theme} contentChars={BANNER_ADMIN_COMPOSITE_CHARS.landline}>
        <div className="flex w-full min-w-0 flex-nowrap items-center gap-1">
          <select
            value={banner.adLandlineAreaCode || '02'}
            onChange={(e) => onUpdate('adLandlineAreaCode', e.target.value)}
            className={`${selectCls} min-w-0`}
            style={{ width: `${BANNER_ADMIN_FIELD_CHARS.landlineArea + 5}ch` }}
          >
            {KOREA_LANDLINE_AREA_CODES.map((code) => (
              <option key={code} value={code} className={optClass}>
                {code}
              </option>
            ))}
          </select>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={landRest}
            onChange={(e) => onUpdate('adLandlineNumber', digitsOnly(e.target.value).slice(0, 8))}
            placeholder="번호"
            maxLength={8}
            className={`min-w-0 flex-1 ${inputCls}`}
          />
        </div>
      </AdminCompactField>

      <AdminCompactField label="핸드폰" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.mobileDisplay}>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={mobileDisplay}
          onChange={(e) => onUpdate('adManagerMobile', parseMobileDigitsFromInput(e.target.value))}
          placeholder="010-1234-5678"
          className={`w-full min-w-0 tabular-nums ${inputCls}`}
        />
      </AdminCompactField>

      <AdminCompactField label="이메일" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.managerEmail}>
        <input
          type="email"
          value={banner.adManagerEmail ?? ''}
          onChange={(e) => onUpdate('adManagerEmail', e.target.value)}
          placeholder="name@example.com"
          maxLength={BANNER_ADMIN_MAX_LENGTH.managerEmail}
          className={`w-full min-w-0 ${inputCls}`}
        />
      </AdminCompactField>

      <AdminCompactField label="주소" theme={theme} contentChars={BANNER_ADMIN_FIELD_CHARS.address}>
        <input
          type="text"
          value={banner.adManagerAddress ?? ''}
          onChange={(e) => onUpdate('adManagerAddress', e.target.value)}
          placeholder="수기 입력"
          maxLength={BANNER_ADMIN_MAX_LENGTH.address}
          className={`w-full min-w-0 ${inputCls}`}
        />
      </AdminCompactField>
    </>
  );

  if (spread) {
    return (
      <div className={cardShell}>
        <div className={titleCls}>
          <User size={13} className={`shrink-0 ${iconClass}`} strokeWidth={2} />
          광고 담당자
        </div>
        {fields}
      </div>
    );
  }

  return (
    <div className={cardShell}>
      <div className={titleCls.replace('banner-admin-manager-title ', 'mb-1.5 ')}>
        <User size={13} className={`shrink-0 ${iconClass}`} strokeWidth={2} />
        광고 담당자
      </div>
      <div className="banner-admin-meta__row flex flex-wrap items-end gap-x-3 gap-y-2">{fields}</div>
    </div>
  );
}

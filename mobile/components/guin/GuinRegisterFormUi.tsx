import React from 'react';
import { Loader2, ScanLine, Search } from 'lucide-react';
import {
  MOBILE_GLASS_BTN,
  MOBILE_GLASS_BTN_ROSE,
  MOBILE_REGISTER_FOOTER_BTN_ROW,
  MOBILE_REGISTER_FORM_FOOTER_DOCK_CLASS,
  mobileRegisterSubmitBtnClass,
} from '../mobile/constants/mobileContentLayout';
import { showAppAlert } from '../../services/ui/appAlertStore';
import { unlockRegistrationAudioForGesture } from '../../services/ui/playRegistrationSound';
import { stripZonecodePrefixFromRoad } from '../mobile/modals/addressSearchPayload';

/** 등록·수정 모달 — 단일 줄 입력 공통 높이 (폭·높이 균일) */
export const REG_FIELD_H = 'h-11 min-h-11 max-h-11';

/** 등록·수정 모달 — 회원정보 박스(첫 컨테이너) 제외 공통 섹션 */
export const REG_SECTION_PANEL =
  'w-full min-w-0 max-w-full box-border rounded-2xl border border-white/70 bg-gradient-to-b from-[#0e1628]/98 via-[#0a101c]/96 to-[#060910]/98 p-4 shadow-[0_10px_40px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.06)]';

export const REG_SECTION_PANEL_COMPACT = `${REG_SECTION_PANEL} p-3 space-y-3`;

export const REG_INSET =
  'w-full min-w-0 rounded-xl border border-white/40 bg-black/38 p-3 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]';

export const REG_LABEL = 'text-xs font-bold text-white/90 tracking-wide';

export const REG_SECTION_TITLE = 'text-sm font-bold text-white tracking-wide';

export const REG_INPUT =
  `w-full min-w-0 max-w-full ${REG_FIELD_H} px-3.5 text-sm leading-snug text-white bg-black/48 border border-white/45 rounded-xl outline-none transition-[border-color,box-shadow] placeholder:text-white/38`;

export const REG_INPUT_FOCUS =
  'focus:border-slate-400/55 focus:shadow-[0_0_0_2px_rgba(148,163,184,0.16)]';

export const REG_SELECT =
  `w-full min-w-0 max-w-full ${REG_FIELD_H} px-3.5 text-sm text-white bg-black/48 border border-white/45 rounded-xl outline-none appearance-none`;

export const REG_DATE_ROW =
  'grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2';

export const REG_DATE_FIELD =
  `date-input-wrap flex items-center gap-2 ${REG_FIELD_H} w-full min-w-0 flex-1 px-3.5 bg-black/48 border border-white/45 rounded-xl cursor-pointer overflow-hidden relative`;

/** 면접·주소 등 — 섹션 제목 */
export const REG_ADDR_SECTION_TITLE = 'text-sm font-bold text-white tracking-wide';

export const REG_ADDR_SUBLABEL = 'text-[10px] font-semibold text-white/55 uppercase tracking-wider';

/** 우편번호 전용 read-only 칩 — RegisterAddressBlock 좌측 */
export const REG_ADDR_POSTCODE_CHIP =
  `inline-flex ${REG_FIELD_H} w-[6.5rem] max-w-[6.5rem] shrink-0 items-center justify-center rounded-xl border border-white/45 bg-black/48 px-2 text-sm font-semibold tabular-nums tracking-wide text-white read-only:cursor-default placeholder:text-white/35`;

export const REG_ADDR_DETAIL_LABEL =
  `flex ${REG_FIELD_H} w-11 shrink-0 items-center justify-center rounded-xl border border-white/40 bg-black/38 text-[10px] font-bold text-white/75`;

/** 도로명·상세 — 다른 등록 필드와 동일 높이 input */
export const REG_INPUT_ADDR_ROAD =
  `ilk-register-addr-road flex-1 min-w-0 ${REG_FIELD_H} px-3.5 text-sm leading-snug text-white bg-black/48 border border-white/45 rounded-xl outline-none transition-[border-color,box-shadow] placeholder:text-white/38 read-only:cursor-default read-only:opacity-95`;

export const REG_INPUT_ADDR_DETAIL = `ilk-register-addr-detail flex-1 min-w-0 w-full ${REG_FIELD_H} px-3.5 text-sm leading-snug text-white bg-black/48 border border-white/45 rounded-xl outline-none transition-[border-color,box-shadow] placeholder:text-white/38 ${REG_INPUT_FOCUS}`;

export const REG_ADDR_SEARCH_BTN =
  `inline-flex ${REG_FIELD_H} shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/35 bg-white/[0.07] px-3.5 text-xs font-bold text-white/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[transform,background-color,border-color] hover:border-white/55 hover:bg-white/[0.1] active:scale-[0.98]`;

/** 구인 면접·주소 — 「검색」 라벨, 고정 폭 */
export const REG_ADDR_SEARCH_BTN_RECRUIT =
  `inline-flex ${REG_FIELD_H} w-[4.75rem] max-w-[4.75rem] shrink-0 items-center justify-center gap-1 rounded-xl border border-white/35 bg-white/[0.07] px-2 text-xs font-bold text-white/92 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[transform,background-color,border-color] hover:border-white/55 hover:bg-white/[0.1] active:scale-[0.98]`;

/** @deprecated REG_INPUT_ADDR_ROAD 사용 (textarea → input 통일) */
export const REG_TEXTAREA_ADDR_ROAD = REG_INPUT_ADDR_ROAD;

/** @deprecated REG_INPUT_ADDR_DETAIL 사용 */
export const REG_TEXTAREA_ADDR_DETAIL = REG_INPUT_ADDR_DETAIL;

export const REG_CHK_ON = 'bg-slate-500 border-slate-400';

/** 등록·수정 — 회원정보 박스 내 평점 */
export const REG_MEMBER_RATING =
  'inline-flex min-h-[1.75rem] items-center gap-1.5 rounded-md border border-amber-400/75 bg-gradient-to-r from-amber-500/40 via-amber-500/30 to-amber-600/25 px-2.5 py-1 text-sm font-bold tabular-nums text-amber-50 shadow-[0_0_14px_rgba(245,158,11,0.38)]';

/** @deprecated REG_SECTION_PANEL 사용 */
export const REG_PANEL = REG_SECTION_PANEL;

/** 등록 모달 본문 — 입력 높이·간격 통일 */
export const REG_FORM_BODY =
  'ilk-register-form w-full min-w-0 space-y-5 [&_input:not([type=checkbox]):not([type=radio]):not([type=file])]:rounded-xl [&_select]:rounded-xl';

export type RegisterAddressBlockProps = {
  sectionTitle?: React.ReactNode;
  fieldLabel?: string;
  fieldLabelIcon?: React.ReactNode;
  /** DB 저장용 — 화면 1줄 우편번호·2줄 도로명·3줄 상세 (도로명란에 우편번호 중복 표시 없음) */
  zonecode?: string;
  road: string;
  detail: string;
  onDetailChange: (value: string) => void;
  onSearch: () => void;
  roadPlaceholder?: string;
  detailPlaceholder?: string;
  detailMaxLength?: number;
  required?: boolean;
  /** recruit: 면접·주소 | inline: 출발/도착 한 블록 | stacked: 상품경매 도착지 */
  layout?: 'recruit' | 'inline' | 'stacked';
  searchLabel?: string;
  compactSearch?: boolean;
  className?: string;
  hint?: string;
};

/** 도로명 + 상세 + 주소검색 — 3줄(우편번호 / 도로명+검색 / 상세), DB는 zonecode·road 분리 */
export const RegisterAddressBlock: React.FC<RegisterAddressBlockProps> = ({
  sectionTitle,
  fieldLabel,
  fieldLabelIcon,
  zonecode,
  road,
  detail,
  onDetailChange,
  onSearch,
  roadPlaceholder = '「주소 검색」으로 도로명·지번 주소를 선택하세요',
  detailPlaceholder = '상세 주소 (동·호수·건물명 등)',
  detailMaxLength = 120,
  required = false,
  layout = 'recruit',
  searchLabel = '주소 검색',
  compactSearch = false,
  className = '',
  hint,
}) => {
  const roadDisplay = stripZonecodePrefixFromRoad(road);
  const zoneDisplay = String(zonecode || '').trim();
  const searchBtnCls = compactSearch || layout === 'inline' ? REG_ADDR_SEARCH_BTN_RECRUIT : REG_ADDR_SEARCH_BTN;
  const searchText = compactSearch || layout === 'inline' ? '검색' : searchLabel;

  const zonecodeChip = (
    <input
      type="text"
      readOnly
      value={zoneDisplay}
      placeholder="—"
      className={REG_ADDR_POSTCODE_CHIP}
      aria-label={fieldLabel ? `${fieldLabel} 우편번호` : '우편번호'}
      title="우편번호"
    />
  );

  const zonecodeRow = (
    <div className="flex w-full min-w-0 items-center">{zonecodeChip}</div>
  );

  const roadRow = (
    <div className="flex w-full min-w-0 items-center gap-2">
      <input
        type="text"
        readOnly
        value={roadDisplay}
        placeholder={roadPlaceholder}
        className={`${REG_INPUT_ADDR_ROAD} w-full min-w-0`}
        aria-label={fieldLabel ? `${fieldLabel} 도로명` : '도로명 주소'}
      />
      <button type="button" onClick={onSearch} className={searchBtnCls}>
        <Search size={14} className="opacity-95 shrink-0" aria-hidden />
        {searchText}
      </button>
    </div>
  );

  const detailRow = (
    <input
      type="text"
      value={detail}
      onChange={(e) => onDetailChange(e.target.value.slice(0, detailMaxLength))}
      placeholder={detailPlaceholder}
      className={REG_INPUT_ADDR_DETAIL}
      aria-label={fieldLabel ? `${fieldLabel} 상세` : '상세 주소'}
    />
  );

  if (layout === 'inline') {
    return (
      <div className={`space-y-2 w-full min-w-0 ${className}`}>
        {fieldLabelIcon || fieldLabel ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {fieldLabelIcon}
            {fieldLabel ? <span className={`shrink-0 ${REG_LABEL}`}>{fieldLabel}</span> : null}
          </div>
        ) : null}
        {zonecodeRow}
        {roadRow}
        {detailRow}
      </div>
    );
  }

  if (layout === 'stacked') {
    return (
      <div className={`space-y-2.5 w-full min-w-0 ${className}`}>
        <div className="flex w-full min-w-0 flex-col gap-2 rounded-xl border border-white/30 bg-black/38 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {fieldLabelIcon}
            {fieldLabel ? <span className={`shrink-0 ${REG_LABEL}`}>{fieldLabel}</span> : null}
          </div>
          {zonecodeRow}
          {roadRow}
        </div>
        <div className="grid w-full min-w-0 grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-2 rounded-xl border border-white/30 bg-black/38 px-3 py-2.5">
          <div className={REG_ADDR_DETAIL_LABEL}>
            <span className="text-center leading-tight">상세</span>
          </div>
          {detailRow}
        </div>
        {hint ? <p className="text-[9px] leading-relaxed text-white/38 px-0.5">{hint}</p> : null}
      </div>
    );
  }

  /* recruit (default) */
  return (
    <div className={`space-y-2 w-full min-w-0 ${className}`}>
      {sectionTitle ? (
        <p className={REG_ADDR_SECTION_TITLE}>
          {sectionTitle}
          {required ? <span className="text-rose-400/90 ml-0.5">*</span> : null}
        </p>
      ) : null}
      {zonecodeRow}
      {roadRow}
      {detailRow}
      {hint ? <p className="text-[9px] leading-relaxed text-white/38 px-0.5">{hint}</p> : null}
    </div>
  );
};

export type RegisterFormFooterProps = {
  onCancel: () => void;
  onSubmit: () => void | Promise<void>;
  isValid: boolean;
  isEditing: boolean;
  isSubmitting?: boolean;
  accent?: 'cyan' | 'violet' | 'amber';
  onDelete?: () => void;
  /** 비활성 등록 탭 시 안내 (미지정 시 기본 문구) */
  invalidHint?: string;
};

export const RegisterFormFooter: React.FC<RegisterFormFooterProps> = ({
  onCancel,
  onSubmit,
  isValid,
  isEditing,
  isSubmitting = false,
  accent = 'cyan',
  onDelete,
  invalidHint,
}) => {
  const canSubmit = isValid && !isSubmitting;

  return (
    <div className={`w-full min-w-0 ${MOBILE_REGISTER_FORM_FOOTER_DOCK_CLASS}`}>
      <div className={MOBILE_REGISTER_FOOTER_BTN_ROW}>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className={MOBILE_GLASS_BTN}
        >
          닫기
        </button>
        <button
          type="button"
          onTouchStart={() => {
            if (canSubmit && !isEditing) unlockRegistrationAudioForGesture();
          }}
          onPointerDown={() => {
            if (canSubmit && !isEditing) unlockRegistrationAudioForGesture();
          }}
          onClick={() => {
            if (!canSubmit) {
              showAppAlert(
                String(invalidHint || '').trim() ||
                  '필수 항목을 모두 확인해주세요. (주소, 날짜, 금액 등)',
              );
              return;
            }
            /** 성공음은 결제등록 완료(created) 후에만 — 여기 재생하면 결제 전에 등록된 것처럼 들림 */
            void onSubmit();
          }}
          disabled={isSubmitting}
          className={`${mobileRegisterSubmitBtnClass(accent, canSubmit)} text-[14px] font-extrabold`}
        >
          {isSubmitting ? (
            <Loader2 size={17} className="animate-spin opacity-90" aria-hidden />
          ) : (
            <ScanLine size={17} className={canSubmit ? 'opacity-95' : 'opacity-35'} aria-hidden />
          )}
          {isSubmitting ? '등록 중…' : isEditing ? '수정 확인' : '등록'}
        </button>
      </div>
      {isEditing && onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          className={MOBILE_GLASS_BTN_ROSE}
        >
          삭제하기
        </button>
      ) : null}
    </div>
  );
};

/**
 * 모바일 SignUpView(MilSection / MilInput / 사진 슬롯)과 동일한 톤·컴포넌트 구조의 읽기 전용 UI.
 * PC 관리자 실시간매칭 — 매칭 상세에 사용.
 */
import React from 'react';
import { Camera, CheckCircle2, Hash, Star } from 'lucide-react';
import type { MockUser } from '../types';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';

export type SignupMirrorAccent = 'cyan' | 'amber';

/** 목록·상세 — 평점 API 연동값, 없으면 0.0 */
export function getLiveMatchDisplayRating(u: Pick<MockUser, 'id' | 'name' | 'rating'> | null | undefined): number {
  if (!u) return 0;
  const r = u.rating;
  if (typeof r === 'number' && Number.isFinite(r) && r >= 0 && r <= 5) return Math.round(r * 10) / 10;
  return 0;
}

const accentStyles: Record<
  SignupMirrorAccent,
  {
    bar: string;
    border: string;
    dot: string;
    text: string;
    textMuted: string;
    inputMissing: string;
    inputCorner: string;
    badge: string;
  }
> = {
  cyan: {
    bar: 'bg-cyan-500/50',
    border: 'border-cyan-500/30',
    dot: 'bg-cyan-500',
    text: 'text-cyan-400',
    textMuted: 'text-cyan-600/80',
    inputMissing: 'border-cyan-600/40 shadow-[inset_0_0_8px_rgba(34,211,238,0.08)]',
    inputCorner: 'border-cyan-500',
    badge: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
  },
  amber: {
    bar: 'bg-amber-500/50',
    border: 'border-amber-500/30',
    dot: 'bg-amber-500',
    text: 'text-amber-400',
    textMuted: 'text-amber-600/80',
    inputMissing: 'border-amber-600/40 shadow-[inset_0_0_8px_rgba(245,158,11,0.08)]',
    inputCorner: 'border-amber-500',
    badge: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
  },
};

function MilSection({
  title,
  children,
  step,
  accent = 'amber',
}: {
  title: string;
  children: React.ReactNode;
  step: string;
  accent?: SignupMirrorAccent;
}) {
  const s = accentStyles[accent];
  return (
    <div className={`mil-mil-section-root relative mb-6 overflow-hidden rounded-lg border ${s.border} bg-[#151c24] shadow-lg`}>
      <div className={`absolute left-0 top-0 z-10 h-full w-1 ${s.bar}`} />
      <div className="flex items-center gap-3 border-b border-[#2d3748] bg-[#1a202c] px-5 py-3">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#2d3748] text-gray-400">
          <span className="font-mono text-[10px] font-bold">{step}</span>
        </div>
        <h3 className="flex items-center gap-2 font-mono text-sm font-bold uppercase tracking-wider text-gray-300">{title}</h3>
        <div className="ml-auto flex gap-1 opacity-50">
          <span className="h-1 w-1 rounded-full bg-gray-500" />
          <span className="h-1 w-1 rounded-full bg-gray-500" />
          <span className={`h-1 w-1 rounded-full ${s.dot} animate-pulse`} />
        </div>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function MilReadonlyInput({
  label,
  value,
  accent = 'amber',
}: {
  label: string;
  value: string;
  accent?: SignupMirrorAccent;
}) {
  const s = accentStyles[accent];
  const display = value?.trim() ? value : '—';
  return (
    <div className="group relative mb-4 w-full">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <span className="lmd-field-label text-[11px] font-bold">{label}</span>
        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold ${s.badge}`}>조회</span>
      </div>
      <div className="relative">
        <div
          className={`min-h-12 w-full rounded-lg border border-[#3d4f66] bg-[#0e1217] px-4 py-3 font-sans text-sm font-medium tracking-normal text-gray-100`}
        >
          {display}
        </div>
        <div className={`absolute bottom-0 right-0 h-2 w-2 rounded-br-lg border-b border-r border-gray-500/30`} />
      </div>
    </div>
  );
}

function MilReadonlyPhotoSlot({
  label,
  src,
  accent,
  emptyLabel,
  editable,
  onChange,
}: {
  label: string;
  src?: string | null;
  accent: SignupMirrorAccent;
  emptyLabel?: string;
  editable?: boolean;
  onChange?: (url: string) => void;
}) {
  const t = accentStyles[accent];
  const raw = String(src || '').trim();
  const url = raw ? sharpPhotoUrl(raw) : '';
  const has = Boolean(url);
  return (
    <div className="group flex min-w-0 flex-col gap-1">
      <div className="mb-1 flex h-6 min-h-6 items-center justify-between gap-2 px-1">
        <span className="lmd-field-label min-w-0 truncate text-[11px] font-bold">{label}</span>
        <span className="w-10 shrink-0" aria-hidden />
      </div>
      <div
        className={`relative flex aspect-[4/3] w-full flex-col items-center justify-center overflow-hidden rounded-lg border transition-colors ${
          has
            ? editable
              ? 'border-cyan-500/40 bg-[#0e1217]'
              : 'border-[#2d3748] bg-[#0e1217]'
            : `bg-[#0e1217] ${t.inputMissing} border`
        }`}
      >
        <div className="absolute left-2 top-2 h-1.5 w-1.5 rounded-tl border-l border-t border-white/10" />
        <div className="absolute right-2 top-2 h-1.5 w-1.5 rounded-tr border-r border-t border-white/10" />
        <div className="absolute bottom-2 left-2 h-1.5 w-1.5 rounded-bl border-b border-l border-white/10" />
        <div className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-br border-b border-r border-white/10" />
        {has ? (
          <>
            <img
              src={url}
              alt=""
              className="absolute inset-0 h-full w-full object-contain object-center opacity-95"
              decoding="async"
            />
            <div className="absolute bottom-0 left-0 right-0 border-t border-gray-700 bg-[#151c24] py-1 text-center">
              <span className="flex items-center justify-center gap-1 text-[9px] font-bold tracking-widest text-emerald-500">
                <CheckCircle2 size={8} /> {editable ? '수정 가능' : '등록됨'}
              </span>
            </div>
          </>
        ) : (
          <>
            <div
              className={`mb-2 flex h-10 w-10 items-center justify-center rounded-full border bg-[#1a202c] ${
                accent === 'cyan' ? 'border-cyan-500/20 text-cyan-600' : 'border-amber-500/20 text-amber-600'
              }`}
            >
              <Camera size={18} />
            </div>
            <span className="text-[9px] text-gray-600">{emptyLabel || '미등록'}</span>
          </>
        )}
      </div>
      {editable ? (
        <input
          type="text"
          value={raw}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder="이미지 URL (https://… 또는 /uploads/…)"
          className="mt-1 w-full rounded-lg border border-cyan-500/35 bg-black/50 px-2 py-1.5 font-mono text-[10px] text-white/90 outline-none focus:border-cyan-400/60"
        />
      ) : null}
    </div>
  );
}

function MilReadonlyRating({ value, accent }: { value: number; accent: SignupMirrorAccent }) {
  const s = accentStyles[accent];
  const v = Math.max(0, Math.min(5, value));
  return (
    <div className="group relative mb-4 w-full">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <span className="lmd-field-label text-[11px] font-bold">이용 평점</span>
        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold ${s.badge}`}>조회</span>
      </div>
      <div className="relative">
        <div className="flex min-h-12 w-full items-center gap-2 rounded-lg border border-[#3d4f66] bg-[#0e1217] px-4 py-2">
          <Star size={18} className="shrink-0 fill-amber-400 text-amber-400" strokeWidth={0} />
          <span className="text-sm font-bold tracking-tight text-amber-100">{v.toFixed(1)}</span>
        </div>
        <div className="absolute bottom-0 right-0 h-2 w-2 rounded-br-lg border-b border-r border-gray-500/30" />
      </div>
    </div>
  );
}

function MilReadonlyIntro({ text, accent }: { text: string; accent: SignupMirrorAccent }) {
  const s = accentStyles[accent];
  return (
    <div className="group relative mb-4 w-full">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <span className="lmd-field-label text-[11px] font-bold">자기소개</span>
        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold ${s.badge}`}>조회</span>
      </div>
      <div className="relative">
        <div className="min-h-[4.5rem] w-full whitespace-pre-wrap rounded-lg border border-[#3d4f66] bg-[#0e1217] px-4 py-3 font-sans text-sm font-medium leading-relaxed tracking-normal text-gray-100">
          {text.trim() ? text : '—'}
        </div>
        <div className="absolute bottom-0 right-0 h-2 w-2 rounded-br-lg border-b border-r border-gray-500/30" />
      </div>
    </div>
  );
}

function MemberNoBlock({ memberNo, accent, isWorker }: { memberNo?: string; accent: SignupMirrorAccent; isWorker: boolean }) {
  return (
    <div className="mt-2 border-t border-dashed border-[#2d3748] pt-3">
      <label className="mb-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">
        <Hash size={10} /> {isWorker ? '개인회원번호' : '기업회원번호'}
      </label>
      <div className="relative flex h-10 w-full items-center justify-between overflow-hidden rounded-lg border border-gray-700 bg-[#0e1217] px-3 shadow-inner">
        <span
          className={`z-10 font-mono text-xs font-bold tracking-widest ${accent === 'cyan' ? 'text-cyan-400' : 'text-amber-400'}`}
        >
          {memberNo?.trim() || '—'}
        </span>
        <div className="border border-gray-600 bg-gray-800 px-1.5 py-0.5 font-mono text-[8px] text-gray-400">
          {isWorker ? 'IL_CODE' : 'UN_CODE'}
        </div>
      </div>
    </div>
  );
}

export type LiveMatchImageKey =
  | 'profile'
  | 'license'
  | 'alien'
  | 'certificate'
  | 'businessReg'
  | 'storePhoto';

export function LiveMatchSignupMirrorColumn({
  user,
  accent,
  columnTitle,
  columnSubtitle,
  variant = 'standalone',
  editable = false,
  onImageChange,
}: {
  user: MockUser;
  accent: SignupMirrorAccent;
  columnTitle: string;
  columnSubtitle: string;
  /** 부동산등록상세와 동일한 2열 모달 안에서는 컬럼 스트립·격자 배경을 숨기고 본문만 표시 */
  variant?: 'standalone' | 'modal';
  /** 매칭상세 수정 모드 — 서류·증명·매장 사진 URL 편집 */
  editable?: boolean;
  onImageChange?: (key: LiveMatchImageKey, url: string) => void;
}) {
  const isWorker = user.role !== 'Employer';
  const theme = accentStyles[accent];
  const biz = user.business;
  const imgs = user.images || {};
  const profileSrc = imgs.profile || user.image;
  const setImg = (key: LiveMatchImageKey) => (url: string) => onImageChange?.(key, url);
  const emailPreview =
    user.emailLocal && user.emailDomain ? `${user.emailLocal}@${user.emailDomain}` : user.id ? `${user.id}` : '';

  const body = (
    <div
      className={
        variant === 'modal'
          ? 'mx-auto w-full max-w-none space-y-6 pb-6 pt-0'
          : 'relative z-10 mx-auto w-full max-w-[360px] space-y-6 px-4 pb-10 pt-4'
      }
    >
        {isWorker ? (
          <>
            <MilSection title="신원 확인 서류" step="01" accent={accent}>
              <div className="mb-4 grid grid-cols-2 items-start gap-x-4 gap-y-4">
                <MilReadonlyPhotoSlot
                  label="증명사진 (정면)"
                  src={profileSrc}
                  accent={accent}
                  editable={editable}
                  onChange={setImg('profile')}
                />
                <MilReadonlyPhotoSlot
                  label="외국인등록증"
                  src={user.isForeigner || editable ? imgs.alien : undefined}
                  accent={accent}
                  emptyLabel={user.isForeigner ? '미등록' : '해당 없음'}
                  editable={editable}
                  onChange={setImg('alien')}
                />
                <MilReadonlyPhotoSlot
                  label="운전면허증"
                  src={imgs.license}
                  accent={accent}
                  emptyLabel="해당 없음"
                  editable={editable}
                  onChange={setImg('license')}
                />
                <MilReadonlyPhotoSlot
                  label="보건증"
                  src={imgs.certificate}
                  accent={accent}
                  emptyLabel="해당 없음"
                  editable={editable}
                  onChange={setImg('certificate')}
                />
              </div>
            </MilSection>

            <MilSection title="전문 분야 선택" step="02" accent={accent}>
              <MilReadonlyInput label="선택 분야" value={user.category} accent={accent} />
            </MilSection>

            <MilSection title="시스템 접속 계정" step="03" accent={accent}>
              <MilReadonlyInput label="아이디 (ID)" value={user.id || '—'} accent={accent} />
              <MemberNoBlock memberNo={user.memberNo} accent={accent} isWorker />
            </MilSection>

            <MilSection title="인적 사항 입력" step="04" accent={accent}>
              <MilReadonlyInput label="성명 (실명)" value={user.name} accent={accent} />
              <MilReadonlyInput label="휴대폰 번호" value={user.phone || '—'} accent={accent} />
              {emailPreview ? <MilReadonlyInput label="이메일" value={emailPreview} accent={accent} /> : null}
              <MilReadonlyInput label="자택 주소" value={user.address || user.loc || '—'} accent={accent} />
              {user.detailAddress ? (
                <MilReadonlyInput label="상세 주소" value={user.detailAddress} accent={accent} />
              ) : null}
            </MilSection>

            <MilSection title="보유 자격 / 면허" step="05" accent={accent}>
              <MilReadonlyInput label="자격증 01" value={user.certificate1 || '—'} accent={accent} />
              <MilReadonlyInput label="자격증 02" value={user.certificate2 || '—'} accent={accent} />
            </MilSection>

            <MilSection title="이용 평가" step="06" accent={accent}>
              <MilReadonlyRating value={getLiveMatchDisplayRating(user)} accent={accent} />
              <MilReadonlyIntro text={user.introduction || ''} accent={accent} />
            </MilSection>
          </>
        ) : (
          <>
            <MilSection title="기업회원 서류" step="01" accent={accent}>
              <div className="mb-4 grid grid-cols-2 items-start gap-x-4 gap-y-4">
                <MilReadonlyPhotoSlot
                  label="사업자등록증"
                  src={imgs.businessReg}
                  accent={accent}
                  emptyLabel="미등록"
                  editable={editable}
                  onChange={setImg('businessReg')}
                />
                <MilReadonlyPhotoSlot
                  label="매장 사진"
                  src={imgs.storePhoto || user.image}
                  accent={accent}
                  emptyLabel="미등록"
                  editable={editable}
                  onChange={setImg('storePhoto')}
                />
              </div>
              {editable ? (
                <p className="mb-2 text-[10px] leading-snug text-white/45">
                  모바일 기업회원 가입과 동일하게 사업자등록증·매장 사진만 등록합니다. URL을 수정한 뒤 상단
                  저장을 누르세요.
                </p>
              ) : null}
            </MilSection>

            <MilSection title="사업자 정보" step="02" accent={accent}>
              <MilReadonlyInput label="사업자등록번호" value={biz?.number || '—'} accent={accent} />
              <MilReadonlyInput label="상호명" value={user.tradeName || biz?.name || user.name} accent={accent} />
              <MilReadonlyInput
                label="사업장 주소"
                value={biz?.address || user.businessAddressMain || user.address || user.loc || '—'}
                accent={accent}
              />
              {user.businessDetailAddress ? (
                <MilReadonlyInput label="사업장 상세 주소" value={user.businessDetailAddress} accent={accent} />
              ) : null}
              <MilReadonlyInput label="사업장 전화" value={biz?.phone || user.phone || '—'} accent={accent} />
            </MilSection>

            <MilSection title="전문 분야" step="03" accent={accent}>
              <MilReadonlyInput label="분야" value={user.category} accent={accent} />
            </MilSection>

            <MilSection title="시스템 접속 계정" step="04" accent={accent}>
              <MilReadonlyInput label="아이디 (ID)" value={user.id || '—'} accent={accent} />
              <MemberNoBlock memberNo={user.memberNo} accent={accent} isWorker={false} />
            </MilSection>

            <MilSection title="인적 사항 입력" step="05" accent={accent}>
              <MilReadonlyInput label="대표자 성명" value={user.name} accent={accent} />
              <MilReadonlyInput label="대표 연락처" value={user.phone || '—'} accent={accent} />
              {emailPreview ? <MilReadonlyInput label="이메일" value={emailPreview} accent={accent} /> : null}
            </MilSection>

            <MilSection title="이용 평가" step="06" accent={accent}>
              <MilReadonlyRating value={getLiveMatchDisplayRating(user)} accent={accent} />
              <MilReadonlyIntro text={user.introduction || ''} accent={accent} />
            </MilSection>
          </>
        )}
    </div>
  );

  if (variant === 'modal') {
    return (
      <div className="mil-live-match-signup-column relative min-h-0 w-full font-sans text-gray-300 [&_.mil-mil-section-root]:rounded-2xl [&_.mil-mil-section-root]:shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        {body}
      </div>
    );
  }

  return (
    <div className="mil-live-match-signup-column relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden bg-[#0b0f14] font-sans text-gray-300 [scrollbar-width:thin]">
      <div className="pointer-events-none absolute inset-0 z-0 opacity-20">
        <div className="absolute inset-0 bg-[radial-gradient(#1f2937_1px,transparent_1px)] [background-size:16px_16px]" />
      </div>

      <div className="relative z-10 shrink-0 border-b border-[#2d3748] bg-[#0b0f14]/95 px-4 py-3 shadow-md backdrop-blur-md">
        <p className={`text-[9px] font-mono font-bold uppercase tracking-[0.1em] ${theme.textMuted}`}>{columnSubtitle}</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold tracking-tight text-gray-100">{columnTitle}</h2>
          <span className={`rounded-lg border border-[#2d3748] bg-[#151c24] px-2 py-1 text-[9px] font-bold ${theme.badge}`}>
            {isWorker ? '개인' : '기업'}
          </span>
        </div>
      </div>

      {body}
    </div>
  );
}

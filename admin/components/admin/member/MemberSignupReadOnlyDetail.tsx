import React from 'react';
import {
  X,
  User,
  Briefcase,
  MapPin,
  Phone,
  AlertCircle,
  Image as ImageIcon,
  Mail,
} from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import { formatPhoneNumber } from '../../../utils/formatPhoneNumber';
import { SIGNUP_JOB_CATEGORIES } from '../data/signupFormDisplay';
import {
  MEMBER_DETAIL_IMAGE_LABELS,
  type MemberDetailImageKey,
} from './MemberRegistrationAdminDetail';
import {
  formatCompanyMemberNoDisplay,
  formatPersonalMemberNoDisplay,
} from '../utils/memberSignupAdminDisplay';
import { ADMIN_PHOTO_FIT_FRAME, ADMIN_PHOTO_FIT_IMG } from '../utils/adminPhotoClasses';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';
import MemberDocImageField from './MemberDocImageField';

export const WORKER_IMAGE_ORDER: MemberDetailImageKey[] = ['profile', 'alien', 'license', 'certificate'];
export const EMPLOYER_IMAGE_ORDER: MemberDetailImageKey[] = ['businessReg', 'storePhoto'];

export function ApprovalSection({
  title,
  subtitle,
  accent,
  children,
}: {
  title: string;
  subtitle?: string;
  accent: 'cyan' | 'violet';
  children: React.ReactNode;
}) {
  const line =
    accent === 'cyan' ? 'from-cyan-500/60 to-transparent' : 'from-violet-500/60 to-transparent';
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-lg shadow-black/20">
      <div className={`mb-3 h-px w-12 rounded-full bg-gradient-to-r ${line}`} />
      <h3 className="text-[15px] font-bold text-white">{title}</h3>
      {subtitle ? <p className="mt-1 text-xs leading-relaxed text-white/45">{subtitle}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function ReadField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-4">
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-white/45">{label}</div>
      <div className="text-[15px] font-semibold leading-relaxed text-white">{children}</div>
    </div>
  );
}

export function formatRrnForAdmin(u: UserRegistrationData): string {
  const f = u.registrationNumberFront || '';
  const b = u.registrationNumberBack || '';
  if (!f && !b) return '—';
  if (f.length === 6 && b.length >= 1) return `${f}-${b[0]}●●●●●●`;
  if (f.length) return `${f}-·······`;
  return '—';
}

export function emailDisplay(u: UserRegistrationData): string {
  const local = (u.emailLocal ?? '').trim();
  if (!local) return '—';
  const domain = (u.emailDomain || 'naver.com').trim();
  return `${local}@${domain}`;
}

export interface MemberSignupReadOnlyDetailProps {
  user: UserRegistrationData;
  setZoomedImage: (src: string | null) => void;
  /** 상단 안내 문구 (기본: 신규가입 심사 안내) */
  intro?: React.ReactNode;
  /** 전체회원 상세 — 서류 이미지 인라인 편집 */
  imageEdit?: {
    images: NonNullable<UserRegistrationData['images']>;
    onPatchImage: (key: MemberDetailImageKey, url: string) => void;
    onSave: () => void | Promise<void>;
    saving?: boolean;
  };
}

/**
 * 신규가입 심사 모달과 동일한 읽기 전용 본문 — 전체회원 상세와 공유
 */
const MemberSignupReadOnlyDetail: React.FC<MemberSignupReadOnlyDetailProps> = ({
  user,
  setZoomedImage,
  intro,
  imageEdit,
}) => {
  const isWorker = user.role === 'Worker';
  const accent: 'cyan' | 'violet' = isWorker ? 'cyan' : 'violet';
  const biz = user.business || {
    number: '',
    name: user.tradeName || '',
    address: '',
    phone: user.phone || '',
  };

  const jobCategory = user.jobCategory || 'construction';
  const jobLabel = SIGNUP_JOB_CATEGORIES.find((j) => j.value === jobCategory)?.label || jobCategory;
  const JobIcon = SIGNUP_JOB_CATEGORIES.find((j) => j.value === jobCategory)?.icon;

  const imageOrder: MemberDetailImageKey[] = isWorker ? WORKER_IMAGE_ORDER : EMPLOYER_IMAGE_ORDER;

  const addressMainLine = isWorker
    ? (user.addressMain || '').trim() || (user.address || '').trim() || '—'
    : (user.businessAddressMain || '').trim() || (biz.address || user.address || '').trim() || '—';
  const addressDetailLine = isWorker
    ? (user.detailAddress || '').trim() || '—'
    : (user.businessDetailAddress || '').trim() || '—';

  const renderDocTile = (key: MemberDetailImageKey) => {
    const src = user.images?.[key];
    const label = MEMBER_DETAIL_IMAGE_LABELS[key];
    const displayUrl = src ? sharpPhotoUrl(src) : '';
    return (
      <button
        key={key}
        type="button"
        className={`group ${ADMIN_PHOTO_FIT_FRAME} w-full text-left transition hover:border-white/25`}
        onClick={() => displayUrl && setZoomedImage(displayUrl)}
      >
        {displayUrl ? (
          <img
            src={displayUrl}
            alt=""
            className={`${ADMIN_PHOTO_FIT_IMG} opacity-95 transition group-hover:opacity-100`}
            decoding="async"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-white/25">
            <ImageIcon size={22} />
            <span className="text-[10px] font-bold">미제출</span>
          </div>
        )}
        <div className="absolute bottom-0 left-0 right-0 z-[1] bg-black/70 px-2 py-1.5 text-[10px] font-semibold text-white/85 backdrop-blur-sm">
          {label}
        </div>
      </button>
    );
  };

  const defaultIntro = (
    <p className="mb-5 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3 text-[11px] leading-relaxed text-white/55">
      모바일 앱 <span className="font-semibold text-cyan-200/95">회원가입</span> 화면과 같은 순서·항목·카드 톤으로 표시됩니다. 가입 시 입력·첨부한 내용을 그대로 확인할 수 있습니다. (
      {isWorker ? '개인회원' : '기업회원'})
    </p>
  );

  return (
    <div id="member-signup-preview" className="rounded-2xl p-3 sm:p-4">
      {intro ?? defaultIntro}

      <div className="mx-auto max-w-2xl space-y-5">
        <ApprovalSection
          title={isWorker ? '신원 확인 서류' : '기업 서류'}
          subtitle={
            imageEdit
              ? '파일 선택 또는 URL로 이미지를 변경한 뒤 하단 「서류 이미지 저장」을 눌러 주세요.'
              : '모바일 가입 시 제출·등록된 이미지와 동일 항목·순서입니다.'
          }
          accent={accent}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">
            {imageEdit
              ? imageOrder.map((key) => (
                  <MemberDocImageField
                    key={key}
                    imageKey={key}
                    url={imageEdit.images[key] || ''}
                    onChange={(next) => imageEdit.onPatchImage(key, next)}
                    onZoom={setZoomedImage}
                    disabled={imageEdit.saving}
                  />
                ))
              : imageOrder.map(renderDocTile)}
          </div>
          {imageEdit ? (
            <button
              type="button"
              data-skip-global-save-toast="true"
              disabled={imageEdit.saving}
              onClick={() => void imageEdit.onSave()}
              className={`mt-2 w-full rounded-xl border px-4 py-2.5 text-sm font-bold text-white shadow transition disabled:opacity-50 ${
                isWorker
                  ? 'border-cyan-400/40 bg-cyan-600/85 hover:bg-cyan-500'
                  : 'border-violet-400/40 bg-violet-600/85 hover:bg-violet-500'
              }`}
            >
              {imageEdit.saving ? '저장 중…' : '서류 이미지 저장'}
            </button>
          ) : null}
          {isWorker ? <ReadField label="국적 구분">{user.isForeigner ? '외국인' : '내국인'}</ReadField> : null}
        </ApprovalSection>

        {isWorker ? (
          <ApprovalSection title="전문 분야" subtitle="가입 시 선택한 직종" accent={accent}>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-3">
              {JobIcon ? <JobIcon size={20} className="text-cyan-300" /> : null}
              <span className="text-sm font-bold text-white">{jobLabel}</span>
            </div>
          </ApprovalSection>
        ) : (
          <ApprovalSection title="사업자 정보" subtitle="사업자등록 및 사업장 연락처 (모바일 기업 가입 항목)" accent={accent}>
            <div className="grid gap-3 sm:grid-cols-2">
              <ReadField label="사업자등록번호">{biz.number?.trim() || '—'}</ReadField>
              <ReadField label="상호명">{(biz.name || user.tradeName || '').trim() || '—'}</ReadField>
              <ReadField label="사업장 전화">{biz.phone ? formatPhoneNumber(biz.phone) : '—'}</ReadField>
            </div>
            <p className="text-[10px] leading-relaxed text-white/35">
              사업장 주소는 아래 「인적 사항 · 연락처」의 기본 주소·나머지 주소와 동일하게 구분되어 표시됩니다.
            </p>
          </ApprovalSection>
        )}

        <ApprovalSection title="계정" accent={accent}>
          <div className="grid gap-3 sm:grid-cols-2">
            <ReadField label="회원 구분">{isWorker ? '개인회원' : '기업회원'}</ReadField>
            <ReadField label={isWorker ? '개인회원번호' : '기업회원번호'}>
              {user.memberNo?.trim() ? (
                <span className="font-mono tracking-wider">
                  {isWorker
                    ? formatPersonalMemberNoDisplay(user.memberNo)
                    : formatCompanyMemberNoDisplay(user.memberNo)}
                </span>
              ) : (
                '미발급'
              )}
            </ReadField>
            <div className="sm:col-span-2">
              <ReadField label="로그인 ID">
                <span className="text-xs text-white/80">{user.id}</span>
              </ReadField>
            </div>
          </div>
          <p className="text-[10px] text-white/35">비밀번호는 보안상 표시하지 않습니다.</p>
        </ApprovalSection>

        <ApprovalSection title="인적 사항 · 연락처" accent={accent}>
          <div className="grid gap-3 lg:grid-cols-12 lg:items-stretch">
            <div className="lg:col-span-4">
              <ReadField label={isWorker ? '성명' : '대표자 성명'}>{user.name?.trim() || '—'}</ReadField>
            </div>
            <div className="lg:col-span-5">
              <ReadField label="주민등록번호">
                <span className="tracking-wide">{formatRrnForAdmin(user)}</span>
              </ReadField>
            </div>
            <div className="lg:col-span-3">
              <ReadField label="나이">{user.age ? `${user.age}세` : '—'}</ReadField>
            </div>
          </div>
          <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
            <ReadField label="휴대폰">
              <span className="inline-flex items-center gap-2">
                <Phone size={14} className="text-white/35" />
                {user.phone ? formatPhoneNumber(user.phone) : '—'}
              </span>
            </ReadField>
            <ReadField label="이메일">
              <span className="inline-flex items-center gap-2">
                <Mail size={14} className="text-white/35" />
                {emailDisplay(user)}
              </span>
            </ReadField>
          </div>
          <div className="border-t border-white/10 pt-4">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-white/40">주소</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <ReadField label={isWorker ? '기본 주소' : '사업장 기본 주소'}>
                <span className="inline-flex items-start gap-2 font-normal">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-white/35" />
                  <span>{addressMainLine}</span>
                </span>
              </ReadField>
              <ReadField label="나머지 주소">{addressDetailLine}</ReadField>
            </div>
            {isWorker && (user.addressMain || user.detailAddress) ? null : !isWorker &&
              (user.businessAddressMain || user.businessDetailAddress) ? null : (
              <p className="mt-2 text-[10px] text-white/35">통합 주소: {user.address?.trim() || '—'}</p>
            )}
          </div>
        </ApprovalSection>

        {isWorker ? (
          <ApprovalSection title="보유 자격 · 면허 (텍스트)" subtitle="가입 시 입력한 자격증 명칭" accent={accent}>
            <div className="grid gap-3 sm:grid-cols-2">
              <ReadField label="자격증 1">{user.certificate1?.trim() || '—'}</ReadField>
              <ReadField label="자격증 2">{user.certificate2?.trim() || '—'}</ReadField>
            </div>
          </ApprovalSection>
        ) : null}

        <ApprovalSection title="소개" accent={accent}>
          <ReadField label={isWorker ? '자기소개' : '기업 소개'}>
            <span className="whitespace-pre-wrap font-normal text-white/85">
              {user.introduction?.trim() || '등록된 소개글이 없습니다.'}
            </span>
          </ReadField>
        </ApprovalSection>

        <ApprovalSection
          title="위치 좌표"
          subtitle="지도·거리 기능용 (가입 시 주소 검색으로 채워진 경우)"
          accent={accent}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <ReadField label="위도">{user.geo?.lat != null ? String(user.geo.lat) : '—'}</ReadField>
            <ReadField label="경도">{user.geo?.lng != null ? String(user.geo.lng) : '—'}</ReadField>
          </div>
        </ApprovalSection>

        {user.status === 'Hold' && (user as { rejectReason?: string }).rejectReason ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
            <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-red-400">
              <AlertCircle size={12} /> 보류·정지 사유
            </div>
            <p className="text-sm text-white/90">{(user as { rejectReason?: string }).rejectReason}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default MemberSignupReadOnlyDetail;

/** 신규가입 심사·전체회원 상세 공통 헤더 (동일 레이아웃) */
export function MemberDetailReadOnlyHeader({
  user,
  onClose,
  actions,
}: {
  user: UserRegistrationData;
  onClose: () => void;
  /** 상단바 우측(닫기 왼쪽) — 수정·삭제 등 */
  actions?: React.ReactNode;
}) {
  const isWorker = user.role === 'Worker';
  const ThemeIcon = isWorker ? User : Briefcase;
  const biz = user.business || {
    number: '',
    name: user.tradeName || '',
    address: '',
    phone: user.phone || '',
  };
  const headerGrad = isWorker ? 'from-slate-950 to-cyan-950/40' : 'from-slate-950 to-violet-950/40';
  const iconWrap = isWorker
    ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
    : 'bg-violet-500/10 border-violet-500/30 text-violet-400';
  const rolePill = isWorker
    ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400'
    : 'border-violet-500/30 bg-violet-500/10 text-violet-400';

  return (
    <div
      className={`flex h-[4.5rem] shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r px-4 sm:px-6 ${headerGrad}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconWrap}`}>
          <ThemeIcon size={22} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold text-white sm:text-xl">{user.name}</h2>
            {!isWorker && (user.tradeName || biz.name) ? (
              <span className="truncate text-xs font-semibold text-white/55">({user.tradeName || biz.name})</span>
            ) : null}
            <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${rolePill}`}>
              {isWorker ? '개인회원' : '기업회원'}
            </span>
            {user.status === 'Pending' && (
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                승인대기
              </span>
            )}
            {user.status === 'Active' && (
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                활동중
              </span>
            )}
            {user.status === 'Hold' && (
              <span className="rounded border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold text-red-400">
                정지
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-[10px] text-white/40">
            ID: {user.id} · 가입일 {user.date.split('T')[0]}
            {user.memberNo ? ` · ${isWorker ? '개인' : '기업'}번호 ${user.memberNo}` : ''}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <button type="button" onClick={onClose} className="rounded-full bg-white/5 p-2 transition hover:bg-white/10">
          <X size={22} className="text-white/60" />
        </button>
      </div>
    </div>
  );
}

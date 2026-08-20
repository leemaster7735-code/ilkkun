import React, { useState } from 'react';
import '../../../styles/memberSignupPreview.css';
import { X, MapPin, Phone, Image as ImageIcon, Mail, Star } from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import { formatPhoneNumber } from '../../../utils/formatPhoneNumber';
import { SIGNUP_JOB_CATEGORIES } from '../data/signupFormDisplay';
import {
  MEMBER_DETAIL_IMAGE_LABELS,
  type MemberDetailImageKey,
} from './MemberRegistrationAdminDetail';
import { SignupPreviewApprovalSection, SignupPreviewReadField } from './signupPreviewUi';
import { ADMIN_PHOTO_FIT_FRAME, ADMIN_PHOTO_FIT_IMG } from '../utils/adminPhotoClasses';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';

const WORKER_IMAGE_ORDER: MemberDetailImageKey[] = ['profile', 'alien', 'license', 'certificate'];
const EMPLOYER_IMAGE_ORDER: MemberDetailImageKey[] = ['businessReg', 'storePhoto'];

function formatRrnForAdmin(u: UserRegistrationData): string {
  const f = u.registrationNumberFront || '';
  const b = u.registrationNumberBack || '';
  if (!f && !b) return '—';
  if (f.length === 6 && b.length >= 1) return `${f}-${b[0]}●●●●●●`;
  if (f.length) return `${f}-·······`;
  return '—';
}

function emailDisplay(u: UserRegistrationData): string {
  const local = (u.emailLocal ?? '').trim();
  if (!local) return '—';
  const domain = (u.emailDomain || 'naver.com').trim();
  return `${local}@${domain}`;
}

function RatingBlock({ user }: { user: UserRegistrationData }) {
  const avg = user.averageRating ?? 0;
  const count = user.reviewCount ?? 0;
  const full = Math.floor(avg);
  const half = avg - full >= 0.5 ? 1 : 0;
  return (
    <SignupPreviewApprovalSection title="거래 평점" subtitle="앱 내 이용·거래 후기 기준 (현재 평점)" accent="cyan">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-0.5" aria-label={`평균 ${avg}점`}>
          {[1, 2, 3, 4, 5].map((i) => {
            const filled = i <= full;
            const isHalf = !filled && half === 1 && i === full + 1;
            return (
              <Star
                key={i}
                size={22}
                className={
                  filled
                    ? 'fill-amber-400 text-amber-400'
                    : isHalf
                      ? 'fill-amber-400/50 text-amber-400'
                      : 'fill-transparent text-white/15'
                }
              />
            );
          })}
        </div>
        <span className="text-base font-bold text-white">{avg > 0 ? avg.toFixed(1) : '—'}</span>
        <span className="text-xs text-white/50">리뷰 {count}건</span>
      </div>
    </SignupPreviewApprovalSection>
  );
}

export interface MemberSignupPreviewBodyProps {
  user: UserRegistrationData;
  /** 내부 max-width (분할 패널에서는 좁게) */
  compact?: boolean;
  /** 부동산 등록 상세: 등록자의 모바일 가입 스냅샷 안내 + 저장된 회원 메타(상태·가입일 등) 표시 */
  realEstateRegistrant?: boolean;
}

/**
 * 모바일 회원가입 미리보기(#member-signup-preview) 본문 — 읽기 전용 모달·부동산 상세 좌측 등에서 공통 사용
 */
const MemberSignupPreviewBody: React.FC<MemberSignupPreviewBodyProps> = ({
  user,
  compact,
  realEstateRegistrant,
}) => {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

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

  return (
    <>
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[10001] flex cursor-zoom-out items-center justify-center bg-black/95 p-8"
          onClick={() => setZoomedImage(null)}
        >
          <img
            src={zoomedImage}
            alt=""
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl animate-[zoomIn_0.3s_ease-out]"
          />
          <button
            type="button"
            className="absolute right-8 top-8 text-white/50 hover:text-white"
            aria-label="닫기"
            onClick={(e) => {
              e.stopPropagation();
              setZoomedImage(null);
            }}
          >
            <X size={32} />
          </button>
        </div>
      )}

      <div id="member-signup-preview" className="rounded-2xl p-3 sm:p-4">
        <p className="mb-5 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3 text-[11px] leading-relaxed text-white/55">
          {realEstateRegistrant ? (
            <>
              부동산 등록자의 모바일 앱{' '}
              <span className="font-semibold text-cyan-200/95">회원가입</span> 화면과 동일한 순서·항목·카드 톤입니다. (
              {isWorker ? '개인회원' : '기업회원'})
            </>
          ) : (
            <>
              모바일 앱 <span className="font-semibold text-cyan-200/95">회원가입</span> 화면과 동일한 순서·항목·카드 톤입니다. (
              {isWorker ? '개인회원' : '기업회원'})
            </>
          )}
        </p>

        <div className={`mx-auto space-y-5 ${compact ? 'max-w-full' : 'max-w-2xl'}`}>
          <SignupPreviewApprovalSection
            title={isWorker ? '신원 확인 서류' : '기업 서류'}
            subtitle="모바일 가입 시 제출·등록된 이미지와 동일 항목·순서입니다."
            accent={accent}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-2">{imageOrder.map(renderDocTile)}</div>
            {isWorker ? <SignupPreviewReadField label="국적 구분">{user.isForeigner ? '외국인' : '내국인'}</SignupPreviewReadField> : null}
          </SignupPreviewApprovalSection>

          {isWorker ? (
            <SignupPreviewApprovalSection title="전문 분야" subtitle="가입 시 선택한 직종" accent={accent}>
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-3">
                {JobIcon ? <JobIcon size={20} className="text-cyan-300" /> : null}
                <span className="text-sm font-bold text-white">{jobLabel}</span>
              </div>
            </SignupPreviewApprovalSection>
          ) : (
            <SignupPreviewApprovalSection title="사업자 정보" subtitle="사업자등록 및 사업장 연락처 (모바일 기업 가입 항목)" accent={accent}>
              <div className="grid gap-3 sm:grid-cols-2">
                <SignupPreviewReadField label="사업자등록번호">{biz.number?.trim() || '—'}</SignupPreviewReadField>
                <SignupPreviewReadField label="상호명">{(biz.name || user.tradeName || '').trim() || '—'}</SignupPreviewReadField>
                <SignupPreviewReadField label="사업장 전화">{biz.phone ? formatPhoneNumber(biz.phone) : '—'}</SignupPreviewReadField>
              </div>
              <p className="text-[10px] leading-relaxed text-white/35">
                사업장 주소는 아래 「인적 사항 · 연락처」의 기본 주소·나머지 주소와 동일하게 구분되어 표시됩니다.
              </p>
            </SignupPreviewApprovalSection>
          )}

          <RatingBlock user={user} />

          <SignupPreviewApprovalSection title="계정" accent={accent}>
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="회원 구분">{isWorker ? '개인회원' : '기업회원'}</SignupPreviewReadField>
              <SignupPreviewReadField label={isWorker ? '개인회원번호' : '기업회원번호'}>{user.memberNo?.trim() || '미발급'}</SignupPreviewReadField>
              <div className="sm:col-span-2">
                <SignupPreviewReadField label="로그인 ID">
                  <span className="text-xs text-white/80">{user.id}</span>
                </SignupPreviewReadField>
              </div>
            </div>
            <p className="text-[10px] text-white/35">비밀번호는 보안상 표시하지 않습니다.</p>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection title="인적 사항 · 연락처" accent={accent}>
            <div className="grid gap-3 lg:grid-cols-12 lg:items-stretch">
              <div className="lg:col-span-4">
                <SignupPreviewReadField label={isWorker ? '성명' : '대표자 성명'}>{user.name?.trim() || '—'}</SignupPreviewReadField>
              </div>
              <div className="lg:col-span-5">
                <SignupPreviewReadField label="주민등록번호">
                  <span className="tracking-wide">{formatRrnForAdmin(user)}</span>
                </SignupPreviewReadField>
              </div>
              <div className="lg:col-span-3">
                <SignupPreviewReadField label="나이">{user.age ? `${user.age}세` : '—'}</SignupPreviewReadField>
              </div>
            </div>
            <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
              <SignupPreviewReadField label="휴대폰">
                <span className="inline-flex items-center gap-2">
                  <Phone size={14} className="text-white/35" />
                  {user.phone ? formatPhoneNumber(user.phone) : '—'}
                </span>
              </SignupPreviewReadField>
              <SignupPreviewReadField label="이메일">
                <span className="inline-flex items-center gap-2">
                  <Mail size={14} className="text-white/35" />
                  {emailDisplay(user)}
                </span>
              </SignupPreviewReadField>
            </div>
            <div className="border-t border-white/10 pt-4">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-white/40">주소</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <SignupPreviewReadField label={isWorker ? '기본 주소' : '사업장 기본 주소'}>
                  <span className="inline-flex items-start gap-2 font-normal">
                    <MapPin size={14} className="mt-0.5 shrink-0 text-white/35" />
                    <span>{addressMainLine}</span>
                  </span>
                </SignupPreviewReadField>
                <SignupPreviewReadField label="나머지 주소">{addressDetailLine}</SignupPreviewReadField>
              </div>
              {isWorker && (user.addressMain || user.detailAddress) ? null : !isWorker &&
              (user.businessAddressMain || user.businessDetailAddress) ? null : (
                <p className="mt-2 text-[10px] text-white/35">통합 주소: {user.address?.trim() || '—'}</p>
              )}
            </div>
          </SignupPreviewApprovalSection>

          {isWorker ? (
            <SignupPreviewApprovalSection title="보유 자격 · 면허 (텍스트)" subtitle="가입 시 입력한 자격증 명칭" accent={accent}>
              <div className="grid gap-3 sm:grid-cols-2">
                <SignupPreviewReadField label="자격증 1">{user.certificate1?.trim() || '—'}</SignupPreviewReadField>
                <SignupPreviewReadField label="자격증 2">{user.certificate2?.trim() || '—'}</SignupPreviewReadField>
              </div>
            </SignupPreviewApprovalSection>
          ) : null}

          <SignupPreviewApprovalSection title="소개" accent={accent}>
            <SignupPreviewReadField label={isWorker ? '자기소개' : '기업 소개'}>
              <span className="whitespace-pre-wrap font-normal text-white/85">
                {user.introduction?.trim() || '등록된 소개글이 없습니다.'}
              </span>
            </SignupPreviewReadField>
          </SignupPreviewApprovalSection>

          <SignupPreviewApprovalSection
            title="위치 좌표"
            subtitle="지도·거리 기능용 (가입 시 주소 검색으로 채워진 경우)"
            accent={accent}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <SignupPreviewReadField label="위도">{user.geo?.lat != null ? String(user.geo.lat) : '—'}</SignupPreviewReadField>
              <SignupPreviewReadField label="경도">{user.geo?.lng != null ? String(user.geo.lng) : '—'}</SignupPreviewReadField>
            </div>
          </SignupPreviewApprovalSection>

          {realEstateRegistrant ? (
            <SignupPreviewApprovalSection
              title="회원 레코드"
              subtitle="가입일·계정 상태 등 회원 데이터에 저장된 값입니다."
              accent={accent}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <SignupPreviewReadField label="가입일시">
                  {user.date ? user.date.replace('T', ' ').slice(0, 19) : '—'}
                </SignupPreviewReadField>
                <SignupPreviewReadField label="계정 상태">{user.status}</SignupPreviewReadField>
                {(user.rejectReason ?? '').trim() ? (
                  <div className="sm:col-span-2">
                    <SignupPreviewReadField label="보류·반려 사유">{user.rejectReason}</SignupPreviewReadField>
                  </div>
                ) : null}
                {(user.suspendFrom ?? '').trim() || (user.suspendUntil ?? '').trim() ? (
                  <>
                    <SignupPreviewReadField label="정지 시작">{user.suspendFrom?.trim() || '—'}</SignupPreviewReadField>
                    <SignupPreviewReadField label="정지 종료 예정">{user.suspendUntil?.trim() || '—'}</SignupPreviewReadField>
                  </>
                ) : null}
              </div>
            </SignupPreviewApprovalSection>
          ) : null}
        </div>
      </div>
    </>
  );
};

export default MemberSignupPreviewBody;

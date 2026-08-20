import React, { useCallback, useEffect, useState } from 'react';
import { Network, Phone } from 'lucide-react';
import type { MockUser } from '../types';
import type { UserRegistrationData } from '../../../types';
import { formatFullDateTime } from '../utils/adminFormatters';
import {
  LiveMatchSignupMirrorColumn,
  type LiveMatchImageKey,
  type SignupMirrorAccent,
  getLiveMatchDisplayRating,
} from '../member/milLiveMatchSignupMirror';
import {
  HeaderRatingPill,
  LiveMatchDetailColumn,
  LiveMatchDetailIntro,
  LiveMatchDetailShell,
} from './liveMatchDetailShared';
import {
  canAdminCancelLiveMatch,
  normalizeLiveMatchRating,
  resolveAdminMatchCancelRouteId,
  resolveAdminRecruitOriginFetchId,
} from '../../../services/admin/liveMatchingRowMapping';
import {
  fetchAdminMemberRatingDetail,
  isMemberRatingAdminApiEnabled,
} from '../../../services/admin/memberRatingAdminApi';
import {
  fetchMemberJoinInfo,
  fetchMemberDirectoryFromRegistrationApi,
  isMemberSignupApiEnabled,
  updateMemberProfileRemote,
} from '../../../services/admin/memberSignupApi';
import {
  fetchAdminRecruitOriginDetail,
  isLiveMatchingAdminApiEnabled,
} from '../../../services/admin/liveMatchingAdminApi';
import RecruitListingDetailBody from '../member/RecruitListingDetailBody';
import {
  findMemberByLoginId,
  memberRegistrationToMockUser,
} from '../../../utils/recruitLiveMatchDetailMockUser';
import type { AdminGrade } from '../../../types';

export { sharpPhotoUrl } from '../utils/sharpPhotoUrl';

export type LiveMatchDetailContext = 'live' | 'completed' | 'completed_no_show';

export interface LiveMatchDetailModalProps {
  row: MockUser | null;
  onClose: () => void;
  context?: LiveMatchDetailContext;
  adminGrade?: AdminGrade | null;
  onDelete?: (id: string) => void | Promise<void>;
  onCancelMatch?: (id: string) => void | Promise<void>;
  onSave?: (id: string, patch: Record<string, unknown>) => void | Promise<void>;
}

function detailModalTitle(context: LiveMatchDetailContext | undefined): string {
  if (context === 'completed') return '완료 상세';
  if (context === 'completed_no_show') return '완료(미출근) 상세';
  return '매칭 상세';
}

async function fetchLiveMatchMemberRating(loginId: string): Promise<number | null> {
  const id = String(loginId || '').trim();
  if (!id || !isMemberRatingAdminApiEnabled()) return null;
  try {
    const detail = await fetchAdminMemberRatingDetail(id);
    const raw =
      detail.summary?.finalRating ??
      detail.summary?.appliedRating ??
      detail.summary?.currentRating ??
      null;
    if (raw == null || !Number.isFinite(Number(raw))) return null;
    return normalizeLiveMatchRating(Number(raw));
  } catch {
    return null;
  }
}

function cloneImages(u: MockUser | undefined | null): NonNullable<MockUser['images']> {
  return { ...(u?.images || {}) };
}

function applyImageKey(
  images: NonNullable<MockUser['images']>,
  key: LiveMatchImageKey,
  url: string,
  mainImage: string,
  isEmployer?: boolean,
): { images: NonNullable<MockUser['images']>; image: string } {
  const next = { ...images, [key]: url };
  let image = mainImage;
  if (key === 'profile') image = url || mainImage;
  // 기업 목록 대표 이미지는 매장사진
  if (isEmployer && key === 'storePhoto') image = url || mainImage;
  return { images: next, image };
}

function mergeJoinInfoIntoMember(base: MockUser, info: Awaited<ReturnType<typeof fetchMemberJoinInfo>>): MockUser {
  if (!info) return base;
  const images = { ...(base.images || {}), ...(info.images || {}) };
  const isEmployer = base.role === 'Employer' || info.role === 'Employer' || info.accountType === 'EMPLOYER';
  const listing = String(info.listingImage || '').trim();
  if (isEmployer && listing && !images.storePhoto) images.storePhoto = listing;
  if (!isEmployer && listing && !images.profile) images.profile = listing;
  const image = isEmployer
    ? String(images.storePhoto || listing || base.image || '').trim()
    : String(images.profile || listing || base.image || '').trim();
  return {
    ...base,
    ...(info.name ? { name: info.name } : {}),
    ...(info.memberNo ? { memberNo: info.memberNo } : {}),
    ...(info.role === 'Employer' || info.role === 'Worker' ? { role: info.role } : {}),
    images,
    image: image || base.image,
  };
}

const LiveMatchDetailModal: React.FC<LiveMatchDetailModalProps> = ({
  row,
  onClose,
  context = 'live',
  adminGrade = null,
  onDelete,
  onCancelMatch,
  onSave,
}) => {
  const [regRating, setRegRating] = useState(0);
  const [appRating, setAppRating] = useState<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [regDraft, setRegDraft] = useState<MockUser | null>(null);
  const [appDraft, setAppDraft] = useState<MockUser | null>(null);
  const [listingOrigin, setListingOrigin] = useState<Record<string, unknown> | null>(null);
  const [listingLoading, setListingLoading] = useState(false);
  const [listingError, setListingError] = useState<string | null>(null);

  useEffect(() => {
    if (!row) {
      setRegRating(0);
      setAppRating(null);
      setIsEditing(false);
      setRegDraft(null);
      setAppDraft(null);
      setListingOrigin(null);
      setListingLoading(false);
      setListingError(null);
      return;
    }
    setIsEditing(false);
    setRegDraft({ ...row, images: cloneImages(row) });
    setAppDraft(row.target ? { ...row.target, images: cloneImages(row.target) } : null);
    setListingOrigin(null);
    setListingLoading(Boolean(isLiveMatchingAdminApiEnabled()));
    setListingError(null);

    let cancelled = false;
    const baseReg = getLiveMatchDisplayRating(row);
    const baseApp = row.target ? getLiveMatchDisplayRating(row.target) : null;
    setRegRating(baseReg);
    setAppRating(baseApp);

    void (async () => {
      const regLoginId = String(row.authorLoginId || '').trim();
      const appLoginId = String(row.applicantLoginId || row.target?.id || '').trim();
      const originFetchId = resolveAdminRecruitOriginFetchId(row);
      const adminRouteId = resolveAdminMatchCancelRouteId(row) || originFetchId;
      const menu = String(row.employmentType || row.category || '구인');
      const [regApi, appApi, regJoin, appJoin, memberDir, originDetail] = await Promise.all([
        regLoginId ? fetchLiveMatchMemberRating(regLoginId) : Promise.resolve(null),
        appLoginId ? fetchLiveMatchMemberRating(appLoginId) : Promise.resolve(null),
        regLoginId ? fetchMemberJoinInfo(regLoginId) : Promise.resolve(null),
        appLoginId ? fetchMemberJoinInfo(appLoginId) : Promise.resolve(null),
        isMemberSignupApiEnabled() ? fetchMemberDirectoryFromRegistrationApi() : Promise.resolve(null),
        originFetchId && isLiveMatchingAdminApiEnabled()
          ? fetchAdminRecruitOriginDetail(adminRouteId, { menu, originId: originFetchId })
          : Promise.resolve(null),
      ]);
      if (cancelled) return;
      setListingLoading(false);
      if (originDetail?.origin) {
        setListingOrigin(originDetail.origin);
        setListingError(null);
      } else if (originFetchId && isLiveMatchingAdminApiEnabled()) {
        setListingError('공고 등록 내용을 불러오지 못했습니다.');
      }
      if (regApi != null) setRegRating(regApi);
      else if (baseReg > 0) setRegRating(baseReg);
      if (row.target) {
        if (appApi != null) setAppRating(appApi);
        else if (baseApp != null && baseApp > 0) setAppRating(baseApp);
        else setAppRating(0);
      }
      const regMember = regLoginId ? findMemberByLoginId(memberDir, regLoginId) : null;
      const regBase: MockUser = regMember
        ? memberRegistrationToMockUser(regMember, {
            rating: regApi ?? baseReg,
            row,
          })
        : { ...row, images: cloneImages(row), rating: regApi ?? baseReg };
      setRegDraft(mergeJoinInfoIntoMember(regBase, regJoin));
      if (row.target) {
        setAppDraft((prev) =>
          mergeJoinInfoIntoMember(
            prev || { ...row.target!, images: cloneImages(row.target) },
            appJoin,
          ),
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [row]);

  const onRegImageChange = useCallback((key: LiveMatchImageKey, url: string) => {
    setRegDraft((prev) => {
      if (!prev) return prev;
      const { images, image } = applyImageKey(
        cloneImages(prev),
        key,
        url,
        prev.image || '',
        prev.role === 'Employer',
      );
      return { ...prev, images, image };
    });
  }, []);

  const onAppImageChange = useCallback((key: LiveMatchImageKey, url: string) => {
    setAppDraft((prev) => {
      if (!prev) return prev;
      const { images, image } = applyImageKey(
        cloneImages(prev),
        key,
        url,
        prev.image || '',
        prev.role === 'Employer',
      );
      return { ...prev, images, image };
    });
  }, []);

  const handleEditingChange = useCallback((editing: boolean) => {
    setIsEditing(editing);
  }, []);

  const saveMemberImages = async (member: MockUser | null, loginIdHint?: string) => {
    if (!member || !isMemberSignupApiEnabled()) return;
    const loginId = String(loginIdHint || member.authorLoginId || member.id || '').trim();
    if (!loginId) return;
    const payload = {
      id: loginId,
      name: member.name || loginId,
      role: member.role === 'Employer' ? 'Employer' : 'Worker',
      phone: member.phone || '',
      address: member.address || member.loc || '',
      status: member.status || 'Active',
      images: member.images || {},
      business: member.business,
    } as UserRegistrationData;
    await updateMemberProfileRemote(payload);
  };

  const handleSave = async (id: string, patch: Record<string, unknown>) => {
    const regLogin = String(row?.authorLoginId || regDraft?.id || '').trim();
    const appLogin = String(row?.applicantLoginId || appDraft?.id || '').trim();
    await saveMemberImages(regDraft, regLogin);
    if (appDraft) await saveMemberImages(appDraft, appLogin);
    if (onSave) {
      await onSave(id, {
        ...patch,
        ...(regDraft
          ? {
              image: regDraft.image,
              images: regDraft.images,
            }
          : {}),
        ...(appDraft
          ? {
              targetImage: appDraft.image,
              targetImages: appDraft.images,
            }
          : {}),
      });
    }
  };

  if (!row || !regDraft) return null;

  const applicant = isEditing ? appDraft : row.target;
  const modalTitle = detailModalTitle(context);
  const registrantAccent: SignupMirrorAccent = regDraft.role === 'Employer' ? 'amber' : 'cyan';
  const applicantAccent: SignupMirrorAccent = applicant?.role === 'Employer' ? 'amber' : 'cyan';
  const registrantForMirror: MockUser = {
    ...regDraft,
    rating: regRating,
  };
  const applicantForMirror: MockUser | undefined = applicant
    ? { ...applicant, rating: appRating ?? 0 }
    : undefined;

  const headerSubtitle = [row.employmentType, row.category, row.name].filter(Boolean).join(' · ');

  const metaLine = [
    row.date ? `매칭 시점 ${formatFullDateTime(row.date)}` : null,
    row.matchWindowExpiresAt ? `만료 ${formatFullDateTime(row.matchWindowExpiresAt)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const editFields = [
    { label: '표시 이름', key: 'name', value: row.name || '' },
    { label: '상태', key: 'status', value: row.status || '' },
  ];

  const cancelRouteId = resolveAdminMatchCancelRouteId(row);
  const performCancelMatch = canAdminCancelLiveMatch(row);
  const showCancelMatch = context === 'live' && Boolean(onCancelMatch);
  const listingMenu = String(
    listingOrigin?.matchSourcePage ||
      listingOrigin?.page ||
      row.employmentType ||
      row.category ||
      '구인',
  );

  return (
    <LiveMatchDetailShell
      titleId="live-match-detail-title"
      title={modalTitle}
      subtitle={headerSubtitle || '실시간 매칭'}
      metaLine={metaLine || null}
      icon={Network}
      onClose={onClose}
      adminGrade={adminGrade}
      recordId={row.id}
      onDelete={onDelete}
      onCancelMatch={onCancelMatch ? () => onCancelMatch(cancelRouteId) : undefined}
      canCancelMatch={showCancelMatch}
      canPerformCancelMatch={performCancelMatch}
      onSave={handleSave}
      editFields={editFields}
      isEditing={isEditing}
      onEditingChange={handleEditingChange}
      editHint="수정 모드 — 등록자·신청자 사진 URL과 표시 이름·상태를 바꾼 뒤 저장하세요"
    >
      <LiveMatchDetailColumn
        accentClass="text-cyan-100"
        gradientClass="bg-gradient-to-r from-cyan-900/40 to-transparent"
        label="등록자 상세"
        description="회원가입 정보 + 모바일 등록 공고 내용"
        ratingPill={<HeaderRatingPill label="등록자 평점" value={regRating} />}
        intro={
          <LiveMatchDetailIntro>
            {isEditing
              ? '사진 URL을 수정한 뒤 상단 저장을 누르면 회원 프로필에 반영됩니다.'
              : '등록자 회원가입 정보를 먼저 표시하고, 아래에 모바일 등록 공고 내용이 이어집니다.'}
          </LiveMatchDetailIntro>
        }
      >
        <LiveMatchSignupMirrorColumn
          user={registrantForMirror}
          accent={registrantAccent}
          columnTitle="등록자"
          columnSubtitle="원글 · 공고 등록 회원"
          variant="modal"
          editable={isEditing}
          onImageChange={onRegImageChange}
        />
        <div className="mt-4 border-t border-white/10 pt-4">
          <RecruitListingDetailBody
            origin={listingOrigin}
            menu={listingMenu}
            loading={listingLoading}
            error={listingError}
            embedded
          />
        </div>
      </LiveMatchDetailColumn>

      <LiveMatchDetailColumn
        accentClass="text-violet-100"
        gradientClass="bg-gradient-to-r from-violet-900/40 to-transparent"
        label="매칭 신청 상세"
        description="신청자 · 매칭 요청 회원 정보"
        ratingPill={
          applicant ? (
            <HeaderRatingPill label="신청자 평점" value={appRating ?? 0} />
          ) : (
            <span className="lmd-waiting-rating rounded-lg border border-dashed px-3 py-2 text-[12px] font-bold">
              신청자 평점 · 대기 중
            </span>
          )
        }
        intro={
          <LiveMatchDetailIntro>
            {isEditing
              ? '신청자 사진도 동일하게 URL을 수정할 수 있습니다.'
              : '신청자가 있으면 등록자와 동일한 카드·섹션 구조로 서류·회원 정보가 표시됩니다.'}
          </LiveMatchDetailIntro>
        }
      >
        {applicant && applicantForMirror ? (
          <LiveMatchSignupMirrorColumn
            user={applicantForMirror}
            accent={applicantAccent}
            columnTitle="매칭 신청자"
            columnSubtitle="신청 · 매칭 요청 회원"
            variant="modal"
            editable={isEditing}
            onImageChange={onAppImageChange}
          />
        ) : (
          <div className="flex min-h-[min(36vh,260px)] flex-col items-center justify-center gap-3 py-10 text-center">
            <Phone className="text-white/35" size={40} strokeWidth={1.25} />
            <p className="lmd-empty-title font-bold text-white/60">아직 매칭 신청자가 없습니다.</p>
            <p className="lmd-empty-desc max-w-md px-2 leading-relaxed text-white/50">
              모바일에서 매칭 신청이 들어오면 이 영역에 신청자 정보가 표시됩니다.
            </p>
          </div>
        )}
      </LiveMatchDetailColumn>
    </LiveMatchDetailShell>
  );
};

export default LiveMatchDetailModal;

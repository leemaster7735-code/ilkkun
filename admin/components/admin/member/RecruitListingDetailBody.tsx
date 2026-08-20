import React, { useMemo } from 'react';
import { ClipboardList, Loader2 } from 'lucide-react';
import { SignupPreviewApprovalSection, SignupPreviewReadField } from './signupPreviewUi';
import JobLocationMap from '../../common/map/JobLocationMap';
import {
  buildRecruitListingDetailFields,
  resolveRecruitListingAddress,
} from '../../../utils/recruitListingDetailDisplay';

export interface RecruitListingDetailBodyProps {
  origin: Record<string, unknown> | null;
  menu: string;
  loading?: boolean;
  error?: string | null;
  /** 좌측 컬럼 내 임베드 — 별도 전체폭 헤더 없이 컴팩트 표시 */
  embedded?: boolean;
}

const MAP_ROW_HEIGHT_DEFAULT = '200px';
const MAP_ROW_HEIGHT_DAILY = '500px';

function isDailyRecruitMenu(menu: string, origin?: Record<string, unknown> | null): boolean {
  const sources = [
    menu,
    origin?.matchSourcePage,
    origin?.page,
    origin?.employmentType,
    origin?.category,
  ].map((v) => String(v ?? '').trim());
  return sources.some((m) => m === '일당' || m.includes('일당'));
}

/** 매칭상세 좌측 컬럼 — 제목별 가로 3열 (좁은 컬럼에서도 유지) */
const EMBEDDED_FIELD_GRID_CLASS = 'recruit-listing-embedded-grid grid grid-cols-3 gap-3';

const RecruitListingDetailBody: React.FC<RecruitListingDetailBodyProps> = ({
  origin,
  menu,
  loading = false,
  error = null,
  embedded = false,
}) => {
  const fields = useMemo(
    () => (origin ? buildRecruitListingDetailFields(origin, menu) : []),
    [origin, menu],
  );

  const menuLabel = String(menu || origin?.matchSourcePage || origin?.employmentType || '구인').trim();
  const isDaily = isDailyRecruitMenu(menuLabel, origin);
  /** 실시간매칭 매칭상세(embedded) — 개인·기업 동일 3열·큰 지도 */
  const useEmbeddedLayout = embedded;
  const mapHeight = useEmbeddedLayout || isDaily ? MAP_ROW_HEIGHT_DAILY : MAP_ROW_HEIGHT_DEFAULT;
  const mapAddress = useMemo(
    () => (origin ? resolveRecruitListingAddress(origin).replace(/\s*\(내\s*위치\)\s*/gi, '').trim() : ''),
    [origin],
  );

  if (loading) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 text-center ${
          embedded ? 'min-h-[120px] rounded-xl border border-dashed border-white/10 bg-slate-900/30 px-4 py-8' : 'min-h-[180px] px-6 py-10'
        }`}
      >
        <Loader2 size={24} className="animate-spin text-violet-300/70" />
        <p className="text-sm font-semibold text-white/55">공고 등록 내용을 불러오는 중…</p>
      </div>
    );
  }

  if (!origin) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 text-center ${
          embedded ? 'min-h-[120px] rounded-xl border border-dashed border-white/10 bg-slate-900/30 px-4 py-8' : 'min-h-[180px] px-6 py-10'
        }`}
      >
        <ClipboardList size={24} className="text-white/25" />
        <p className="text-sm font-semibold text-white/50">
          {error || '공고 등록 내용을 불러오지 못했습니다.'}
        </p>
        {!embedded ? (
          <p className="max-w-md text-[11px] leading-relaxed text-white/35">
            서버에 원글 데이터가 없거나 API 연동이 비활성화된 경우입니다.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={embedded ? '' : 'flex flex-col'}>
      {!embedded ? (
        <div className="shrink-0 border-b border-white/[0.06] bg-gradient-to-r from-violet-950/35 to-transparent px-4 py-2.5 sm:px-5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-violet-200/90">
            {menuLabel} 등록 상세
          </p>
          <p className="text-[11px] text-white/45">모바일 등록 화면에서 입력한 공고 내용 전체</p>
        </div>
      ) : null}

      <div className={embedded ? '' : 'px-3 py-4 sm:px-4'}>
        <SignupPreviewApprovalSection
          title={embedded ? `${menuLabel} 등록 상세` : '등록 공고 정보'}
          subtitle="접수번호·급여·면접·출근·상세내용 등"
          accent="violet"
        >
          {fields.length === 0 ? (
            <p className="text-sm text-white/45">표시할 등록 필드가 없습니다.</p>
          ) : (
            <div
              className={
                useEmbeddedLayout
                  ? EMBEDDED_FIELD_GRID_CLASS
                  : isDaily
                    ? EMBEDDED_FIELD_GRID_CLASS
                    : `grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3`
              }
            >
              {fields.map((f) => (
                <div
                  key={f.label}
                  className={
                    f.label === '상세 내용'
                      ? useEmbeddedLayout || isDaily
                        ? 'col-span-3'
                        : 'sm:col-span-2 lg:col-span-3'
                      : undefined
                  }
                >
                  <SignupPreviewReadField label={f.label}>
                    {f.label === '상세 내용' ? (
                      <span className="block whitespace-pre-wrap text-[14px] font-medium leading-relaxed text-white/90">
                        {f.value}
                      </span>
                    ) : (
                      f.value
                    )}
                  </SignupPreviewReadField>
                </div>
              ))}
            </div>
          )}
        </SignupPreviewApprovalSection>
      </div>

      {mapAddress ? (
        <div
          className={
            embedded
              ? 'mt-3 rounded-xl border border-white/10 bg-slate-950/40 p-3'
              : 'shrink-0 border-t border-white/[0.06] bg-slate-950/40 px-4 py-3 sm:px-5'
          }
        >
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-200/90">근무지 지도</p>
          <JobLocationMap address={mapAddress} height={mapHeight} className="w-full min-w-0" />
        </div>
      ) : null}
    </div>
  );
};

export default RecruitListingDetailBody;

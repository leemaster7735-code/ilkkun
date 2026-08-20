/**
 * 「심부름완료」 카드 클릭 시 출력되는 *세로(좌우) 분할* 상세 모달.
 *
 * 컨테이너 박스를 좌·우 두 패널로 나눠
 *   - 왼쪽: 등록자 정보 (이름·회원번호·연락처·이메일·주소·상호명 등)
 *   - 오른쪽: 신청자 정보 (매칭 행에서 추출한 신청자 프로필)
 * 을 동시에 출력합니다. 가운데 분리선 + 상단에 매칭완료 일시·심부름 제목·접수번호를 표기합니다.
 *
 * 2026-05 신규: 심부름 다중신청·매칭완료 후 정보 페이지(요구사항 3-b).
 */

import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  Calendar as CalendarIcon,
  Receipt,
  User as UserIcon,
  Briefcase,
  IdCard,
  Star,
} from 'lucide-react';
import { formatPersonalMemberNoDisplay } from '../../../../services/errand/errandPlatform';
import { formatCompanyMemberNoForDisplay } from '../../../../services/errand/errandPlatform';
import { registrantMemberNoRaw } from '../../utils/listingAuthorDisplay';
import {
  getErrandListTitle,
  getEnterpriseErrandReceiptNo,
  isEnterpriseErrandListing,
} from '../../../../services/errand/errandListingDisplay';
import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';

type AnyRecord = Record<string, unknown>;

type ErrandCompletedDetailModalProps = {
  isOpen: boolean;
  /** 매칭완료된 *원글* (category=심부름, isMatchHistory=false, status=매칭완료) */
  origin: AnyRecord | null;
  /** 같은 원글의 *매칭완료 행* — origin 만 있으면 한쪽 신청자 정보가 비어보일 수 있음 */
  matchRow: AnyRecord | null;
  onClose: () => void;
};

/** 매칭완료 시각 — 'matchedAt' 또는 'completedAt' 별칭 */
function pickCompletedMs(matchRow: AnyRecord | null, origin: AnyRecord | null): number | null {
  const cands: unknown[] = [
    matchRow?.errandCompletedAt,
    matchRow?.matchedAt,
    matchRow?.completedAt,
    origin?.errandCompletedAt,
    origin?.matchedAt,
    origin?.completedAt,
  ];
  for (const v of cands) {
    if (v == null) continue;
    const n = typeof v === 'number' ? v : Number(v);
    if (Number.isFinite(n) && n > 0) return n;
    const t = typeof v === 'string' ? Date.parse(v) : NaN;
    if (Number.isFinite(t) && t > 0) return t;
  }
  return null;
}

function fmtKoreanDateTime(ms: number | null): string {
  if (!ms) return '—';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${da} ${h}:${mi}`;
}

/** 등록자 측 정보 추출 — origin 의 author* / registrant* 별칭을 흡수 */
function pickPosterInfo(origin: AnyRecord | null) {
  const o = origin || {};
  const name = String(
    (o as any).name || (o as any).authorName || (o as any).registrantName || '',
  ).trim();
  const phone = String(
    (o as any).authorPhone ||
      (o as any).registrantPhone ||
      (o as any).registrantStorePhone ||
      (o as any).phone ||
      '',
  ).trim();
  const email = String((o as any).authorEmail || (o as any).registrantEmail || '').trim();
  const address = String(
    (o as any).authorAddress || (o as any).registrantSignupAddress || (o as any).address || '',
  ).trim();
  const storeName = String(
    (o as any).storeName || (o as any).businessName || (o as any).tradeName || '',
  ).trim();
  const photo = String(
    (o as any).storeMainPhoto || (o as any).image || (o as any).profilePhoto || '',
  ).trim();
  return { name, phone, email, address, storeName, photo };
}

/** 신청자 측 정보 추출 — handleErrandApplyToMatchHistory 가 미리 채워둔 matchRequester* 별칭 사용 */
function pickApplicantInfo(matchRow: AnyRecord | null) {
  const r = matchRow || {};
  const name = String((r as any).matchRequesterName || '').trim();
  const memberNo = String((r as any).matchRequesterMemberNo || '').trim();
  const phone = String(
    (r as any).matchRequesterPhone || (r as any).matchedPartner?.phone || '',
  ).trim();
  const email = String((r as any).matchRequesterEmail || '').trim();
  const address = String((r as any).matchRequesterAddress || '').trim();
  const age = String((r as any).matchRequesterAge || '').trim();
  const role = String((r as any).matchRequesterRole || '').trim();
  const photo = String((r as any).matchRequesterPhotoUrl || '').trim();
  return { name, memberNo, phone, email, address, age, role, photo };
}

function InfoRow({
  icon,
  label,
  value,
  mono = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/10 bg-black/40 text-white/55">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/45">{label}</p>
        <p
          className={`mt-0.5 break-words text-[12px] font-semibold leading-snug text-white/92 ${mono ? 'font-mono tabular-nums' : ''}`}
        >
          {value || '—'}
        </p>
      </div>
    </div>
  );
}

function PersonPanel({
  side,
  accent,
  title,
  subtitle,
  badge,
  photo,
  rows,
}: {
  side: 'left' | 'right';
  /** 좌우 색감 분리(왼쪽 amber=등록자, 오른쪽 cyan=신청자) */
  accent: 'amber' | 'cyan';
  title: string;
  subtitle: string;
  badge?: string;
  photo?: string;
  rows: Array<{ icon: React.ReactNode; label: string; value: string; mono?: boolean }>;
}) {
  const colorByAccent =
    accent === 'amber'
      ? {
          ring: 'border-amber-400/35',
          headerBg: 'bg-amber-500/[0.07]',
          headerText: 'text-amber-200/95',
          badgeBg: 'bg-amber-500/15 border-amber-400/40 text-amber-100',
        }
      : {
          ring: 'border-cyan-400/35',
          headerBg: 'bg-cyan-500/[0.07]',
          headerText: 'text-cyan-200/95',
          badgeBg: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-100',
        };
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border ${colorByAccent.ring} bg-black/30`}
    >
      <div
        className={`flex items-center gap-2 border-b border-white/[0.06] px-3 py-2 ${colorByAccent.headerBg}`}
      >
        <span className={`text-[10px] font-black uppercase tracking-[0.2em] ${colorByAccent.headerText}`}>
          {side === 'left' ? '등록자' : '신청자'}
        </span>
        {badge ? (
          <span
            className={`ml-auto rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${colorByAccent.badgeBg}`}
          >
            {badge}
          </span>
        ) : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        <div className="flex items-center gap-3">
          <div
            className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border ${colorByAccent.ring} bg-slate-900`}
          >
            {photo ? (
              <img
                src={photo}
                alt={title}
                className="h-full w-full object-cover"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-white/30">
                <UserIcon size={22} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-black tracking-tight text-white">{title || '—'}</p>
            {subtitle ? (
              <p className="mt-0.5 truncate text-[10px] font-semibold text-white/55">{subtitle}</p>
            ) : null}
          </div>
        </div>
        <div className="mt-1 space-y-2">
          {rows.map((r, idx) => (
            <InfoRow key={`${side}-${idx}-${r.label}`} {...r} />
          ))}
        </div>
      </div>
    </div>
  );
}

const ErrandCompletedDetailModal: React.FC<ErrandCompletedDetailModalProps> = ({
  isOpen,
  origin,
  matchRow,
  onClose,
}) => {
  const poster = useMemo(() => pickPosterInfo(origin), [origin]);
  const applicant = useMemo(() => pickApplicantInfo(matchRow), [matchRow]);

  const completedMs = useMemo(() => pickCompletedMs(matchRow, origin), [matchRow, origin]);

  const title = origin ? getErrandListTitle(origin) : ERRAND_CATEGORY_CANONICAL;
  const receiptNo = origin ? getEnterpriseErrandReceiptNo(origin) : '—';
  const enterprise = origin ? isEnterpriseErrandListing(origin) : false;

  /** 회원번호 표시(왼쪽 패널 헤더 배지) — 기업은 UN-…, 개인은 IL-… 포맷 */
  const posterMemberRaw = origin ? registrantMemberNoRaw(origin) : undefined;
  const posterMemberDisplay = enterprise
    ? formatCompanyMemberNoForDisplay(posterMemberRaw)
    : formatPersonalMemberNoDisplay(posterMemberRaw ?? ((origin as any)?.authorUserId as string | undefined));

  if (!isOpen || !origin) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10080] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="relative flex h-[90vh] max-h-[680px] w-[95vw] max-w-[840px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 via-slate-950 to-black shadow-[0_24px_72px_rgba(0,0,0,0.6)]">
        {/* 상단 — 닫기 + 매칭완료 메타 */}
        <div className="relative border-b border-white/10 bg-black/35 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white/85 hover:bg-white/10 active:scale-[0.96]"
            aria-label="닫기"
          >
            <X size={18} />
          </button>
          <div className="flex flex-wrap items-center gap-2 pr-12">
            <span className="flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black tracking-wider text-emerald-200">
              <CheckCircle2 size={11} /> 매칭완료
            </span>
            <h2 className="min-w-0 flex-1 truncate text-[14px] font-black tracking-tight text-white">
              {title}
            </h2>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-semibold tabular-nums text-white/60">
            <span className="flex items-center gap-1">
              <Receipt size={11} className="text-cyan-300/80" />
              접수 <span className="font-mono text-white/90">{receiptNo}</span>
            </span>
            <span className="flex items-center gap-1">
              <CalendarIcon size={11} className="text-violet-300/80" />
              완료 <span className="font-mono text-white/90">{fmtKoreanDateTime(completedMs)}</span>
            </span>
          </div>
        </div>

        {/* 본문 — 가로 2분할(왼:등록자 / 오:신청자) */}
        <div className="flex min-h-0 flex-1 gap-2 p-3">
          <PersonPanel
            side="left"
            accent="amber"
            title={poster.name || '등록자'}
            subtitle={[enterprise ? '기업회원' : '개인회원', poster.storeName ? `상호 ${poster.storeName}` : '']
              .filter(Boolean)
              .join(' · ')}
            badge={posterMemberDisplay}
            photo={poster.photo}
            rows={[
              { icon: <UserIcon size={11} />, label: '이름', value: poster.name },
              {
                icon: <Briefcase size={11} />,
                label: '상호명',
                value: poster.storeName,
              },
              { icon: <Phone size={11} />, label: '연락처', value: poster.phone, mono: true },
              { icon: <Mail size={11} />, label: '이메일', value: poster.email },
              { icon: <MapPin size={11} />, label: '주소', value: poster.address },
            ]}
          />
          <PersonPanel
            side="right"
            accent="cyan"
            title={applicant.name || '신청자'}
            subtitle={applicant.role === 'EMPLOYER' ? '기업회원' : '개인회원'}
            badge={
              applicant.memberNo
                ? applicant.role === 'EMPLOYER'
                  ? formatCompanyMemberNoForDisplay(applicant.memberNo)
                  : formatPersonalMemberNoDisplay(applicant.memberNo)
                : '—'
            }
            photo={applicant.photo}
            rows={[
              { icon: <UserIcon size={11} />, label: '이름', value: applicant.name },
              { icon: <IdCard size={11} />, label: '회원번호', value: applicant.memberNo, mono: true },
              { icon: <Phone size={11} />, label: '연락처', value: applicant.phone, mono: true },
              { icon: <Mail size={11} />, label: '이메일', value: applicant.email },
              { icon: <MapPin size={11} />, label: '주소', value: applicant.address },
              { icon: <Star size={11} />, label: '나이', value: applicant.age ? `${applicant.age}세` : '' },
            ]}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default ErrandCompletedDetailModal;

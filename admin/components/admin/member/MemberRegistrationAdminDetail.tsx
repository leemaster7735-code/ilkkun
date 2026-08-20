import React, { useEffect } from 'react';
import { MapPin } from 'lucide-react';
import { UserRegistrationData } from '../../../types';
import { formatPhoneNumber } from '../../../utils/formatPhoneNumber';
import { SIGNUP_EMAIL_DOMAINS, SIGNUP_JOB_CATEGORIES } from '../data/signupFormDisplay';
import MemberDocImageField from './MemberDocImageField';

const fieldClass =
  'w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-[15px] text-white outline-none focus:border-cyan-500/40';
const labelClass = 'mb-1 block text-[11px] font-bold uppercase tracking-wider text-white/45';

export const MEMBER_DETAIL_IMAGE_KEYS = [
  'profile',
  'license',
  'alien',
  'certificate',
  'businessReg',
  'storePhoto',
] as const;
export type MemberDetailImageKey = (typeof MEMBER_DETAIL_IMAGE_KEYS)[number];

/** 승인대기 모달 등 읽기 전용 화면에서도 동일 라벨 사용 */
export const MEMBER_DETAIL_IMAGE_LABELS: Record<MemberDetailImageKey, string> = {
  profile: '증명사진 (정면)',
  license: '운전면허증',
  alien: '외국인등록증',
  certificate: '보건증 · 자격증 이미지',
  businessReg: '사업자 사본',
  storePhoto: '매장 사진',
};

export interface MemberRegistrationAdminDetailProps {
  draft: UserRegistrationData;
  patch: (p: Partial<UserRegistrationData>) => void;
  patchImage: (key: MemberDetailImageKey, url: string) => void;
  patchBusiness: (p: Partial<NonNullable<UserRegistrationData['business']>>) => void;
  geoLatStr: string;
  geoLngStr: string;
  setGeoLatStr: (v: string) => void;
  setGeoLngStr: (v: string) => void;
  /** Daum 우편번호 주소 검색 */
  onAddressSearch?: () => void;
}

function Section({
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
  const line = accent === 'cyan' ? 'from-cyan-500/60 to-transparent' : 'from-violet-500/60 to-transparent';
  return (
    <section className="rounded-2xl border border-white/10 bg-slate-950/50 p-5 shadow-inner shadow-black/20">
      <div className={`mb-4 h-px w-12 rounded-full bg-gradient-to-r ${line}`} />
      <h3 className="text-[15px] font-bold text-white">{title}</h3>
      {subtitle ? <p className="mt-1 text-xs leading-relaxed text-white/45">{subtitle}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

const MemberRegistrationAdminDetail: React.FC<MemberRegistrationAdminDetailProps> = ({
  draft,
  patch,
  patchImage,
  patchBusiness,
  geoLatStr,
  geoLngStr,
  setGeoLatStr,
  setGeoLngStr,
  onAddressSearch,
}) => {
  const isWorker = draft.role === 'Worker';
  const accent: 'cyan' | 'violet' = isWorker ? 'cyan' : 'violet';
  const jobCategory = draft.jobCategory || 'construction';
  const isForeigner = Boolean(draft.isForeigner);

  useEffect(() => {
    const front = draft.registrationNumberFront || '';
    const back = draft.registrationNumberBack || '';
    if (front.length === 6 && back.length >= 1) {
      const genderDigit = back.charAt(0);
      const yy = parseInt(front.substring(0, 2), 10);
      const mm = parseInt(front.substring(2, 4), 10);
      const dd = parseInt(front.substring(4, 6), 10);
      let yearPrefix = 1900;
      if (['3', '4', '7', '8'].includes(genderDigit)) yearPrefix = 2000;
      else if (['0', '9'].includes(genderDigit)) yearPrefix = 1800;
      const birthYear = yearPrefix + yy;
      const today = new Date();
      let age = today.getFullYear() - birthYear;
      const birthDate = new Date(birthYear, mm - 1, dd);
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
      const nextAge = age >= 0 ? String(age) : '';
      if (nextAge !== (draft.age || '')) patch({ age: nextAge });
    } else if (draft.age) {
      patch({ age: '' });
    }
  }, [draft.registrationNumberFront, draft.registrationNumberBack, draft.age, patch]);

  const biz = draft.business || {
    number: '',
    name: draft.tradeName || '',
    address: '',
    phone: draft.phone || '',
  };

  const renderImageCell = (key: MemberDetailImageKey) => (
    <MemberDocImageField
      key={key}
      imageKey={key}
      url={draft.images?.[key] || ''}
      onChange={(next) => patchImage(key, next)}
    />
  );

  const pillOn =
    accent === 'cyan'
      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
      : 'border-violet-500/50 bg-violet-500/15 text-violet-200';
  const pillOff = 'border-white/10 bg-black/25 text-white/45 hover:border-white/20';

  return (
    <div className="space-y-5">
      <Section
        title={isWorker ? '신원 확인 서류' : '기업 서류'}
        subtitle="모바일 회원가입 시 제출·등록된 이미지와 동일 항목입니다."
        accent={accent}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {isWorker ? (
            <>
              {renderImageCell('profile')}
              {renderImageCell('alien')}
              {renderImageCell('license')}
              {renderImageCell('certificate')}
            </>
          ) : (
            <>
              {renderImageCell('businessReg')}
              {renderImageCell('storePhoto')}
            </>
          )}
        </div>
        {isWorker ? (
          <div>
            <span className={labelClass}>국적 구분</span>
            <div className="mt-1.5 flex gap-2">
              <button
                type="button"
                onClick={() => patch({ isForeigner: false })}
                className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${!isForeigner ? pillOn : pillOff}`}
              >
                내국인
              </button>
              <button
                type="button"
                onClick={() => patch({ isForeigner: true })}
                className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${isForeigner ? pillOn : pillOff}`}
              >
                외국인
              </button>
            </div>
          </div>
        ) : null}
      </Section>

      {!isWorker ? (
        <Section title="사업자 정보" subtitle="사업자등록 및 사업장 연락처 (모바일 기업 가입 항목)" accent={accent}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>사업자등록번호</label>
              <input
                type="text"
                value={biz.number}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                  const formatted = digits
                    .replace(/^(\d{3})(\d)/, '$1-$2')
                    .replace(/^(\d{3}-\d{2})(\d+)/, '$1-$2')
                    .slice(0, 12);
                  patchBusiness({ number: formatted });
                }}
                className={fieldClass}
                placeholder="000-00-00000"
              />
            </div>
            <div>
              <label className={labelClass}>상호명</label>
              <input
                type="text"
                value={biz.name}
                onChange={(e) => patchBusiness({ name: e.target.value })}
                className={fieldClass}
              />
            </div>
            <p className="md:col-span-2 text-[11px] text-white/35">
              사업장 주소는 아래 「인적 사항 · 연락처」에서 기본 주소와 나머지 주소로 구분해 입력합니다.
            </p>
            <div>
              <label className={labelClass}>사업장 전화</label>
              <input
                type="tel"
                value={biz.phone}
                onChange={(e) => patchBusiness({ phone: formatPhoneNumber(e.target.value) })}
                className={fieldClass}
              />
            </div>
          </div>
        </Section>
      ) : null}

      {isWorker ? (
        <Section title="전문 분야" subtitle="가입 시 선택한 직종과 동일하게 표시합니다." accent={accent}>
          <div className="flex flex-wrap gap-2">
            {SIGNUP_JOB_CATEGORIES.map((job) => (
              <button
                key={job.value}
                type="button"
                onClick={() => patch({ jobCategory: job.value })}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  jobCategory === job.value ? pillOn : pillOff
                }`}
              >
                <job.icon size={16} />
                {job.label}
              </button>
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="계정" accent={accent}>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>회원 구분</label>
            <select
              value={draft.role}
              onChange={(e) => patch({ role: e.target.value })}
              className={fieldClass}
            >
              <option value="Worker">개인회원</option>
              <option value="Employer">기업회원</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>회원번호</label>
            <input
              type="text"
              value={draft.memberNo || ''}
              onChange={(e) => patch({ memberNo: e.target.value })}
              className={fieldClass}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>로그인 ID</label>
            <input type="text" readOnly value={draft.id} className={`${fieldClass} cursor-not-allowed text-white/50`} />
          </div>
          <p className="md:col-span-2 text-[11px] text-white/35">비밀번호는 보안상 여기서 표시하거나 변경하지 않습니다.</p>
        </div>
      </Section>

      <Section title="인적 사항 · 연락처" accent={accent}>
        {/* 1행: 성명 · 주민등록번호 · 나이 */}
        <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3">
            <label className={labelClass}>{isWorker ? '성명' : '대표자 성명'}</label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
              className={fieldClass}
              autoComplete="off"
            />
          </div>
          <div className="lg:col-span-6">
            <label className={labelClass}>주민등록번호</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={draft.registrationNumberFront || ''}
                onChange={(e) =>
                  patch({
                    registrationNumberFront: e.target.value.replace(/[^0-9]/g, '').slice(0, 6),
                  })
                }
                placeholder="앞 6자리"
                className={`${fieldClass} max-w-[11rem] text-center tracking-widest`}
              />
              <span className="text-white/30">·</span>
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2 sm:max-w-[14rem]">
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft.registrationNumberBack || ''}
                  onChange={(e) =>
                    patch({
                      registrationNumberBack: e.target.value.replace(/[^0-9]/g, '').slice(0, 1),
                    })
                  }
                  className="w-8 bg-transparent text-center text-sm text-white outline-none"
                  placeholder="●"
                />
                <span className="text-sm text-white/25 tracking-widest">●●●●●●</span>
              </div>
            </div>
          </div>
          <div className="lg:col-span-3">
            <label className={labelClass}>나이</label>
            <p
              className={`rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm ${accent === 'cyan' ? 'text-cyan-300' : 'text-violet-300'}`}
            >
              {draft.age ? `${draft.age}세` : '주민번호 입력 시 계산'}
            </p>
          </div>
        </div>

        {/* 2행: 휴대폰 · 이메일 */}
        <div className="grid gap-4 border-t border-white/10 pt-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>휴대폰</label>
            <input
              type="tel"
              value={draft.phone}
              onChange={(e) => patch({ phone: formatPhoneNumber(e.target.value) })}
              className={fieldClass}
              autoComplete="off"
            />
          </div>
          <div>
            <label className={labelClass}>이메일</label>
            <div className="flex min-w-0 flex-wrap items-stretch gap-2">
              <input
                type="text"
                value={draft.emailLocal || ''}
                onChange={(e) => patch({ emailLocal: e.target.value })}
                className={`${fieldClass} min-w-[8rem] flex-1`}
                autoComplete="off"
              />
              <span className="flex items-center text-white/35">@</span>
              <select
                value={draft.emailDomain || 'naver.com'}
                onChange={(e) => patch({ emailDomain: e.target.value })}
                className={`${fieldClass} w-full min-w-[10rem] sm:flex-1`}
              >
                {SIGNUP_EMAIL_DOMAINS.map((d) => (
                  <option key={d.value} value={d.value} className="bg-slate-900">
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 3행: 주소 — 기본 / 나머지 한 줄에서 구분 */}
        <div className="border-t border-white/10 pt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label className={labelClass}>주소</label>
            {onAddressSearch ? (
              <button
                type="button"
                onClick={onAddressSearch}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/20"
              >
                <MapPin size={13} />
                주소 검색
              </button>
            ) : null}
          </div>
          {isWorker ? (
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-stretch">
              <div className="min-w-0 flex-1">
                <span className="mb-1 block text-[9px] font-bold uppercase tracking-wide text-white/35">기본 주소</span>
                <input
                  type="text"
                  value={draft.addressMain ?? ''}
                  onChange={(e) => {
                    const main = e.target.value;
                    const det = (draft.detailAddress ?? '').trim();
                    patch({
                      addressMain: main,
                      address: [main, det].filter(Boolean).join(' ').trim(),
                    });
                  }}
                  className={fieldClass}
                  autoComplete="off"
                  placeholder="도로명·지번 등"
                />
              </div>
              <div className="hidden items-center justify-center px-0.5 pt-5 text-white/20 sm:flex" aria-hidden>
                |
              </div>
              <div className="min-w-0 flex-1">
                <span className="mb-1 block text-[9px] font-bold uppercase tracking-wide text-white/35">나머지 주소</span>
                <input
                  type="text"
                  value={draft.detailAddress ?? ''}
                  onChange={(e) => {
                    const det = e.target.value;
                    const main = (draft.addressMain ?? '').trim();
                    patch({
                      detailAddress: det,
                      address: [main, det].filter(Boolean).join(' ').trim(),
                    });
                  }}
                  className={fieldClass}
                  autoComplete="off"
                  placeholder="동·호수, 건물명 등"
                />
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-stretch">
              <div className="min-w-0 flex-1">
                <span className="mb-1 block text-[9px] font-bold uppercase tracking-wide text-white/35">사업장 기본 주소</span>
                <input
                  type="text"
                  value={draft.businessAddressMain ?? ''}
                  onChange={(e) => {
                    const main = e.target.value;
                    const det = (draft.businessDetailAddress ?? '').trim();
                    const joined = [main, det].filter(Boolean).join(' ').trim();
                    patch({
                      businessAddressMain: main,
                      address: joined || draft.address,
                      business: { ...biz, address: joined || biz.address },
                    });
                  }}
                  className={fieldClass}
                  autoComplete="off"
                  placeholder="도로명·지번 등"
                />
              </div>
              <div className="hidden items-center justify-center px-0.5 pt-5 text-white/20 sm:flex" aria-hidden>
                |
              </div>
              <div className="min-w-0 flex-1">
                <span className="mb-1 block text-[9px] font-bold uppercase tracking-wide text-white/35">나머지 주소</span>
                <input
                  type="text"
                  value={draft.businessDetailAddress ?? ''}
                  onChange={(e) => {
                    const det = e.target.value;
                    const main = (draft.businessAddressMain ?? '').trim();
                    const joined = [main, det].filter(Boolean).join(' ').trim();
                    patch({
                      businessDetailAddress: det,
                      address: joined || draft.address,
                      business: { ...biz, address: joined || biz.address },
                    });
                  }}
                  className={fieldClass}
                  autoComplete="off"
                  placeholder="층·호 등"
                />
              </div>
            </div>
          )}
        </div>
      </Section>

      {isWorker ? (
        <Section title="보유 자격 · 면허 (텍스트)" subtitle="가입 시 입력한 자격증 명칭" accent={accent}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>자격증 1</label>
              <input
                type="text"
                value={draft.certificate1 || ''}
                onChange={(e) => patch({ certificate1: e.target.value })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className={labelClass}>자격증 2</label>
              <input
                type="text"
                value={draft.certificate2 || ''}
                onChange={(e) => patch({ certificate2: e.target.value })}
                className={fieldClass}
              />
            </div>
          </div>
        </Section>
      ) : null}

      <Section title="소개" accent={accent}>
        <textarea
          value={draft.introduction || ''}
          onChange={(e) => patch({ introduction: e.target.value })}
          rows={4}
          placeholder="가입 시 입력한 자기소개"
          className={`${fieldClass} resize-none`}
        />
      </Section>

      <Section
        title="위치 좌표"
        subtitle="지도·거리 기능에 쓰이는 위도·경도입니다. 비워 두면 좌표를 사용하지 않습니다."
        accent={accent}
      >
        <div className="flex items-start gap-2 text-[11px] text-white/35">
          <MapPin size={14} className="mt-0.5 shrink-0 text-white/45" />
          <span>가입 시 주소 검색으로 채워진 값이 있으면 그대로 표시됩니다.</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>위도</label>
            <input
              type="text"
              value={geoLatStr}
              onChange={(e) => setGeoLatStr(e.target.value)}
              className={`${fieldClass} text-xs`}
              placeholder="예: 37.5665"
            />
          </div>
          <div>
            <label className={labelClass}>경도</label>
            <input
              type="text"
              value={geoLngStr}
              onChange={(e) => setGeoLngStr(e.target.value)}
              className={`${fieldClass} text-xs`}
              placeholder="예: 126.9780"
            />
          </div>
        </div>
      </Section>
    </div>
  );
};

export default MemberRegistrationAdminDetail;

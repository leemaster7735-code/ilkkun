/**
 * 일당 목록·상세 카드 확장 본문 — 일당 전용.
 */
import React from 'react';
import RoadArrow from '../mobile/common/RoadArrow';
import { RecruitPersonalMessageBox } from '../mobile/common/RecruitPersonalMessageBox';
import { isDailyMenuCardMatching } from '../../services/daily/dailyMenuRules';
import {
  recruitDailyCardDisplayState,
  type RecruitActiveMhCountIndex,
} from '../../services/daily/dailyMatchHelpers';
import { formatWorkPeriodCardLine } from '../mobile/utils/formatter';
import {
  getCommuteDetailLabelDisplay,
  getCommuteDisplay,
  getInterviewDisplay,
  getInterviewTimeDisplay,
  isDailyEmployerPostingRow,
  isInterviewHireAfterListing,
} from './ui/DailyListingCommuteDisplay';
import {
  getCategoryStyles,
  getPayTypeColor,
  normalizeRecruitPayType,
  renderCategoryWithDot,
  type RecruitPageAccent,
} from './ui/DailyListingCardChipStyles';
import { DAILY_PAGE_TITLE, DAILY_STATUS } from '../../services/daily/dailyUiCanonical';

function DetailInlineRow({ label, value }: { label: string; value: unknown }) {
  const text = value == null ? '' : String(value).trim();
  if (!text) return null;
  return (
    <p className="text-[10px] leading-snug text-white/80">
      <span className="font-bold text-white/45">{label}: </span>
      {text}
    </p>
  );
}

function DetailBorderBox({ label, value }: { label: string; value: unknown }) {
  const text = value == null ? '' : String(value).trim();
  if (!text) return null;
  return (
    <div className="min-w-0 rounded-md border border-white/18 bg-black/35 px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="truncate text-[9px] leading-snug">
        <span className="font-bold text-yellow-400">{label}</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{text}</span>
      </p>
    </div>
  );
}

/** 구직·일당·아르바이트 상세 — 휴무형태(좌) · 출근일자(우) 한 줄 */
function DetailHolidayCommuteRow({ holiday, commute }: { holiday?: string; commute?: string }) {
  const h = String(holiday || '').trim();
  const c = String(commute || '').trim();
  if (!h && !c) return null;
  const box = (label: string, value: string, flexClass: string) => (
    <div
      className={`min-w-0 ${flexClass} rounded-md border border-white/18 bg-black/35 px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]`}
    >
      <p className="truncate text-[9px] leading-snug">
        <span className="font-bold text-yellow-400">{label}</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{value}</span>
      </p>
    </div>
  );
  return (
    <div key="holidayCommuteRow" className="col-span-2 flex min-w-0 items-stretch gap-1.5">
      {h ? box('휴무형태', h, 'flex-1') : null}
      {c ? box('출근일자', c, h ? 'flex-1' : 'w-full') : null}
    </div>
  );
}

function InterviewDateFullWidthBox({ date }: { date: string }) {
  return (
    <div className="w-full min-w-0 rounded-md border border-white/18 bg-black/35 px-2 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="text-[9px] leading-snug">
        <span className="font-bold text-yellow-400">면접일자</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{date}</span>
      </p>
    </div>
  );
}

function InterviewTimeFullWidthBox({ time }: { time: string }) {
  return (
    <div className="w-full min-w-0 rounded-md border border-white/18 bg-black/35 px-2 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="text-[9px] leading-snug">
        <span className="font-bold text-yellow-400">면접시간</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{time}</span>
      </p>
    </div>
  );
}

/** 일당구인상세 — 근무시간 가로 전체(짤림 방지, 면접일자와 동일 패턴) */
function WorkTimeFullWidthBox({ time }: { time: string }) {
  return (
    <div className="w-full min-w-0 rounded-md border border-white/18 bg-black/35 px-2 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="break-words text-[9px] leading-snug">
        <span className="font-bold text-yellow-400">근무시간</span>
        <span className="text-white/45"> : </span>
        <span className="font-semibold text-white/88">{time}</span>
      </p>
    </div>
  );
}

function boolLabel(v: unknown): string {
  if (v === true) return '있음';
  if (v === false) return '없음';
  return '';
}

function RecruitDetailInlineFields({
  item,
  pageTitle,
  boxed = false,
}: {
  item: Record<string, unknown> & Record<string, any>;
  pageTitle: string;
  boxed?: boolean;
}) {
  const Field = boxed ? DetailBorderBox : DetailInlineRow;
  const menu = String(pageTitle || '').trim();
  const isSeeker = String(item.type || '').trim() === 'seeker';
  const skill = String(item.skill || '').trim();
  const skillLevel = String(item.skillLevel || '').trim();
  const skillDisplay = skill || skillLevel;
  const periodLine = item.period ? formatWorkPeriodCardLine(String(item.period)) : '';
  const commuteStr = getCommuteDisplay(item);
  const commuteDetailStr = getCommuteDetailLabelDisplay(item);
  const interviewStr = getInterviewDisplay(item);
  const interviewTimeStr = getInterviewTimeDisplay(item);
  const recruitTotal = Number(item.recruitTotal ?? 0);
  const nationality = String(item.nationality || '').trim();
  const holidayText = item.holiday ? String(item.holiday).trim() : '';
  const isDailyDetailBoxed = boxed && menu === DAILY_PAGE_TITLE.DAILY;
  /** 일당구직(개인 등록) 글은 모집이 아니라 구직 인원 */
  const headcountFieldLabel = isSeeker ? '구직인원' : '모집인원';

  if (boxed) {
    /** 일당구인상세 — 구인상세와 동일: [근무기간][출근일자] → [휴무][채용] → [근무시간 가로풀] → 면접 */
    if (isDailyDetailBoxed && !isSeeker) {
      const dailyCells = [
        periodLine ? <DetailBorderBox key="period" label="근무기간" value={periodLine} /> : null,
        commuteDetailStr ? (
          <DetailBorderBox key="commuteDetail" label="출근일자" value={commuteDetailStr} />
        ) : null,
        holidayText ? <DetailBorderBox key="holiday" label="휴무형태" value={holidayText} /> : null,
        isInterviewHireAfterListing(item) ? (
          <DetailBorderBox key="hireForm" label="채용형태" value="면접후채용" />
        ) : null,
        skillDisplay ? <DetailBorderBox key="skillLevel" label="숙련도" value={skillDisplay} /> : null,
        item.storeName ? (
          <DetailBorderBox key="storeName" label="상호" value={String(item.storeName)} />
        ) : null,
      ].filter(Boolean);

      const workTimeRow = item.workTime ? (
        <div key="workTimeRow" className="col-span-2">
          <WorkTimeFullWidthBox time={String(item.workTime)} />
        </div>
      ) : null;

      const interviewDateRow = interviewStr ? (
        <div key="interviewDateRow" className="col-span-2">
          <InterviewDateFullWidthBox date={interviewStr} />
        </div>
      ) : null;

      const interviewTimeRow = interviewTimeStr ? (
        <div key="interviewTimeRow" className="col-span-2">
          <InterviewTimeFullWidthBox time={interviewTimeStr} />
        </div>
      ) : null;

      if (!dailyCells.length && !workTimeRow && !interviewDateRow && !interviewTimeRow) {
        return null;
      }

      return (
        <div className="mb-2 grid grid-cols-2 gap-1.5">
          {dailyCells}
          {workTimeRow}
          {interviewDateRow}
          {interviewTimeRow}
        </div>
      );
    }

    /** 일당구인상세 — 모집인원·국적·4대보험·퇴직금은 MetaStrip(등록정보)에만 표시 */
    const cells = [
      !isDailyDetailBoxed && recruitTotal > 0 ? (
        <DetailBorderBox key="recruitTotal" label={headcountFieldLabel} value={`${recruitTotal}명`} />
      ) : null,
      !isDailyDetailBoxed && nationality ? (
        <DetailBorderBox key="nationality" label="국적" value={nationality} />
      ) : null,
      !isDailyDetailBoxed && item.insurance != null ? (
        <DetailBorderBox key="insurance" label="4대보험" value={boolLabel(item.insurance)} />
      ) : null,
      !isDailyDetailBoxed && item.severance != null ? (
        <DetailBorderBox key="severance" label="퇴직금" value={boolLabel(item.severance)} />
      ) : null,
      periodLine ? <DetailBorderBox key="period" label="근무기간" value={periodLine} /> : null,
      !isDailyDetailBoxed && commuteStr ? (
        <DetailBorderBox key="commute" label="출근일" value={commuteStr} />
      ) : null,
      item.workTime ? (
        <DetailBorderBox key="workTime" label="근무시간" value={String(item.workTime)} />
      ) : null,
      skillDisplay ? <DetailBorderBox key="skillLevel" label="숙련도" value={skillDisplay} /> : null,
      isSeeker && item.age != null ? (
        <DetailBorderBox key="age" label="나이" value={`${String(item.age)}세`} />
      ) : null,
      menu === DAILY_PAGE_TITLE.DAILY && item.storeName ? (
        <DetailBorderBox key="storeName" label="상호" value={String(item.storeName)} />
      ) : null,
    ].filter(Boolean);

    const dailyHolidayCell =
      isDailyDetailBoxed && !isSeeker && holidayText ? (
        <DetailBorderBox key="holiday" label="휴무형태" value={holidayText} />
      ) : null;

    const dailyHireCell =
      isDailyDetailBoxed && isInterviewHireAfterListing(item) ? (
        <DetailBorderBox key="hireForm" label="채용형태" value="면접후채용" />
      ) : null;

    const dailyCommuteCell =
      isDailyDetailBoxed && !isSeeker && commuteDetailStr ? (
        <DetailBorderBox key="commuteDetail" label="출근일자" value={commuteDetailStr} />
      ) : null;

    const seekerHolidayCommuteRow =
      isDailyDetailBoxed && isSeeker && (holidayText || commuteDetailStr) ? (
        <DetailHolidayCommuteRow holiday={holidayText} commute={commuteDetailStr} />
      ) : null;

    const holidayHireRow =
      !isDailyDetailBoxed && (holidayText || isInterviewHireAfterListing(item)) ? (
        <div key="holidayHireRow" className="col-span-2 flex min-w-0 items-stretch gap-1.5">
          {holidayText ? (
            <div className="min-w-0 flex-1 rounded-md border border-white/18 bg-black/35 px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
              <p className="truncate text-[9px] leading-snug">
                <span className="font-bold text-yellow-400">휴무형태</span>
                <span className="text-white/45"> : </span>
                <span className="font-semibold text-white/88">{holidayText}</span>
              </p>
            </div>
          ) : null}
          {isInterviewHireAfterListing(item) ? (
            <div
              className={`min-w-0 rounded-md border border-white/18 bg-black/35 px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${holidayText ? 'flex-1' : 'w-full'}`}
            >
              <p className="truncate text-[9px] leading-snug">
                <span className="font-bold text-yellow-400">채용형태</span>
                <span className="text-white/45"> : </span>
                <span className="font-semibold text-white/88">면접후채용</span>
              </p>
            </div>
          ) : null}
        </div>
      ) : null;

    const interviewDateRow =
      isDailyDetailBoxed && interviewStr ? (
        <div key="interviewDateRow" className="col-span-2">
          <InterviewDateFullWidthBox date={interviewStr} />
        </div>
      ) : null;

    const interviewTimeRow =
      isDailyDetailBoxed && interviewTimeStr ? (
        <div key="interviewTimeRow" className="col-span-2">
          <InterviewTimeFullWidthBox time={interviewTimeStr} />
        </div>
      ) : null;

    const legacyInterviewDateRow =
      !isDailyDetailBoxed && interviewStr ? (
        <div key="interviewDateRow" className="col-span-2">
          <InterviewDateFullWidthBox date={interviewStr} />
        </div>
      ) : null;

    const legacyInterviewTimeRow =
      !isDailyDetailBoxed && interviewTimeStr ? (
        <div key="interviewTimeRow" className="col-span-2">
          <InterviewTimeFullWidthBox time={interviewTimeStr} />
        </div>
      ) : null;

    if (
      !cells.length &&
      !dailyHolidayCell &&
      !dailyHireCell &&
      !dailyCommuteCell &&
      !seekerHolidayCommuteRow &&
      !holidayHireRow &&
      !interviewDateRow &&
      !interviewTimeRow &&
      !legacyInterviewDateRow &&
      !legacyInterviewTimeRow
    ) {
      return null;
    }
    return (
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        {cells}
        {dailyHolidayCell}
        {dailyHireCell}
        {dailyCommuteCell}
        {seekerHolidayCommuteRow}
        {holidayHireRow}
        {interviewDateRow}
        {interviewTimeRow}
        {legacyInterviewDateRow}
        {legacyInterviewTimeRow}
      </div>
    );
  }

  const rows = [
    recruitTotal > 0 ? (
      <Field key="recruitTotal" label={headcountFieldLabel} value={`${recruitTotal}명`} />
    ) : null,
    nationality ? <Field key="nationality" label="국적" value={nationality} /> : null,
    item.insurance != null ? (
      <Field key="insurance" label="4대보험" value={boolLabel(item.insurance)} />
    ) : null,
    item.severance != null ? (
      <Field key="severance" label="퇴직금" value={boolLabel(item.severance)} />
    ) : null,
    skillDisplay ? <Field key="skillLevel" label="숙련도" value={skillDisplay} /> : null,
    periodLine ? <Field key="period" label="근무기간" value={periodLine} /> : null,
    commuteStr ? <Field key="commute" label="출근일" value={commuteStr} /> : null,
    interviewStr ? <Field key="interview" label="면접일" value={interviewStr} /> : null,
    item.workTime ? (
      <Field key="workTime" label="근무시간" value={String(item.workTime)} />
    ) : null,
    item.holiday ? (
      <Field key="holiday" label="휴무형태" value={String(item.holiday)} />
    ) : null,
    isSeeker && item.age != null ? (
      <Field key="age" label="나이" value={`${String(item.age)}세`} />
    ) : null,
    menu === DAILY_PAGE_TITLE.DAILY && item.storeName ? (
      <Field key="storeName" label="상호" value={String(item.storeName)} />
    ) : null,
  ].filter(Boolean);

  if (!rows.length) return null;

  return (
    <div className="mb-2 grid grid-cols-1 gap-y-0.5 sm:grid-cols-2 sm:gap-x-3">
      {rows}
    </div>
  );
}

export type DailyListingCardExpandedBodyProps = {
  item: Record<string, unknown> & Record<string, any>;
  pageTitle: string;
  pageAccent: RecruitPageAccent & {
    infoBadge: string;
    infoDot: string;
    panelBorder: string;
    periodNegotiable: string;
    statusIdle?: string;
  };
  listingPool?: ReadonlyArray<Record<string, unknown>>;
  mhCountIndex?: RecruitActiveMhCountIndex | null;
  dailyDetailView?: boolean;
  recruitDetailView?: boolean;
  /** 목록 카드 — 등록 상세·메시지 전체는 상세 페이지만 */
  listSummaryOnly?: boolean;
};

const DailyListingCardExpandedBody = React.memo(function DailyListingCardExpandedBody({
  item,
  pageTitle,
  pageAccent,
  listingPool,
  mhCountIndex,
  dailyDetailView = false,
  recruitDetailView: recruitDetailViewProp,
  listSummaryOnly = false,
}: DailyListingCardExpandedBodyProps) {
  const recruitDetailView = recruitDetailViewProp ?? dailyDetailView ?? false;
  const title = String(pageTitle || '').trim();
  const isDailyOrigin = title === '일당';
  const isRecruitFourMenu = ['구인', '구직', '일당', '아르바이트'].includes(title);
  const dailyCard = isDailyOrigin
    ? recruitDailyCardDisplayState(item as Record<string, unknown>, listingPool, mhCountIndex)
    : null;
  const isMatching = dailyCard ? dailyCard.isMatching : isDailyMenuCardMatching(item as Record<string, unknown>);
  const isWaiting = String(item.status || '') === '대기중' && !isMatching;
  const cardStatusDisplay =
    item.archivedToAdminRealtime || String(item.status || '') === '매칭완료'
      ? '매칭완료'
      : dailyCard
        ? dailyCard.status
        : isMatching
          ? '매칭중'
          : String(item.status || DAILY_STATUS.ORIGIN_GUIN_IDLE);
  const showMatchingArrows = isMatching;
  const statusPillClass = showMatchingArrows
    ? 'text-white border-2 border-amber-300 bg-amber-600 shadow-[0_0_8px_rgba(245,158,11,0.35)]'
    : isWaiting
      ? 'text-cyan-100 border-2 border-cyan-400 bg-cyan-950/70 shadow-[0_0_8px_rgba(34,211,238,0.4)]'
      : 'text-blue-100 border-2 border-blue-400 bg-slate-950/90 shadow-[0_0_10px_rgba(59,130,246,0.45)]';
  const payDisplay = (() => {
    const raw = String(item.payAmount || item.pay || '').trim();
    const pt = String(item.payType || '').trim();
    if (pt === '협의' && (!raw || raw === '협의')) return '0';
    return raw;
  })();
  const categoryLabel = String(item.category || '').trim();
  const payTypeLabel = normalizeRecruitPayType(String(item.payType || ''));
  const message = String(item.message || item.comment || item.description || '').trim();
  const showRegistrationFields = recruitDetailView && isRecruitFourMenu;
  const detailStatusPillClass = statusPillClass.replace(' animate-[pulse_3s_infinite]', '');
  const interviewStr = getInterviewDisplay(item);
  const interviewTimeStr = getInterviewTimeDisplay(item);
  const showInterviewHireAfter = isInterviewHireAfterListing(item);
  const isEmployerPosting = isDailyEmployerPostingRow(item);
  const showListInterviewStrip =
    !recruitDetailView &&
    isDailyOrigin &&
    isEmployerPosting &&
    (!!interviewStr || !!interviewTimeStr || showInterviewHireAfter);
  const statusPillForBar = recruitDetailView ? detailStatusPillClass : statusPillClass;
  const statusTextClass = showMatchingArrows
    ? 'listing-status-text-matching'
    : isWaiting || cardStatusDisplay === DAILY_STATUS.ORIGIN_GUIN_IDLE || cardStatusDisplay === '대기중'
      ? 'listing-status-text-waiting'
      : '';

  return (
    <>
      {showListInterviewStrip ? (
        <div className="mb-2 space-y-1">
          {interviewStr ? <InterviewDateFullWidthBox date={interviewStr} /> : null}
          {interviewTimeStr ? <InterviewTimeFullWidthBox time={interviewTimeStr} /> : null}
        </div>
      ) : null}

      {message ? (
        <RecruitPersonalMessageBox message={message} compact={!recruitDetailView} />
      ) : null}

      <div className="relative mb-2 grid h-8 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center overflow-hidden rounded-lg border border-white/5 bg-black/40 px-1.5 shadow-inner">
        <div className="min-w-0 w-full justify-self-stretch overflow-hidden pr-0.5">
          <RoadArrow
            active
            color={showMatchingArrows ? 'amber' : 'cyan'}
            direction="right"
            variant={showMatchingArrows ? 'match' : 'default'}
            stretch
          />
        </div>
        <div className="z-10 flex shrink-0 flex-col items-center justify-center px-1">
          <span
            className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[9px] font-black tracking-wide ${statusPillForBar}`}
          >
            <span className={statusTextClass || undefined}>{cardStatusDisplay}</span>
          </span>
        </div>
        <div className="min-w-0 w-full justify-self-stretch overflow-hidden pl-0.5">
          {showMatchingArrows ? (
            <RoadArrow active color="amber" direction="left" variant="match" stretch />
          ) : (
            <div className="h-full min-h-[1.25rem] w-full" aria-hidden />
          )}
        </div>
      </div>

      {showRegistrationFields ? (
        <RecruitDetailInlineFields item={item} pageTitle={title} boxed={recruitDetailView} />
      ) : null}

      <div
        className={`relative flex min-h-10 min-w-0 flex-wrap items-center justify-between gap-1 overflow-hidden rounded-xl border bg-gradient-to-r from-slate-950 to-slate-900 p-1 shadow-inner ${pageAccent.panelBorder}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {categoryLabel ? (
            <span
              className={`ilkkun-brand-gugi inline-flex h-8 max-w-[9rem] shrink-0 items-center justify-center truncate rounded-lg border-2 px-2.5 text-center text-[10px] font-normal leading-none shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${getCategoryStyles(categoryLabel)}`}
            >
              {renderCategoryWithDot(categoryLabel)}
            </span>
          ) : null}
          <div
            className={`ilkkun-brand-gugi flex h-8 min-h-[2rem] min-w-0 items-center justify-center rounded-lg border-2 px-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${getPayTypeColor(payTypeLabel)}`}
          >
            <span className="max-w-[7.5rem] truncate text-[10px] font-normal tabular-nums leading-none sm:max-w-[9rem]">
              {payTypeLabel}
            </span>
          </div>
        </div>
        <div className="flex min-w-[7rem] flex-1 items-baseline justify-end gap-0.5">
          {payDisplay ? (
            <>
              <span className="whitespace-nowrap font-mono text-[12px] font-black tabular-nums text-amber-400">
                {payDisplay}
              </span>
              <span className="shrink-0 text-[8px] font-bold text-amber-500/70">원</span>
            </>
          ) : (
            <span className="text-[9px] font-bold text-white/35">급여 협의</span>
          )}
        </div>
      </div>
    </>
  );
});

export default DailyListingCardExpandedBody;

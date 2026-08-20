/**
 * 구인 목록·상세 카드 확장 본문 — 구인 전용 (일당 출력과 동일 패턴).
 */
import React from 'react';
import RoadArrow from '../mobile/common/RoadArrow';
import { RecruitPersonalMessageBox } from '../mobile/common/RecruitPersonalMessageBox';
import { isGuinMenuCardMatching } from '../../services/guin/guinMenuRules';
import { recruitGuinCardDisplayState } from '../../services/guin/guinListCardState';
import type { RecruitActiveMhCountIndex } from '../../services/guin/guinMhRows';
import { formatWorkPeriodCardLine } from '../mobile/utils/formatter';
import {
  getCommuteDetailLabelDisplay,
  getCommuteDisplay,
  getInterviewDisplay,
  getInterviewTimeDisplay,
  isGuinEmployerPostingRow,
  isInterviewHireAfterListing,
} from './ui/guinListingCommuteDisplay';
import {
  getCategoryStyles,
  getPayTypeColor,
  normalizeRecruitPayType,
  renderCategoryWithDot,
  type RecruitPageAccent,
} from './ui/GuinListingCardChipStyles';
import { GUIN_PAGE_TITLE, GUIN_STATUS } from '../../services/guin/guinUiCanonical';
import './guinListingStatusSparkle.css';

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

/** 구인상세 — 근무시간 가로 전체(짤림 방지, 면접일자와 동일 패턴) */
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
  const periodLine = item.period ? formatWorkPeriodCardLine(String(item.period)) : '';
  const commuteStr = getCommuteDisplay(item);
  const commuteDetailStr = getCommuteDetailLabelDisplay(item);
  const interviewStr = getInterviewDisplay(item);
  const interviewTimeStr = getInterviewTimeDisplay(item);
  const recruitTotal = Number(item.recruitTotal ?? 0);
  const nationality = String(item.nationality || '').trim();
  const holidayText = item.holiday ? String(item.holiday).trim() : '';
  const isGuinDetailBoxed = boxed && menu === GUIN_PAGE_TITLE.GUIN;

  if (boxed) {
    /** 구인상세 — 모집인원·국적·4대보험·퇴직금은 MetaStrip(등록정보)에만 표시, 구인중 아래 박스 중복 제거 */
    if (isGuinDetailBoxed) {
      /**
       * 구인상세 스크린샷 기준 자리 교체:
       * [근무기간][출근일자] → [휴무형태][채용형태] → [근무시간 가로풀] → [면접일자] → [면접시간]
       */
      const guinCells = [
        periodLine ? <DetailBorderBox key="period" label="근무기간" value={periodLine} /> : null,
        commuteDetailStr ? (
          <DetailBorderBox key="commuteDetail" label="출근일자" value={commuteDetailStr} />
        ) : null,
        holidayText ? <DetailBorderBox key="holiday" label="휴무형태" value={holidayText} /> : null,
        isInterviewHireAfterListing(item) ? (
          <DetailBorderBox key="hireForm" label="채용형태" value="면접후채용" />
        ) : null,
        skillLevel ? <DetailBorderBox key="skillLevel" label="숙련도" value={skillLevel} /> : null,
        skill ? <DetailBorderBox key="skill" label="경력" value={skill} /> : null,
        isSeeker && item.age != null ? (
          <DetailBorderBox key="age" label="나이" value={`${String(item.age)}세`} />
        ) : null,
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

      if (!guinCells.length && !workTimeRow && !interviewDateRow && !interviewTimeRow) {
        return null;
      }

      return (
        <div className="mb-2 grid grid-cols-2 gap-1.5">
          {guinCells}
          {workTimeRow}
          {interviewDateRow}
          {interviewTimeRow}
        </div>
      );
    }

    const cells = [
      recruitTotal > 0 ? (
        <DetailBorderBox key="recruitTotal" label="모집인원" value={`${recruitTotal}명`} />
      ) : null,
      nationality ? <DetailBorderBox key="nationality" label="국적" value={nationality} /> : null,
      item.insurance != null ? (
        <DetailBorderBox key="insurance" label="4대보험" value={boolLabel(item.insurance)} />
      ) : null,
      item.severance != null ? (
        <DetailBorderBox key="severance" label="퇴직금" value={boolLabel(item.severance)} />
      ) : null,
      periodLine ? <DetailBorderBox key="period" label="근무기간" value={periodLine} /> : null,
      commuteStr ? <DetailBorderBox key="commute" label="출근일" value={commuteStr} /> : null,
      item.workTime ? (
        <DetailBorderBox key="workTime" label="근무시간" value={String(item.workTime)} />
      ) : null,
      skillLevel ? <DetailBorderBox key="skillLevel" label="숙련도" value={skillLevel} /> : null,
      skill ? <DetailBorderBox key="skill" label="경력" value={skill} /> : null,
      isSeeker && item.age != null ? (
        <DetailBorderBox key="age" label="나이" value={`${String(item.age)}세`} />
      ) : null,
      menu === GUIN_PAGE_TITLE.GUIN && item.storeName ? (
        <DetailBorderBox key="storeName" label="상호" value={String(item.storeName)} />
      ) : null,
    ].filter(Boolean);

    const holidayHireRow =
      holidayText || isInterviewHireAfterListing(item) ? (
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

    const legacyInterviewDateRow = interviewStr ? (
      <div key="interviewDateRow" className="col-span-2">
        <InterviewDateFullWidthBox date={interviewStr} />
      </div>
    ) : null;

    const legacyInterviewTimeRow = interviewTimeStr ? (
      <div key="interviewTimeRow" className="col-span-2">
        <InterviewTimeFullWidthBox time={interviewTimeStr} />
      </div>
    ) : null;

    if (!cells.length && !holidayHireRow && !legacyInterviewDateRow && !legacyInterviewTimeRow) {
      return null;
    }
    return (
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        {cells}
        {holidayHireRow}
        {legacyInterviewDateRow}
        {legacyInterviewTimeRow}
      </div>
    );
  }

  const rows = [
    recruitTotal > 0 ? (
      <Field key="recruitTotal" label="모집인원" value={`${recruitTotal}명`} />
    ) : null,
    nationality ? <Field key="nationality" label="국적" value={nationality} /> : null,
    item.insurance != null ? (
      <Field key="insurance" label="4대보험" value={boolLabel(item.insurance)} />
    ) : null,
    item.severance != null ? (
      <Field key="severance" label="퇴직금" value={boolLabel(item.severance)} />
    ) : null,
    skillLevel ? <Field key="skillLevel" label="숙련도" value={skillLevel} /> : null,
    skill ? <Field key="skill" label="경력" value={skill} /> : null,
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
    menu === GUIN_PAGE_TITLE.GUIN && item.storeName ? (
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

export type GuinListingCardExpandedBodyProps = {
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
  mhPoolLoaded?: boolean;
  guinDetailView?: boolean;
  recruitDetailView?: boolean;
  /** 목록 카드 — 등록 상세·메시지 전체는 상세 페이지만 */
  listSummaryOnly?: boolean;
};

const GuinListingCardExpandedBody = React.memo(function GuinListingCardExpandedBody({
  item,
  pageTitle,
  pageAccent,
  listingPool,
  mhCountIndex,
  mhPoolLoaded,
  guinDetailView = false,
  recruitDetailView: recruitDetailViewProp,
  listSummaryOnly = false,
}: GuinListingCardExpandedBodyProps) {
  const recruitDetailView = recruitDetailViewProp ?? guinDetailView ?? false;
  const title = String(pageTitle || '').trim();
  const isGuinPosting = title === '구인' && isGuinEmployerPostingRow(item);
  const isRecruitFourMenu = ['구인', '구직', '일당', '아르바이트'].includes(title);
  const frozenMatchDetail = !!(item as { matchDetailFrozenMatching?: boolean }).matchDetailFrozenMatching;
  const isComplete =
    !frozenMatchDetail &&
    (item.archivedToAdminRealtime || String(item.status || '') === '매칭완료');
  const guinCard = isGuinPosting
    ? recruitGuinCardDisplayState(
        item as Record<string, unknown>,
        listingPool,
        mhCountIndex,
        mhPoolLoaded ? { mhPoolLoaded: true } : undefined,
      )
    : null;
  const isMatching =
    !isComplete &&
    !frozenMatchDetail &&
    (guinCard ? guinCard.isMatching : isGuinMenuCardMatching(item as Record<string, unknown>));
  const isWaiting = String(item.status || '') === '대기중' && !isMatching && !isComplete && !frozenMatchDetail;
  const showFrozenMatchingArrows = frozenMatchDetail;
  const cardStatusDisplay = showFrozenMatchingArrows
    ? '매칭중'
    : isComplete
      ? '매칭완료'
      : guinCard
        ? guinCard.status
        : isMatching
          ? '매칭중'
          : String(item.status || '구인중');
  const showMatchingArrows = isMatching;
  const showCompleteArrows = isComplete;
  const statusPillClass = showFrozenMatchingArrows
    ? 'text-amber-50 border-2 border-amber-300 bg-amber-600 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
    : showCompleteArrows
      ? 'text-amber-50 border-2 border-amber-300 bg-amber-600 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
      : showMatchingArrows
        ? 'text-white border-2 border-amber-300 bg-amber-600 shadow-[0_0_8px_rgba(245,158,11,0.35)]'
        : isWaiting
          ? 'text-cyan-100 border-2 border-cyan-400 bg-cyan-950/70 shadow-[0_0_8px_rgba(34,211,238,0.4)]'
          : 'text-blue-100 border-2 border-blue-400 bg-slate-950/90 shadow-[0_0_10px_rgba(59,130,246,0.45)]';
  const payDisplay = String(item.payAmount || item.pay || '').trim();
  const categoryLabel = String(item.category || '').trim();
  const payTypeLabel = normalizeRecruitPayType(String(item.payType || ''));
  const message = String(item.message || item.comment || item.description || '').trim();
  const showRegistrationFields = recruitDetailView && isRecruitFourMenu;
  const detailStatusPillClass = statusPillClass.replace(' animate-[pulse_3s_infinite]', '');
  const interviewStr = getInterviewDisplay(item);
  const interviewTimeStr = getInterviewTimeDisplay(item);
  const showInterviewHireAfter = isInterviewHireAfterListing(item);
  const isEmployerPosting = isGuinEmployerPostingRow(item);
  const showListInterviewStrip =
    !recruitDetailView &&
    title === GUIN_PAGE_TITLE.GUIN &&
    isEmployerPosting &&
    (!!interviewStr || !!interviewTimeStr || showInterviewHireAfter);
  const statusPillForBar = recruitDetailView ? detailStatusPillClass : statusPillClass;
  const isGuinIdle =
    isGuinPosting &&
    guinCard &&
    !isComplete &&
    !isMatching &&
    !frozenMatchDetail &&
    cardStatusDisplay === GUIN_STATUS.ORIGIN_GUIN_IDLE;
  const statusTextSparkleClass =
    showFrozenMatchingArrows || showMatchingArrows || cardStatusDisplay === GUIN_STATUS.ORIGIN_MATCHING
      ? 'guin-status-text-sparkle-matching'
      : isGuinIdle || cardStatusDisplay === GUIN_STATUS.ORIGIN_GUIN_IDLE
        ? 'guin-status-text-sparkle-idle'
        : isWaiting
          ? 'guin-status-text-sparkle-waiting'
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
            <span className={statusTextSparkleClass || undefined}>{cardStatusDisplay}</span>
          </span>
        </div>
        <div className="min-w-0 w-full justify-self-stretch overflow-hidden pl-0.5">
          {showMatchingArrows ? (
            <RoadArrow
              active
              color="amber"
              direction="left"
              variant="match"
              stretch
            />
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

export default GuinListingCardExpandedBody;

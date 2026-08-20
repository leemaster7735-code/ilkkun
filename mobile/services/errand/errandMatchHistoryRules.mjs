/**
 * 심부름 매칭 이력(MH) — API 응답·클라이언트 매핑·진행내역 병합·만료 비교 공통 규칙 (ESM).
 * 모바일(Vite)·Node(server/index.mjs)·PC 관리자(Vite)가 동일 파일을 import 합니다.
 * 번들 별칭: `@ilkkun/errand-rules` → `errandMatchHistoryRules.ts`(타입·재export) → 본 `.mjs`.
 *
 * `ERRAND_CATEGORY_CANONICAL` 문자열은 `packages/ilkkun-api/src/contract/errandCanonical.ts` 와 동일해야 합니다.
 * 변경 후 모노레포 루트에서 `npm run verify:contracts` 또는 `npm run verify:all` 로 정렬·회귀를 검증합니다.
 */

/** Unix 초(≈10자리) vs 밀리초(≈13자리) 혼재 시 `Date.now()` 와 비교 가능하게 ms 로 통일 */
export function normalizeErrandEpochMs(v) {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim());
  if (!Number.isFinite(n) || n <= 0) return undefined;
  if (n < 1_000_000_000_000) return Math.round(n * 1000);
  return Math.round(n);
}

/** API·DB `category` 등에 쓰는 심부름 표준 문자열. */
export const ERRAND_CATEGORY_CANONICAL = '심부름';

/** 모바일 메뉴·`getJobsList(context)`·옛 DB `category` 값 — 동일 표기 `심부룸`. */
export const ERRAND_SUBPAGE_OR_LIST_CONTEXT = '심부룸';

/** 매칭 완료 후 조회 전용 SubPage·메뉴 제목 (`PAGE_REGISTER_ROLE` 등). */
export const ERRAND_COMPLETED_PAGE_TITLE = '심부름완료';

function errandMenuLabelHit(label) {
  const v = String(label || '').trim();
  return v === ERRAND_CATEGORY_CANONICAL || v === ERRAND_SUBPAGE_OR_LIST_CONTEXT;
}

/** 카테고리가 심부름 계열(원글·MH 공통). 옛 `'심부룸'` 저장값·page/employmentType 폴백 포함. */
export function isErrandCategoryRow(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (errandMenuLabelHit(raw.category)) return true;
  if (errandMenuLabelHit(raw.page) || errandMenuLabelHit(raw.matchSourcePage)) return true;
  return errandMenuLabelHit(raw.employmentType);
}

/**
 * `subPageTitleToPageAdSlot` 등 — 공백·괄호 제거·소문자화한 문자열에 심부름 키워드가 포함되는지.
 * 정확한 메뉴명은 `isErrandCategoryRow({ category: title })` 로 판별.
 */
/** mobile_jobs_errand 격리 테이블 원글 — category/page 누락·기타여도 목록 노출 (관리자 trustTableScope 와 동일) */
export function isErrandIsolationTableOriginRow(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.isMatchHistory === true) return false;
  if (isErrandCategoryRow(raw)) return true;
  const t = String(raw.type || '').trim().toLowerCase();
  if (t === 'seeker') return false;
  const cat = String(raw.category || '').trim();
  const page = String(raw.page || raw.matchSourcePage || '').trim();
  const emp = String(raw.employmentType || '').trim();
  const recruitLabels = ['구인', '구직', '일당', '아르바이트'];
  if (recruitLabels.includes(cat) || recruitLabels.includes(page) || recruitLabels.includes(emp)) {
    return false;
  }
  if (cat === '부동산' || cat === '매장 양도양수') return false;
  if (cat === '폐업제품' || cat === '상품판매' || cat === '상품경매') return false;
  return true;
}

export function errandKeywordsInNormalizedCompact(compact) {
  const c = String(compact || '');
  return (
    c.includes(ERRAND_CATEGORY_CANONICAL) ||
    c.includes(ERRAND_SUBPAGE_OR_LIST_CONTEXT) ||
    c.includes('errand')
  );
}

/** 구인·구직·일당·아르바이트 MH — `matchSourcePage`·category·type 으로 심부름과 구분 */
const RECRUIT_MATCH_MENU_LABELS = ['구인', '구직', '일당', '아르바이트'];

/**
 * 구인·4메뉴 매칭내역(MH) 행.
 * 구인 매칭확정 시 활동 시각용 `errandMatchRequestedAt` 이 함께 저장되어도
 * `isLikelyErrandMatchHistoryRow` 가 심부름으로 오분류하지 않도록 한다.
 */
function hasErrandMatchHistorySignals(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (Number(raw.errandMatchRequestedAt || 0) > 0) return true;
  if (Number(raw.errandDeadlineAt || 0) > 0) return true;
  const eSt = String(raw.errandStatus || '').trim();
  if (eSt) return true;
  if (String(raw.errandApplicantSuggestedDigits || '').trim()) return true;
  if (String(raw.errandCurrentOfferDigits || '').trim()) return true;
  if (
    String(raw.errandDepartureRoad || '').trim() ||
    String(raw.errandDestinationRoad || '').trim()
  ) {
    return true;
  }
  const src = String(raw.matchSourcePage || raw.page || '').trim();
  if (errandMenuLabelHit(src)) return true;
  return false;
}

export function isRecruitMatchHistoryByMenuMetadata(raw) {
  if (!raw || typeof raw !== 'object' || !raw.isMatchHistory) return false;
  const src = String(raw.matchSourcePage || '').trim();
  /** 명시적 구인 4메뉴 matchSourcePage 는 최우선(오염된 심부름 category·필드보다 앞) */
  if (RECRUIT_MATCH_MENU_LABELS.includes(src)) return true;
  const cat = String(raw.category || '').trim();
  if (RECRUIT_MATCH_MENU_LABELS.includes(cat)) return true;
  /** 심부름 MH 신호가 있으면 posting+origin 휴리스틱으로 구인에 넣지 않음 */
  if (isErrandCategoryRow(raw) || hasErrandMatchHistorySignals(raw)) return false;
  const t = String(raw.type || '').trim();
  if ((t === 'posting' || t === 'seeker') && String(raw.matchOriginId || '').trim()) {
    return true;
  }
  return false;
}

export function isErrandMatchHistoryRow(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (!raw.isMatchHistory) return false;
  if (isRecruitMatchHistoryByMenuMetadata(raw)) return false;
  return isErrandCategoryRow(raw);
}

/**
 * API·DB에서 `category` 가 비었거나 `기타`로 와도 심부름 매칭 행(MH)으로 볼 만한 경우.
 * — `statusAfterBackendToFrontend`·mergeKey·enrich 가 동일 행을 심부름 MH 로 보정하도록 함.
 */
export function isLikelyErrandMatchHistoryRow(raw) {
  if (!raw || typeof raw !== 'object' || !raw.isMatchHistory) return false;
  /** 구인 4메뉴 메타가 명시되면 심부름 likely 로 보지 않음 */
  if (isRecruitMatchHistoryByMenuMetadata(raw)) return false;
  if (isErrandCategoryRow(raw) || hasErrandMatchHistorySignals(raw)) return true;
  return false;
}

/** 심부름 원글(목록/등록 행, `isMatchHistory` 아님). */
export function isErrandOriginListingRow(raw) {
  if (!raw || typeof raw !== 'object') return false;
  return isErrandCategoryRow(raw) && !raw.isMatchHistory;
}

export function inferErrandMatchHistoryStatus(raw) {
  const st = String(raw.status || '').trim();
  if (st === '매칭완료' || st === '매칭확정' || st === '일정협의중' || st === '매칭중' || st === '매칭실패') {
    return st;
  }
  if (raw.matchLost === true || String(raw.errandStatus || '').trim().toLowerCase() === 'lost') {
    return '매칭실패';
  }
  const completedAt = Number(raw.errandCompletedAt || 0);
  if (completedAt > 0) return '매칭완료';
  if (raw.errandPosterCompleteDone && raw.errandRunnerCompleteDone) return '매칭완료';
  const eSt = String(raw.errandStatus || '').trim().toLowerCase();
  if (eSt === 'matched' || st === '매칭확정') return '매칭확정';
  if (st === '매칭중' || raw.isMatching === true) return '매칭중';
  if (eSt === 'matching') return '확정대기';
  if (Number(raw.errandDeadlineAt || 0) > 0 || Number(raw.errandMatchRequestedAt || 0) > 0) {
    return '확정대기';
  }
  return '확정대기';
}

/**
 * POST/PATCH 저장용 `status`: MH 행에서 비어 있거나 목록용 `대기중`이면 추론값으로 보냄
 * (진행내역 필터·수신 측 `statusAfterBackendToFrontend`와 정합).
 * 비 MH이면 `null` — 호출부에서 일반 기본값(`대기중` 등)을 쓰면 됨.
 */
export function errandMatchHistoryStatusForBackendWrite(raw) {
  if (!raw || typeof raw !== 'object' || !raw.isMatchHistory) return null;
  if (!isErrandMatchHistoryRow(raw) && !isLikelyErrandMatchHistoryRow(raw)) return null;
  const trimmed = String(raw.status ?? '').trim();
  if (!trimmed || trimmed === '대기중') return inferErrandMatchHistoryStatus(raw);
  return trimmed;
}

export function statusAfterBackendToFrontend(raw) {
  const rawStatusTrim = String(raw.status ?? '').trim();
  const treatAsErrandMh =
    isErrandMatchHistoryRow(raw) || (!!raw && raw.isMatchHistory && isLikelyErrandMatchHistoryRow(raw));
  if (treatAsErrandMh && (!rawStatusTrim || rawStatusTrim === '대기중')) {
    return inferErrandMatchHistoryStatus(raw);
  }
  return rawStatusTrim || '대기중';
}

export function applyErrandMatchHistoryEpochFields(merged) {
  if (
    !isErrandMatchHistoryRow(merged) &&
    !(merged && merged.isMatchHistory && isLikelyErrandMatchHistoryRow(merged))
  )
    return;
  for (const key of ['errandDeadlineAt', 'errandMatchRequestedAt', 'errandCompletedAt']) {
    const n = normalizeErrandEpochMs(merged[key]);
    if (n != null) merged[key] = n;
  }
  const mt = merged.matchedAt;
  if (typeof mt === 'number' || (typeof mt === 'string' && /^\d+$/.test(String(mt)))) {
    const n = normalizeErrandEpochMs(mt);
    if (n != null) merged.matchedAt = n;
  }
}

export function errandMatchHistoryMergeKey(row) {
  if (!row || typeof row !== 'object') return null;
  const r = row;
  if (!r.isMatchHistory) return null;
  if (!isErrandCategoryRow(r) && !isLikelyErrandMatchHistoryRow(r)) return null;
  const oid = String(r.matchOriginId || '').trim();
  if (!oid) return null;
  const uid = String(r.matchRequesterUserId || '').trim();
  const name = String(r.matchRequesterName || '').trim();
  return `${oid}::${uid || `name:${name}`}`;
}

export function isErrandMatchHistoryProgressPendingStatus(st) {
  return st === '확정대기' || st === '매칭중' || st === '매칭확정' || st === '일정협의중';
}

/** 심부름 원글 — 진행 중(확정대기·매칭중 등) 매칭 신청 건수 */
export function errandActivePendingApplicantCount(originId, items) {
  const oid = String(originId ?? '').trim();
  if (!oid || !Array.isArray(items)) return 0;
  let n = 0;
  for (const r of items) {
    if (!isErrandMatchHistoryRow(r) && !isLikelyErrandMatchHistoryRow(r)) continue;
    if (String(r.matchOriginId || '').trim() !== oid) continue;
    const st = String(r.status || '').trim();
    if (isErrandMatchHistoryProgressPendingStatus(st)) n += 1;
  }
  return n;
}

/** GET /api/jobs 응답용 — 심부름 MH 행만 status·epoch 보정 (원본 변형 없이 복사본 반환) */
export function enrichOneErrandMatchHistoryJobForApi(j) {
  if (!j || typeof j !== 'object') return j;
  if (!isErrandMatchHistoryRow(j) && !(j.isMatchHistory && isLikelyErrandMatchHistoryRow(j))) return j;
  const row = { ...j };
  if (!isErrandCategoryRow(row)) {
    row.category = ERRAND_CATEGORY_CANONICAL;
  }
  const rawStatusTrim = String(row.status ?? '').trim();
  if (!rawStatusTrim || rawStatusTrim === '대기중') {
    row.status = inferErrandMatchHistoryStatus(row);
  }
  applyErrandMatchHistoryEpochFields(row);
  const now = Date.now();
  const dl = normalizeErrandEpochMs(row.errandDeadlineAt);
  if (dl) {
    row.uiDeadlineAt = dl;
    row.uiRemainSec = Math.max(0, Math.floor((dl - now) / 1000));
    row.uiExpired = now >= dl;
  }
  return row;
}

export function normalizeErrandMatchHistoryRowsForApi(jobs) {
  if (!Array.isArray(jobs)) return jobs;
  return jobs.map((j) => enrichOneErrandMatchHistoryJobForApi(j));
}

/**
 * 레거시: 심부름 원글에 `status='구인중'` 이 남은 데이터 → `대기중`
 * (모바일 매칭 모달 canApply 등 — Node `server/index.mjs` 기존 주석과 동일)
 */
export function normalizeErrandLegacyListingStatus(jobs) {
  if (!Array.isArray(jobs)) return jobs;
  return jobs.map((j) => {
    if (!j || typeof j !== 'object') return j;
    if (!isErrandCategoryRow(j)) return j;
    if (String(j.status || '') !== '구인중') return j;
    return { ...j, status: '대기중' };
  });
}

/** 목록·관제 등 JSON 출력 공통 — 레거시 심부름 + MH status·epoch + 서버 UI 스냅샷 */
export function applyPublicJobsOutputPipeline(jobs) {
  if (!Array.isArray(jobs)) return jobs;
  return normalizeErrandMatchHistoryRowsForApi(normalizeErrandLegacyListingStatus(jobs)).map(
    (j) => attachRecruitUiDeadlineSnapshot(j),
  );
}

function attachRecruitUiDeadlineSnapshot(j) {
  if (!j || typeof j !== 'object') return j;
  if (Number(j.uiDeadlineAt) > 0) return j;
  const raw = j.matchWindowExpiresAt;
  let end = 0;
  if (raw != null && raw !== '') {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      end = raw > 1e12 ? raw : raw * 1000;
    } else {
      const parsed = new Date(String(raw)).getTime();
      if (Number.isFinite(parsed) && parsed > 0) end = parsed;
    }
  }
  if (!end) {
    const matchedRaw = j.matchedAt;
    if (typeof matchedRaw === 'number' && Number.isFinite(matchedRaw) && matchedRaw > 0) {
      const ms = matchedRaw > 1e12 ? matchedRaw : matchedRaw * 1000;
      end = ms + 30 * 60 * 1000;
    }
  }
  if (!end) return j;
  const now = Date.now();
  return {
    ...j,
    uiDeadlineAt: end,
    uiRemainSec: Math.max(0, Math.floor((end - now) / 1000)),
    uiExpired: now >= end,
  };
}

/** 단건 GET id / POST / PATCH 응답 */
export function jobForPublicApiResponse(job) {
  if (!job || typeof job !== 'object') return job;
  const base = normalizeErrandLegacyListingStatus([job])[0];
  return enrichOneErrandMatchHistoryJobForApi(base);
}

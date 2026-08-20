/**
 * 운영 Nginx 기준 API 라우팅 (Spring vs Node).
 *
 * | 구분           | 운영(기본)              | 백엔드        |
 * |----------------|-------------------------|---------------|
 * | 목록 GET       | `/api/jobs?type=`       | Spring 9090   |
 * | 등록·수정·삭제 | `/api/guin`, `/api/auction` | Node 8888 |
 * | 매칭내역 GET   | `/api/guin/matches` 등 메뉴 전용 | Node 8888     |
 * | 심부름         | `/api/errand`           | Node 8888     |
 *
 * `VITE_USE_NODE_SPLIT_JOBS_API=1` — 구버전 Node 목록(/guin, /alba …).
 */
import { ENDPOINTS } from './endpoints';

export type JobsListWantType = 'posting' | 'seeker';

/**
 * 메뉴별 PG·Node 목록(`/guin`, `/auction` …) 사용 여부.
 * - `1` / `true` : Node 분리 API (운영·PC 관리자·mobile_jobs_by_menu 와 동일)
 * - `0` / `false` : Spring `GET /api/jobs?type=` (레거시 jobs 테이블만)
 * - 미설정 + 프로덕션 빌드: Node 분리 기본 (DB 격리 작업과 정합)
 */
export function useNodeSplitJobsListApi(): boolean {
  const raw = String(
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_USE_NODE_SPLIT_JOBS_API ?? '',
  ).trim();
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  try {
    return Boolean(import.meta.env.PROD);
  } catch {
    return false;
  }
}

/** 목록 GET path (선행 슬래시, 쿼리 없음) */
export function jobsListBasePath(wantType: JobsListWantType): string {
  if (useNodeSplitJobsListApi()) {
    return wantType === 'seeker' ? ENDPOINTS.GUIN.LIST_SEEKERS : ENDPOINTS.GUIN.LIST;
  }
  return ENDPOINTS.JOBS.LIST;
}

/** Spring `/api/jobs?type=posting|seeker` — Node split 은 경로로 구분 */
export function jobsListQueryParams(wantType: JobsListWantType): Record<string, string> {
  if (useNodeSplitJobsListApi()) {
    return {};
  }
  return { type: wantType };
}

/** 상품경매 목록 — Spring 은 `/api/jobs` 통합 */
export function auctionListBasePath(): string {
  if (useNodeSplitJobsListApi()) {
    return ENDPOINTS.AUCTION.LIST;
  }
  return ENDPOINTS.JOBS.LIST;
}

/**
 * 레거시 통합 매칭내역 — 관리자·구버전. 모바일 탭은 메뉴 전용 `/api/<menu>/matches`.
 */
export function matchHistoryListPath(): string {
  return ENDPOINTS.MATCH_JOBS.LIST;
}

/**
 * 구인·구직 등 CRUD — Spring `JobsController` 가 GET 목록만 제공하는 동안 Node `/guin` 유지.
 * Nginx: `^~ /api/guin` → 8888.
 */
export function jobsCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.GUIN.DETAIL(id),
    create: ENDPOINTS.GUIN.CREATE,
    patch: (id: string) => ENDPOINTS.GUIN.PATCH(id),
    delete: (id: string) => ENDPOINTS.GUIN.DELETE(id),
    syncListingRecruit: ENDPOINTS.GUIN.SYNC_LISTING_RECRUIT,
    purgeByListingReceipt: ENDPOINTS.GUIN.PURGE_BY_LISTING_RECEIPT,
    purgeMyRecruitMatches: ENDPOINTS.GUIN.PURGE_MY_RECRUIT_MATCHES,
  };
}

/** 상품경매 CRUD — Node `/auction` (목록만 Spring `/jobs` 통합). */
export function auctionCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.AUCTION.DETAIL(id),
    create: ENDPOINTS.AUCTION.CREATE,
    patch: (id: string) => ENDPOINTS.AUCTION.PATCH(id),
    delete: (id: string) => ENDPOINTS.AUCTION.DELETE(id),
  };
}

/** 심부름 CRUD */
export function errandCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.ERRAND.DETAIL(id),
    create: ENDPOINTS.ERRAND.CREATE,
    patch: (id: string) => ENDPOINTS.ERRAND.PATCH(id),
    delete: (id: string) => ENDPOINTS.ERRAND.DELETE(id),
  };
}

/** 아르바이트 CRUD */
export function albaCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.ALBA.DETAIL(id),
    create: ENDPOINTS.ALBA.CREATE,
    patch: (id: string) => ENDPOINTS.ALBA.PATCH(id),
    delete: (id: string) => ENDPOINTS.ALBA.DELETE(id),
  };
}

/** 부동산 CRUD */
export function storeTransferCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.STORE_TRANSFER.DETAIL(id),
    create: ENDPOINTS.STORE_TRANSFER.CREATE,
    patch: (id: string) => ENDPOINTS.STORE_TRANSFER.PATCH(id),
    delete: (id: string) => ENDPOINTS.STORE_TRANSFER.DELETE(id),
  };
}

/** 일당 CRUD */
export function dailyWageCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.DAILY_WAGE.DETAIL(id),
    create: ENDPOINTS.DAILY_WAGE.CREATE,
    patch: (id: string) => ENDPOINTS.DAILY_WAGE.PATCH(id),
    delete: (id: string) => ENDPOINTS.DAILY_WAGE.DELETE(id),
  };
}

/** 구직 CRUD — PG `mobile_jobs_search` (`/api/gujik`) */
export function gujikCrudPaths() {
  return {
    detail: (id: string) => ENDPOINTS.GUJIK.DETAIL(id),
    create: ENDPOINTS.GUJIK.CREATE,
    patch: (id: string) => ENDPOINTS.GUJIK.PATCH(id),
    delete: (id: string) => ENDPOINTS.GUJIK.DELETE(id),
  };
}

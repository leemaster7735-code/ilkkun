/**
 * 심부름 AI 자동배차 — 앱 전역 런타임 상태(제안 job·세션).
 * ErrandPageMain 밖(구인 등)에서도 Host 가 동일 상태를 읽도록한다.
 */
import type { ErrandAiSessionPersisted } from './errandAiAutoDispatchSession';
import {
  ERRAND_AI_REJECT_REDISPATCH_MS,
  isErrandAiDispatchPaused,
  readErrandAiSession,
} from './errandAiAutoDispatchSession';
import { getErrandOriginListingId } from './errandOriginListingId';

export type ErrandAiProposalCloseReason = 'reject' | 'timeout' | 'match';

export type ErrandAiRuntimeState = {
  session: ErrandAiSessionPersisted;
  /** AI 전용 상세에 표시 중인 원글 */
  proposalJob: Record<string, unknown> | null;
  /** 화면에 띄울 다음 후보(현재 proposal 이 있을 때 대기) */
  proposalQueue: Record<string, unknown>[];
  /** Host 폴링 — 지도·중복 신청 판정용 원글+MH */
  scanItems: Record<string, unknown>[];
};

type Listener = () => void;

let state: ErrandAiRuntimeState = {
  session: typeof window !== 'undefined' ? readErrandAiSession() : {
    enabled: false,
    enabledAtMs: 0,
    rejectUntilByOriginId: {},
  },
  proposalJob: null,
  proposalQueue: [],
  scanItems: [],
};

const listeners = new Set<Listener>();
const proposalListeners = new Set<Listener>();
const proposalJobOnlyListeners = new Set<Listener>();
const scanItemsOnlyListeners = new Set<Listener>();
let proposalSnapshotVersion = 0;
let proposalJobOnlyVersion = 0;
let scanItemsOnlyVersion = 0;
let lastScanItemsFingerprint = '';

function scanItemsFingerprint(items: Record<string, unknown>[]): string {
  if (!items.length) return '';
  return items
    .slice(0, 48)
    .map((row) => String((row as { id?: unknown }).id || (row as { originId?: unknown }).originId || ''))
    .join('|');
}
/** 매칭 처리에 성공한 origin은 현재 앱 세션에서 다시 AI 상세로 열지 않는다. */
const handledProposalIds = new Set<string>();
const HANDLED_PROPOSAL_IDS_MAX = 400;

function capHandledProposalIds(): void {
  if (handledProposalIds.size <= HANDLED_PROPOSAL_IDS_MAX) return;
  const drop = handledProposalIds.size - HANDLED_PROPOSAL_IDS_MAX;
  let i = 0;
  for (const id of handledProposalIds) {
    handledProposalIds.delete(id);
    i += 1;
    if (i >= drop) break;
  }
}

export function getErrandAiProposalId(job: Record<string, unknown> | null | undefined): string {
  return getErrandOriginListingId(job);
}

export function markErrandAiProposalHandled(job: Record<string, unknown> | null | undefined): void {
  const id = getErrandAiProposalId(job);
  if (id) {
    handledProposalIds.add(id);
    capHandledProposalIds();
  }
}

/** 거절·30초 무응답 직후 스캔이 같은 건을 즉시 재제안하지 않도록(in-flight) */
const dismissedProposalUntilById = new Map<string, number>();
const DISMISSED_PROPOSAL_MAP_MAX = 200;

function pruneDismissed(now = Date.now()): void {
  for (const [id, until] of dismissedProposalUntilById) {
    if (!Number.isFinite(until) || until <= now) dismissedProposalUntilById.delete(id);
  }
  while (dismissedProposalUntilById.size > DISMISSED_PROPOSAL_MAP_MAX) {
    const oldest = dismissedProposalUntilById.keys().next().value as string | undefined;
    if (!oldest) break;
    dismissedProposalUntilById.delete(oldest);
  }
}

export function markErrandAiProposalDismissed(
  job: Record<string, unknown> | null | undefined,
  now = Date.now(),
): void {
  const id = getErrandAiProposalId(job);
  if (!id) return;
  dismissedProposalUntilById.set(id, now + ERRAND_AI_REJECT_REDISPATCH_MS);
}

export function isErrandAiProposalDismissed(
  job: Record<string, unknown> | null | undefined,
  now = Date.now(),
): boolean {
  const id = getErrandAiProposalId(job);
  if (!id) return false;
  pruneDismissed(now);
  const until = dismissedProposalUntilById.get(id) || 0;
  return Number.isFinite(until) && until > now;
}

export function isErrandAiProposalHandled(job: Record<string, unknown> | null | undefined): boolean {
  const id = getErrandAiProposalId(job);
  return !!id && handledProposalIds.has(id);
}

/** 로그아웃·세션 교체 — 세션 중 무한 성장 방지 */
export function clearErrandAiHandledProposals(): void {
  handledProposalIds.clear();
  dismissedProposalUntilById.clear();
}

/** OFF→ON — 거절·무응답 직후 dismissed 게이트만 해제(매칭 완료 handled 유지) */
export function clearErrandAiProposalDismissals(): void {
  dismissedProposalUntilById.clear();
}

/**
 * 서버 offer 표시 게이트 — 클라이언트 워밍업/반경/거절 규칙 없음.
 * (규칙·재배차는 Node/DB. 모바일은 이미 열린 상세·매칭완료 건만 막음)
 */
export function canEnqueueErrandAiProposalJob(
  job: Record<string, unknown>,
  now = Date.now(),
): boolean {
  const id = getErrandAiProposalId(job);
  if (!id || isErrandAiProposalHandled(job)) return false;
  if (isErrandAiProposalDismissed(job, now)) return false;
  const session = state.session?.enabled ? state.session : readErrandAiSession();
  if (!session.enabled) return false;
  if (state.proposalJob) return false;
  return true;
}

export function getErrandAiRuntimeState(): ErrandAiRuntimeState {
  return state;
}

export function subscribeErrandAiRuntime(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** UI 전용 — session ON/OFF·proposalJob 변경만 (scanItems·GPS 갱신은 제외) */
export type ErrandAiUiSnapshot = {
  sessionEnabled: boolean;
  proposalJobId: string;
};

const EMPTY_SCAN_ITEMS: Record<string, unknown>[] = [];

const SERVER_UI_SNAPSHOT: ErrandAiUiSnapshot = {
  sessionEnabled: false,
  proposalJobId: '',
};

let cachedUiSnapshot: ErrandAiUiSnapshot = SERVER_UI_SNAPSHOT;

function syncUiSnapshotCache(): ErrandAiUiSnapshot {
  const sessionEnabled = state.session.enabled === true;
  const proposalJobId = getErrandAiProposalId(state.proposalJob);
  if (
    cachedUiSnapshot.sessionEnabled === sessionEnabled &&
    cachedUiSnapshot.proposalJobId === proposalJobId
  ) {
    return cachedUiSnapshot;
  }
  cachedUiSnapshot = { sessionEnabled, proposalJobId };
  return cachedUiSnapshot;
}

/** useSyncExternalStore — 동일 참조를 반환해야 무한 리렌더(#185)가 나지 않는다. */
export function getErrandAiUiSnapshot(): ErrandAiUiSnapshot {
  return syncUiSnapshotCache();
}

export function getErrandAiUiServerSnapshot(): ErrandAiUiSnapshot {
  return SERVER_UI_SNAPSHOT;
}

export function subscribeErrandAiRuntimeUi(listener: Listener): () => void {
  let last = JSON.stringify(getErrandAiUiSnapshot());
  const wrapped = () => {
    const next = JSON.stringify(getErrandAiUiSnapshot());
    if (next === last) return;
    last = next;
    listener();
  };
  listeners.add(wrapped);
  return () => {
    listeners.delete(wrapped);
  };
}

/** AI 제안 상세(지도) — proposalJob·scanItems 변경만 */
export type ErrandAiProposalSnapshot = {
  proposalJob: Record<string, unknown> | null;
  scanItems: Record<string, unknown>[];
};

const SERVER_PROPOSAL_SNAPSHOT: ErrandAiProposalSnapshot = {
  proposalJob: null,
  scanItems: EMPTY_SCAN_ITEMS,
};

let cachedProposalSnapshot: ErrandAiProposalSnapshot = SERVER_PROPOSAL_SNAPSHOT;

function syncProposalSnapshotCache(): ErrandAiProposalSnapshot {
  if (
    cachedProposalSnapshot.proposalJob === state.proposalJob &&
    cachedProposalSnapshot.scanItems === state.scanItems
  ) {
    return cachedProposalSnapshot;
  }
  cachedProposalSnapshot = {
    proposalJob: state.proposalJob,
    scanItems: state.scanItems,
  };
  return cachedProposalSnapshot;
}

export function getErrandAiProposalSnapshot(): ErrandAiProposalSnapshot {
  return syncProposalSnapshotCache();
}

export function getErrandAiProposalServerSnapshot(): ErrandAiProposalSnapshot {
  return SERVER_PROPOSAL_SNAPSHOT;
}

export function subscribeErrandAiProposalSnapshot(listener: Listener): () => void {
  let lastVersion = proposalSnapshotVersion;
  const wrapped = () => {
    if (proposalSnapshotVersion === lastVersion) return;
    lastVersion = proposalSnapshotVersion;
    listener();
  };
  proposalListeners.add(wrapped);
  return () => {
    proposalListeners.delete(wrapped);
  };
}

/** 제안 job 참조·id 변경만 — scanItems 폴링으로 상세 전체가 깜박이지 않게 */
export function getErrandAiProposalJobOnlySnapshot(): {
  proposalJob: Record<string, unknown> | null;
} {
  return { proposalJob: state.proposalJob };
}

export function subscribeErrandAiProposalJobOnly(listener: Listener): () => void {
  let lastVersion = proposalJobOnlyVersion;
  const wrapped = () => {
    if (proposalJobOnlyVersion === lastVersion) return;
    lastVersion = proposalJobOnlyVersion;
    listener();
  };
  proposalJobOnlyListeners.add(wrapped);
  return () => {
    proposalJobOnlyListeners.delete(wrapped);
  };
}

export function getErrandAiScanItemsSnapshot(): Record<string, unknown>[] {
  return state.scanItems;
}

export function subscribeErrandAiScanItemsOnly(listener: Listener): () => void {
  let lastVersion = scanItemsOnlyVersion;
  const wrapped = () => {
    if (scanItemsOnlyVersion === lastVersion) return;
    lastVersion = scanItemsOnlyVersion;
    listener();
  };
  scanItemsOnlyListeners.add(wrapped);
  return () => {
    scanItemsOnlyListeners.delete(wrapped);
  };
}

function emit(): void {
  syncUiSnapshotCache();
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

function bumpProposalJobOnly(): void {
  proposalJobOnlyVersion += 1;
  for (const l of proposalJobOnlyListeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

function bumpScanItemsOnly(): void {
  scanItemsOnlyVersion += 1;
  for (const l of scanItemsOnlyListeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

function bumpProposalSnapshot(): void {
  proposalSnapshotVersion += 1;
  syncProposalSnapshotCache();
  for (const l of proposalListeners) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

function bumpProposalJobAndSnapshot(): void {
  bumpProposalJobOnly();
  bumpProposalSnapshot();
}

function emitProposalOpen(job: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('ilkkun-ai-proposal-open', {
      detail: { jobId: getErrandAiProposalId(job) },
    }),
  );
}

function tryPromoteProposalQueue(): void {
  const session = state.session?.enabled ? state.session : readErrandAiSession();
  if (isErrandAiDispatchPaused(session) || state.proposalJob) return;
  if (!state.proposalQueue.length) return;
  const now = Date.now();
  let rest = state.proposalQueue;
  let next: Record<string, unknown> | undefined;
  while (rest.length > 0) {
    const [head, ...tail] = rest;
    if (head && canEnqueueErrandAiProposalJob(head, now)) {
      next = head;
      rest = tail;
      break;
    }
    rest = tail;
  }
  if (!next) {
    if (rest.length !== state.proposalQueue.length) {
      state = { ...state, proposalQueue: rest };
      emit();
    }
    return;
  }
  state = { ...state, proposalJob: next, proposalQueue: rest };
  emit();
  bumpProposalJobAndSnapshot();
  emitProposalOpen(next);
}

export function setErrandAiRuntimeState(
  patch: Partial<ErrandAiRuntimeState> | ((prev: ErrandAiRuntimeState) => ErrandAiRuntimeState),
): void {
  const next = typeof patch === 'function' ? patch(state) : { ...state, ...patch };
  state = next;
  emit();
}

export function setErrandAiScanItems(items: Record<string, unknown>[]): void {
  const fp = scanItemsFingerprint(items);
  if (fp === lastScanItemsFingerprint && state.scanItems === items) return;
  lastScanItemsFingerprint = fp;
  state = { ...state, scanItems: items };
  /** 지도 경로만 갱신 */
  if (state.proposalJob) bumpScanItemsOnly();
}

/** 한 번에 AI 상세 1건만 — 제안 중에는 동일 origin 재주입만 허용 */
export function enqueueErrandAiProposalJob(job: Record<string, unknown>): boolean {
  const id = getErrandAiProposalId(job);
  if (!id) {
    console.warn('[errand-ai] enqueue denied: missing origin id');
    return false;
  }
  if (isErrandAiProposalHandled(job)) {
    console.warn('[errand-ai] enqueue denied: handled', { id });
    return false;
  }
  const session = state.session?.enabled ? state.session : readErrandAiSession();
  if (!session.enabled) {
    console.warn('[errand-ai] enqueue denied: session off', { id });
    return false;
  }
  const curId = getErrandAiProposalId(state.proposalJob);
  if (state.proposalJob && curId && curId === id) {
    /** 동일 제안 재주입(90s pull·SSE) — 리렌더·맵 리셋 없이 메타만 병합 */
    state = { ...state, proposalJob: { ...state.proposalJob, ...job } };
    return true;
  }
  if (state.proposalJob) {
    console.warn('[errand-ai] enqueue denied: already open', {
      id,
      openId: curId,
    });
    return false;
  }

  state = { ...state, proposalJob: { ...job }, proposalQueue: [] };
  emit();
  bumpProposalJobAndSnapshot();
  emitProposalOpen(state.proposalJob);
  return true;
}

/** @returns 상세에 실제로 걸렸으면 true */
export function setErrandAiProposalJob(job: Record<string, unknown> | null): boolean {
  if (!job) {
    clearErrandAiProposalJob();
    return false;
  }
  return enqueueErrandAiProposalJob(job);
}

export function clearErrandAiProposalJob(): void {
  const had = !!state.proposalJob;
  if (!had && !state.proposalQueue.length) return;
  state = { ...state, proposalJob: null };
  emit();
  bumpProposalJobAndSnapshot();
  tryPromoteProposalQueue();
}

export function clearErrandAiProposalQueue(): void {
  if (!state.proposalQueue.length) return;
  state = { ...state, proposalQueue: [] };
  emit();
}

/**
 * AI 상세 종료 — 화면만 닫음. 거절·무시(timeout) 2분 재배차는 서버 offer + 클라 dismissed.
 */
export function finalizeErrandAiProposalAction(
  job: Record<string, unknown> | null | undefined,
  reason: ErrandAiProposalCloseReason,
  now = Date.now(),
): void {
  if (!job || typeof job !== 'object') {
    state = { ...state, proposalJob: null, proposalQueue: [] };
    emit();
    bumpProposalJobAndSnapshot();
    return;
  }
  if (reason === 'match') markErrandAiProposalHandled(job);
  if (reason === 'reject' || reason === 'timeout') markErrandAiProposalDismissed(job, now);
  state = { ...state, proposalJob: null, proposalQueue: [] };
  emit();
  bumpProposalJobAndSnapshot();
}

/**
 * 라이브 매칭 만료 정리 — 구인·구직·일당·아르바이트·심부름 (서버 주도).
 */
import { isLiveMatchChannelJob } from './adminMonitoring.mjs';
import { nowIso } from './commonUtils.mjs';
import { jobToMenuKey, allMatchIsolationTables } from './jobToMenuKey.mjs';
import { isJobSoftDeleted } from './jobsSoftDelete.mjs';
import { recruitMhPairRowIds } from './match/recruitMhViewerRows.mjs';
import { isErrandCategoryRow } from '../../services/errand/errandMatchHistoryRules.mjs';
import { invalidateJobsCache } from './jobsCacheInvalidator.mjs';
import { broadcastJobsListRefresh } from './jobsEventsSse.mjs';

function resolveErrandDeadlineMs(job) {
  if (!job || typeof job !== 'object') return 0;
  const raw = Number(job.errandDeadlineAt || 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return raw > 1_000_000_000_000 ? Math.round(raw) : Math.round(raw * 1000);
}

function isErrandMatchComplete(job) {
  const st = String(job?.status || '').trim();
  if (st === '매칭완료') return true;
  if (Number(job?.errandCompletedAt || 0) > 0) return true;
  return Boolean(job?.errandPosterCompleteDone && job?.errandRunnerCompleteDone);
}

function resetErrandOriginAfterExpiry(job) {
  return {
    ...job,
    status: '대기중',
    isMatching: false,
    errandStatus: 'open',
    matchedAt: undefined,
    matchWindowExpiresAt: undefined,
    matchRequesterName: undefined,
    matchRequesterUserId: undefined,
    errandDriverId: undefined,
    errandMatchedDriverLoginId: undefined,
    updatedAt: nowIso(),
  };
}

function resolveRecruitMatchExpiryMs(job) {
  if (!job || typeof job !== 'object') return 0;
  const raw = job.matchWindowExpiresAt;
  if (raw != null && raw !== '') {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw > 1e12 ? raw : raw * 1000;
    }
    const parsed = new Date(String(raw)).getTime();
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const matchedRaw = job.matchedAt;
  if (matchedRaw == null || matchedRaw === '') return 0;
  if (typeof matchedRaw === 'number' && Number.isFinite(matchedRaw)) {
    const ms = matchedRaw > 1e12 ? matchedRaw : matchedRaw * 1000;
    return ms > 0 ? ms + 30 * 60 * 1000 : 0;
  }
  const matchedMs = new Date(String(matchedRaw)).getTime();
  return Number.isFinite(matchedMs) && matchedMs > 0 ? matchedMs + 30 * 60 * 1000 : 0;
}

/**
 * @param {import('pg').Pool} pool
 * @returns {Promise<Record<string, unknown>[]>}
 */
async function readMatchHistoriesFromIsolationTables(pool) {
  if (!pool) return [];
  const tables = allMatchIsolationTables();
  const seen = new Set();
  const out = [];
  for (const table of tables) {
    try {
      const { rows } = await pool.query(
        `SELECT id, body FROM ${table} WHERE coalesce(body->>'isMatchHistory', 'false') = 'true'`,
      );
      for (const row of rows) {
        const id = String(row.id || '').trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const body =
          row.body && typeof row.body === 'object'
            ? row.body
            : JSON.parse(String(row.body || '{}'));
        out.push({ ...body, id });
      }
    } catch (e) {
      if (e?.code === '42P01') continue;
      throw e;
    }
  }
  return out;
}

/**
 * @param {object} deps
 * @param {() => Promise<unknown[]>} deps.readJobsFile
 * @param {() => Promise<unknown[]>} [deps.readNarrowJobsLists]
 * @param {(job: Record<string, unknown>) => Promise<void>} deps.upsertJobToPostgres
 * @param {(id: string) => Promise<void>} deps.deleteJobFromPostgres
 * @param {() => Promise<void>} deps.expireGuinListingLifecycle
 * @param {() => import('pg').Pool|null} [deps.getRemoteConfigPool]
 */
export async function expireStaleLiveMatches(deps) {
  const {
    readJobsFile,
    readNarrowJobsLists,
    upsertJobToPostgres,
    deleteJobFromPostgres,
    expireGuinListingLifecycle,
    getRemoteConfigPool,
  } = deps;
  let list = [];
  if (readNarrowJobsLists) {
    try {
      list = await readNarrowJobsLists();
    } catch (e) {
      console.error('[expireStaleLiveMatches] narrow read failed, falling back', e);
    }
  }
  if (!list.length) {
    list = await readJobsFile();
  }
  /** 격리 MH 테이블 — narrow/readJobsFile 에 없는 매칭내역 행 포함 */
  try {
    const pool =
      typeof getRemoteConfigPool === 'function' ? getRemoteConfigPool() : null;
    if (pool) {
      const mhRows = await readMatchHistoriesFromIsolationTables(pool);
      if (mhRows.length) {
        const seen = new Set(list.map((j) => String(j?.id || '').trim()).filter(Boolean));
        for (const mh of mhRows) {
          const id = String(mh?.id || '').trim();
          if (!id || seen.has(id)) continue;
          seen.add(id);
          list.push(mh);
        }
      }
    }
  } catch (e) {
    console.error('[expireStaleLiveMatches] match isolation read failed', e?.message || e);
  }
  const now = Date.now();
  const active = new Set([
    '매칭중',
    '확정대기',
    '구인매칭진행',
    '구직매칭진행',
    '일당매칭진행',
    '아르바이트매칭진행',
    '일정협의중',
    '매칭확정',
  ]);
  const expiredOriginIds = new Set();
  const expiredOriginRows = [];
  const expiredMhRows = [];
  const mhExpiredOriginIds = new Set();

  const resetOriginAfterExpiry = (job) => {
    const resetStatus = job.type === 'seeker' ? '대기중' : '구인중';
    const current = Number(job.recruitCurrent || 0);
    const nextCurrent = Math.max(0, current - 1);
    return {
      ...job,
      status: nextCurrent > 0 ? '매칭중' : resetStatus,
      isMatching: nextCurrent > 0,
      recruitCurrent: nextCurrent,
      matchedAt: undefined,
      matchedPartner: undefined,
      matchWindowExpiresAt: undefined,
      matchRequesterName: undefined,
      matchRequesterUserId: undefined,
      matchOwnerWorkAt: undefined,
      matchRequesterWorkAt: undefined,
      ownerFinalOk: false,
      requesterFinalOk: false,
      agreedWorkAt: undefined,
      ownerAttendanceOk: false,
      requesterAttendanceOk: false,
      updatedAt: nowIso(),
    };
  };

  for (const job of list) {
    if (!job || job.isMatchHistory) continue;
    if (isJobSoftDeleted(job)) continue;
    if (!isLiveMatchChannelJob(job)) continue;
    const expMs = resolveRecruitMatchExpiryMs(job);
    if (!expMs || now <= expMs) continue;
    const st = String(job.status || '').trim();
    if (!active.has(st)) continue;
    const updated = resetOriginAfterExpiry(job);
    expiredOriginRows.push(updated);
    expiredOriginIds.add(String(job.id));
  }

  for (const job of list) {
    if (!job || !job.isMatchHistory) continue;
    if (isJobSoftDeleted(job)) continue;
    if (!isLiveMatchChannelJob(job)) continue;
    const expMs = resolveRecruitMatchExpiryMs(job);
    if (!expMs || now <= expMs) continue;
    const st = String(job.status || '').trim();
    if (!active.has(st)) continue;
    expiredMhRows.push(job);
    const originId = String(job.matchOriginId || '').trim();
    if (originId) mhExpiredOriginIds.add(originId);
  }

  for (const job of list) {
    if (!job || job.isMatchHistory) continue;
    if (isJobSoftDeleted(job)) continue;
    if (!isLiveMatchChannelJob(job)) continue;
    const originId = String(job.id || '').trim();
    if (!originId || expiredOriginIds.has(originId)) continue;
    if (!mhExpiredOriginIds.has(originId)) continue;
    const st = String(job.status || '').trim();
    if (!active.has(st) && !job.isMatching && Math.max(0, Number(job.recruitCurrent || 0)) <= 0) {
      continue;
    }
    expiredOriginRows.push(resetOriginAfterExpiry(job));
    expiredOriginIds.add(originId);
  }

  for (const job of list) {
    if (!job || !job.isMatchHistory) continue;
    if (isJobSoftDeleted(job)) continue;
    if (!isErrandCategoryRow(job)) continue;
    if (isErrandMatchComplete(job)) continue;
    const expMs = resolveErrandDeadlineMs(job);
    if (!expMs || now <= expMs) continue;
    expiredMhRows.push(job);
    const originId = String(job.matchOriginId || '').trim();
    if (originId) mhExpiredOriginIds.add(originId);
  }

  for (const job of list) {
    if (!job || job.isMatchHistory) continue;
    if (isJobSoftDeleted(job)) continue;
    if (!isErrandCategoryRow(job)) continue;
    const originId = String(job.id || '').trim();
    if (!originId || expiredOriginIds.has(originId)) continue;
    if (!mhExpiredOriginIds.has(originId)) continue;
    expiredOriginRows.push(resetErrandOriginAfterExpiry(job));
    expiredOriginIds.add(originId);
  }

  await expireGuinListingLifecycle();

  for (const row of expiredOriginRows) {
    try {
      await upsertJobToPostgres(row, { oldMenuKey: jobToMenuKey(row) });
    } catch (e) {
      console.error('[live-match] upsert expired origin failed', { id: row?.id, error: e?.message });
    }
  }

  if (expiredOriginIds.size === 0 && expiredMhRows.length === 0) return;

  // 만료된 원글·MH에 연결된 매칭내역(MH) 행 단건 삭제
  const mhToDelete = list.filter(
    (x) =>
      x &&
      x.isMatchHistory &&
      (expiredOriginIds.has(String(x.matchOriginId || '')) ||
        expiredMhRows.some((mh) => String(mh.id) === String(x.id))),
  );
  if (mhToDelete.length > 0 || expiredMhRows.length > 0) {
    const seenMh = new Set();
    for (const mh of [...mhToDelete, ...expiredMhRows]) {
      const pairIds = recruitMhPairRowIds(String(mh?.id || '').trim());
      for (const pid of pairIds.length ? pairIds : [String(mh?.id || '').trim()]) {
        const id = String(pid || '').trim();
        if (!id || seenMh.has(id)) continue;
        seenMh.add(id);
        try {
          await deleteJobFromPostgres(id, { menuKey: jobToMenuKey(mh) });
        } catch (e) {
          console.error('[live-match] delete stale MH failed', { id, error: e?.message });
        }
      }
    }
  }

  try {
    await invalidateJobsCache({ isMatchHistory: true }, 'MATCH', { reason: 'job.live-match-expire' });
  } catch (e) {
    console.warn('[live-match] cache invalidate failed', e?.message || e);
    broadcastJobsListRefresh('job.live-match-expire', { action: 'refresh' }, null);
  }
}

/**
 * 메뉴 원글·해당 메뉴 MH 삭제 — 호출 측이 넘긴 테이블 ops 만 사용 (타 메뉴 스캔 금지).
 */
import { wrapAsyncRoute } from './wrapAsyncRoute.mjs';
import { invalidateJobsCache } from './jobsCacheInvalidator.mjs';
import {
  collectOriginOwnerLoginIds,
  ensureOriginOwnerFields,
} from './recruitOriginOwner.mjs';

function ownerRegDeps(registrationApi) {
  return {
    getApprovedMemberNoByLoginIdMap: () => registrationApi.getApprovedMemberNoByLoginIdMap(),
  };
}

function canDeleteRow(loginId, row) {
  const login = String(loginId || '').trim().toLowerCase();
  const owners = collectOriginOwnerLoginIds(row).map((x) => String(x).trim().toLowerCase());
  if (owners.includes(login)) return true;
  const requester = String(
    row.matchRequesterUserId || row.matchRequesterLoginId || '',
  )
    .trim()
    .toLowerCase();
  if (requester && requester === login) return true;
  if (!owners.length) return true;
  return false;
}

/**
 * @param {object} registrationApi
 * @param {{
 *   getOriginById: (id: string) => Promise<object|null>,
 *   getMatchById?: (id: string) => Promise<object|null>,
 *   removeOrigin: (id: string) => Promise<void>,
 *   removeMatch?: (id: string) => Promise<void>,
 *   removeMatchesForOrigin?: (id: string) => Promise<void>,
 *   reason: string,
 * }} ops
 */
export function bindMenuRowDelete(registrationApi, ops) {
  const {
    getOriginById,
    getMatchById,
    removeOrigin,
    removeMatch,
    removeMatchesForOrigin,
    reason,
  } = ops;

  return wrapAsyncRoute(async (req, res) => {
    const loginId = registrationApi?.getBearerLoginId
      ? registrationApi.getBearerLoginId(req)
      : null;
    if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ message: 'id 가 필요합니다.' });

    let row = await getOriginById(id);
    let fromMatch = false;
    if (!row && typeof getMatchById === 'function') {
      row = await getMatchById(id);
      fromMatch = !!row;
    }
    if (!row) return res.status(404).json({ message: 'Not found' });

    row = await ensureOriginOwnerFields(row, ownerRegDeps(registrationApi));
    if (!canDeleteRow(loginId, row)) {
      return res.status(403).json({ message: '본인 등록 글만 삭제할 수 있습니다.' });
    }

    if (fromMatch) {
      if (typeof removeMatch === 'function') await removeMatch(id);
    } else {
      await removeOrigin(id);
      if (typeof removeMatchesForOrigin === 'function') {
        await removeMatchesForOrigin(id);
      }
    }

    try {
      await invalidateJobsCache(row, 'CUD', { reason: reason || 'menu.delete' });
    } catch {
      /* ignore */
    }
    return res.json({ ok: true, id });
  });
}

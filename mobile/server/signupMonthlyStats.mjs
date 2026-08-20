/**
 * 승인(Active) 회원 기준 가입일(`profile.date`)의 연·월별 신규 집계
 * — 지역 통계와 동일하게 Pending 포함 여부는 env 로 제어
 */

function includeAccountStatus(profileStatus, includePending) {
  const st = String(profileStatus || '').trim();
  if (st === 'Withdrawn') return false;
  if (includePending) return st === 'Active' || st === 'Pending';
  return st === 'Active';
}

function firstValidDate(...values) {
  for (const v of values) {
    if (v == null) continue;
    const s = String(v).trim();
    if (!s) continue;
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

/**
 * @param {Record<string, any>} accounts registration accounts map
 * @param {number} year four-digit year
 */
export function buildSignupMonthlyStats(accounts, year) {
  const includePending = String(process.env.ILKKUN_SIGNUP_REGION_STATS_PENDING || '').trim() === '1';
  const y = Number.isFinite(Number(year)) ? Math.floor(Number(year)) : new Date().getFullYear();

  /** @type {{ month: number; workerCount: number; employerCount: number; total: number }[]} */
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    workerCount: 0,
    employerCount: 0,
    total: 0,
  }));

  for (const acc of Object.values(accounts || {})) {
    if (!acc || typeof acc !== 'object') continue;
    const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
    if (!includeAccountStatus(p.status, includePending)) continue;

    // 월별 통계는 "승인되어 전체회원으로 편입된 시점" 기준.
    // 과거 데이터 호환을 위해 approvedAt/activatedAt/date 순으로 폴백.
    const d = firstValidDate(acc.approvedAt, p.activatedAt, p.date, acc.createdAt);
    if (!d) continue;
    if (d.getFullYear() !== y) continue;

    const idx = d.getMonth();
    const role = String(acc.role || '').toUpperCase();
    const row = months[idx];
    if (role === 'EMPLOYER') row.employerCount += 1;
    else row.workerCount += 1;
    row.total += 1;
  }

  const totals = months.reduce(
    (acc, m) => {
      acc.workers += m.workerCount;
      acc.employers += m.employerCount;
      return acc;
    },
    { workers: 0, employers: 0 },
  );

  return {
    year: y,
    months,
    totals: { ...totals, members: totals.workers + totals.employers },
    generatedAt: new Date().toISOString(),
  };
}

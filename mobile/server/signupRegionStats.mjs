/**
 * 승인 계정(registration-accounts) 프로필의 주소에서 시·도 단위 집계
 */

/** @param {string} raw */
export function shortSidoFromDaum(raw) {
  const s = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!s) return '';
  if (s.includes('서울')) return '서울';
  if (s.includes('세종')) return '세종';
  if (s.includes('부산')) return '부산';
  if (s.includes('대구')) return '대구';
  if (s.includes('인천')) return '인천';
  if (s.includes('광주')) return '광주';
  if (s.includes('대전')) return '대전';
  if (s.includes('울산')) return '울산';
  if (s.includes('경기')) return '경기';
  if (s.includes('강원')) return '강원';
  if (s.includes('충청북') || s.startsWith('충북') || s.includes('충북')) return '충북';
  if (s.includes('충청남') || s.startsWith('충남') || s.includes('충남')) return '충남';
  if (s.includes('전북') || s.includes('전라북')) return '전북';
  if (s.includes('전남') || s.includes('전라남')) return '전남';
  if (s.includes('경상북도') || s.includes('경북')) return '경북';
  if (s.includes('경상남도') || s.includes('경남')) return '경남';
  if (s.includes('제주')) return '제주';
  return '';
}

/**
 * 주소 한 줄에서 시·도 추정 (과거 데이터·미기록 signupSido 대비)
 * @param {string} line
 */
export function inferSidoFromAddressLine(line) {
  const t = String(line || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!t) return '기타';
  const hit = shortSidoFromDaum(t);
  if (hit) return hit;
  return '기타';
}

/**
 * @param {Record<string, any>} profile
 * @param {string} accountRole 'WORKER' | 'EMPLOYER'
 */
export function resolveProfileRegionKey(profile, accountRole) {
  const p = profile && typeof profile === 'object' ? profile : {};
  const isEmployer = String(accountRole || '').toUpperCase() === 'EMPLOYER' || String(p.role || '') === 'Employer';

  if (isEmployer) {
    const explicit = shortSidoFromDaum(p.signupBusinessSido || '');
    if (explicit) return explicit;
    const bizMain = String(p.businessAddressMain || '').trim();
    if (bizMain) return inferSidoFromAddressLine(bizMain);
    const biz = p.business && typeof p.business === 'object' ? String(p.business.address || '').trim() : '';
    if (biz) return inferSidoFromAddressLine(biz);
  } else {
    const explicit = shortSidoFromDaum(p.signupSido || '');
    if (explicit) return explicit;
    const main = String(p.addressMain || '').trim();
    if (main) return inferSidoFromAddressLine(main);
  }

  const full = String(p.address || '').trim();
  if (full) return inferSidoFromAddressLine(full);
  return '기타';
}

/**
 * @param {Record<string, any>} accounts — registration-accounts.json 형태
 */
export function buildSignupRegionStats(accounts) {
  /** env ILKKUN_SIGNUP_REGION_STATS_PENDING=1 이면 가입 신청(Pending)도 포함 — 기본은 Active 만 */
  const includePending = String(process.env.ILKKUN_SIGNUP_REGION_STATS_PENDING || '').trim() === '1';

  /** @type {Map<string, { worker: number; employer: number }>} */
  const map = new Map();

  for (const acc of Object.values(accounts || {})) {
    if (!acc || typeof acc !== 'object') continue;
    const p = acc.profile && typeof acc.profile === 'object' ? acc.profile : {};
    const st = String(p.status || '').trim();
    if (st === 'Withdrawn') continue;
    if (includePending) {
      if (st !== 'Active' && st !== 'Pending') continue;
    } else if (st !== 'Active') {
      continue;
    }

    const role = String(acc.role || '').toUpperCase();
    const key = resolveProfileRegionKey(p, role);
    if (!map.has(key)) map.set(key, { worker: 0, employer: 0 });
    const row = map.get(key);
    if (role === 'EMPLOYER') row.employer += 1;
    else row.worker += 1;
  }

  const items = [...map.entries()].map(([region, c]) => ({
    region,
    workerCount: c.worker,
    employerCount: c.employer,
    total: c.worker + c.employer,
  }));
  items.sort((a, b) => b.total - a.total || a.region.localeCompare(b.region, 'ko'));

  const totals = items.reduce(
    (acc, it) => {
      acc.workers += it.workerCount;
      acc.employers += it.employerCount;
      return acc;
    },
    { workers: 0, employers: 0 },
  );

  return {
    items,
    totals: { ...totals, members: totals.workers + totals.employers },
    generatedAt: new Date().toISOString(),
  };
}

import type { Banner } from '../../types';

/** 유선 지역번호 선택용 (일반적인 시·도별 번호) */
export const KOREA_LANDLINE_AREA_CODES = [
  '02',
  '031',
  '032',
  '033',
  '041',
  '042',
  '043',
  '044',
  '051',
  '052',
  '053',
  '054',
  '055',
  '061',
  '062',
  '063',
  '064',
  '070',
] as const;

/** 숫자만 남김 */
export function digitsOnly(s: string): string {
  return String(s ?? '').replace(/\D/g, '');
}

/** 휴대폰 표시용 하이픈(저장은 숫자만 권장) */
export function formatKoreanMobileDisplay(digitsRaw: string): string {
  const d = digitsOnly(digitsRaw).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

/** 모바일 입력 핸들러용 — 숫자만 반환 */
export function parseMobileDigitsFromInput(raw: string): string {
  return digitsOnly(raw).slice(0, 11);
}

/**
 * 광고관리메인: 상단·하단 각각에서 순서 1…n 이 겹치지 않게 재부여 (표시·저장 동일 기준)
 */
export function normalizeMainBannerOrders(banners: Banner[]): Banner[] {
  const unique = assignStableUniqueBannerIds(banners);
  const byId = new Map<number, Banner>();
  for (const b of unique) {
    byId.set(b.id, { ...b });
  }
  for (const pos of ['top', 'bottom'] as const) {
    const group = unique
      .filter((b) => b.position === pos)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
    group.forEach((b, i) => {
      const cur = byId.get(b.id);
      if (cur) cur.order = i + 1;
    });
  }
  return unique.map((b) => byId.get(b.id)!);
}

/** API/서버에서 내려온 문자열·중복 ID를 숫자로 맞춤 (삭제·행 동기 불일치 방지) */
export function coercePositiveBannerNumericId(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

/**
 * 같은 슬롯/목록 안에서 배너 id가 유일하도록 재부여합니다.
 * - 중복 ID는 react key·삭제 필터 오동작·normalizeMainBannerOrders(Map) 에서 행 소실 원인입니다.
 */
export function assignStableUniqueBannerIds(list: Banner[]): Banner[] {
  const used = new Set<number>();
  let salt = Math.floor(Math.random() * 1000);
  const nextSynthetic = (idx: number) => {
    let v = Date.now() * 8192 + (idx + 31) * 7919 + (++salt % 8191);
    while (Number.isFinite(v) && used.has(Math.floor(v))) v += 1;
    const out = Math.floor(v);
    used.add(out);
    return out;
  };
  return list.map((b, idx) => {
    let id = coercePositiveBannerNumericId(b.id);
    if (!id || used.has(id)) {
      id = nextSynthetic(idx);
    } else {
      used.add(id);
    }
    return { ...b, id };
  });
}

/** 로컬에서 새 카드 추가 시 ms 충돌 완화 */
export function generateDistinctBannerNumericId(): number {
  return Date.now() * 8192 + ((Math.floor(Math.random() * 8191) + 1) & 8191);
}

/** 배너광고: 슬롯(페이지) 안에서 순서 1…n */
export function normalizePageBannerOrdersInSlot(list: Banner[]): Banner[] {
  const keyed = assignStableUniqueBannerIds(list);
  const sorted = keyed.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  return sorted.map((b, i) => ({ ...b, order: i + 1 }));
}

/**
 * PUT `pagesPatch`로 확정된 슬롯 + 로컬 미완성(제목/이미지 없음) 행 병합.
 * 서버 쪽 순서를 먼저 유지한 뒤 미완성 행은 기존 화면 나열 순을 유지하며 붙이고, 최종적으로 order 를 1…n 재부여한다.
 */
export function mergePersistedSlotWithIncompleteDrafts(persisted: Banner[], drafts: Banner[]): Banner[] {
  if (drafts.length === 0) {
    return normalizePageBannerOrdersInSlot(persisted);
  }
  const serverSorted = persisted
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const maxO = serverSorted.reduce((m, b) => Math.max(m, Number(b.order) || 0), 0);
  const draftsStaged = drafts.map((d, i) => ({
    ...d,
    order: maxO + i + 1,
  }));
  return normalizePageBannerOrdersInSlot([...serverSorted, ...draftsStaged]);
}

/** 다음 사용 가능 순번 (슬롯 내) */
export function nextPageBannerOrder(list: Banner[]): number {
  const max = list.reduce((m, b) => Math.max(m, Number(b.order) || 0), 0);
  return max + 1;
}

/** 홈 배너: 같은 상단/하단 그룹 안에서 한 칸 위·아래 (order 1…n 재부여) */
export function shiftMainBannerOrder(banners: Banner[], id: number, dir: 'up' | 'down'): Banner[] {
  const row = banners.find((b) => b.id === id);
  if (!row) return banners;
  const pos = row.position === 'bottom' ? 'bottom' : 'top';
  const group = banners
    .filter((b) => (b.position === 'bottom' ? 'bottom' : 'top') === pos)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const idx = group.findIndex((b) => b.id === id);
  if (idx < 0) return banners;
  const ni = dir === 'up' ? idx - 1 : idx + 1;
  if (ni < 0 || ni >= group.length) return banners;
  const perm = [...group];
  [perm[idx], perm[ni]] = [perm[ni], perm[idx]];
  const idOrder = new Map(perm.map((b, i) => [b.id, i + 1]));
  return normalizeMainBannerOrders(
    banners.map((b) => (idOrder.has(b.id) ? { ...b, order: idOrder.get(b.id)! } : b)),
  );
}

/** 홈 배너: 같은 슬롯(상·하) 안에서 출력 순서 번호 직접 지정 (1…n) */
export function setMainBannerOrder(banners: Banner[], id: number, targetOrder: number): Banner[] {
  const row = banners.find((b) => b.id === id);
  if (!row) return banners;
  const pos = row.position === 'bottom' ? 'bottom' : 'top';
  const group = banners
    .filter((b) => (b.position === 'bottom' ? 'bottom' : 'top') === pos)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const idx = group.findIndex((b) => b.id === id);
  if (idx < 0 || group.length === 0) return banners;
  const clamped = Math.max(1, Math.min(group.length, Math.floor(targetOrder)));
  const perm = group.filter((b) => b.id !== id);
  perm.splice(clamped - 1, 0, group[idx]!);
  const idOrder = new Map(perm.map((b, i) => [b.id, i + 1]));
  return normalizeMainBannerOrders(
    banners.map((b) => (idOrder.has(b.id) ? { ...b, order: idOrder.get(b.id)! } : b)),
  );
}

export function mainBannerOrderBounds(
  banners: Banner[],
  id: number,
): { order: number; canUp: boolean; canDown: boolean; slotSize: number } | null {
  const row = banners.find((b) => b.id === id);
  if (!row) return null;
  const pos = row.position === 'bottom' ? 'bottom' : 'top';
  const group = banners.filter((b) => (b.position === 'bottom' ? 'bottom' : 'top') === pos);
  const sorted = group
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const idx = sorted.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  return {
    order: Number(row.order) || idx + 1,
    canUp: idx > 0,
    canDown: idx < sorted.length - 1,
    slotSize: sorted.length,
  };
}

/** 페이지 배너: 슬롯 목록에서 한 칸 위·아래 */
export function shiftPageBannerOrder(list: Banner[], id: number, dir: 'up' | 'down'): Banner[] {
  const sorted = list
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const idx = sorted.findIndex((b) => b.id === id);
  if (idx < 0) return list;
  const ni = dir === 'up' ? idx - 1 : idx + 1;
  if (ni < 0 || ni >= sorted.length) return list;
  const perm = [...sorted];
  [perm[idx], perm[ni]] = [perm[ni], perm[idx]];
  return normalizePageBannerOrdersInSlot(perm);
}

/** 페이지 배너: 슬롯 내 출력 순서 직접 지정 (1…n) */
export function setPageBannerOrder(list: Banner[], id: number, targetOrder: number): Banner[] {
  const sorted = list
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const idx = sorted.findIndex((b) => b.id === id);
  if (idx < 0 || sorted.length === 0) return list;
  const clamped = Math.max(1, Math.min(sorted.length, Math.floor(targetOrder)));
  const perm = sorted.filter((b) => b.id !== id);
  perm.splice(clamped - 1, 0, sorted[idx]!);
  return normalizePageBannerOrdersInSlot(perm);
}

export function pageBannerOrderBounds(
  list: Banner[],
  id: number,
): { order: number; canUp: boolean; canDown: boolean; slotSize: number } | null {
  const sorted = list
    .slice()
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || a.id - b.id);
  const idx = sorted.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  const row = sorted[idx]!;
  return {
    order: Number(row.order) || idx + 1,
    canUp: idx > 0,
    canDown: idx < sorted.length - 1,
    slotSize: sorted.length,
  };
}

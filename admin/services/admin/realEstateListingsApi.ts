/**
 * 모바일 부동산 등록 건 — 관리자 API
 *
 * 베이스 URL: VITE_ADMIN_API_BASE_URL (없으면 VITE_CONFIG_API_BASE_URL)
 * 인증: VITE_ADMIN_API_BEARER (선택)
 *
 * 시도 순서(베이스 URL × 경로):
 * - 베이스: VITE_ADMIN_API_BASE_URL 등(`getMemberAdminApiBase`) → 동일하지 않으면 `location.origin`(관리자와 API 동일 도메인일 때 보정)
 * - 경로: `/api/jobs/admin-real-estate` → `/api/admin/real-estate/listings` → `/api/admin/listings/real-estate`
 *
 * 응답: 배열 또는 { items | data | results | listings | rows }
 *
 * 각 항목은 모바일 카드/상세와 동일 스키마를 권장하며, camelCase·snake_case 모두 매핑합니다.
 */
import type { RealEstateAdminListing, RealEstatePostingFormSnapshot } from '../../components/admin/data/mockRealEstateListings';
import type { UserRegistrationData } from '../../types';
import { mergeNodeAdminAuthHeaders } from '../api/adminBearerResolve';
import { mergeFetchHeaderRecords } from '../api/mergeFetchHeaderRecords';
import { deleteAdminJob } from './adminJobsAdminApi';
import { getMemberAdminApiBase, normalizeAdminApiOrigin } from './memberSignupApi';
import { mapRemoteSignupToUserRegistration } from './memberSignupApi';

export function isRealEstateListingsApiEnabled(): boolean {
  return getMemberAdminApiBase().length > 0;
}

function buildHeaders(): HeadersInit {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  mergeNodeAdminAuthHeaders(h);
  return h;
}

/** 환경 변수 호스트가 잘못돼도, 관리자 SPA와 API가 같은 오리진이면 여기서 성공하는 경우가 많음 */
function listRealEstateFetchBases(): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const b = normalizeAdminApiOrigin(raw);
    if (!b || seen.has(b)) return;
    seen.add(b);
    out.push(b);
  };
  add(getMemberAdminApiBase());
  if (typeof window !== 'undefined' && window.location?.origin) {
    add(window.location.origin);
  }
  return out;
}

function compactFetchFailureLabel(base: string, path: string, errMsg: string): string {
  const cannot = errMsg.match(/Cannot GET (\S+)/i);
  if (cannot) {
    return `${base}${path}: ${cannot[0]}`;
  }
  const t = errMsg.replace(/\s+/g, ' ').trim();
  const max = 240;
  return `${base}${path}: ${t.length > max ? `${t.slice(0, max)}…` : t}`;
}

async function fetchJsonAtBase<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: mergeFetchHeaderRecords(buildHeaders() as Record<string, string>, init?.headers),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText} ${text}`.trim());
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function pick(r: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    if (k in r && r[k] !== undefined && r[k] !== null) return r[k];
  }
  return undefined;
}

function pickStrArr(r: Record<string, unknown>, ...keys: string[]): string[] {
  for (const k of keys) {
    const v = r[k];
    if (Array.isArray(v)) return v.map((x) => str(x)).filter(Boolean);
  }
  return [];
}

function str(v: unknown, fb = ''): string {
  if (v === undefined || v === null) return fb;
  return String(v);
}

function num(v: unknown, fb = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function bool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  const s = str(v).toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function formatWonSummary(value: unknown): string {
  const s = String(value ?? '').trim();
  if (!s || s === '0' || s === '협의') return s === '협의' ? '협의' : '';
  const digits = s.replace(/\D/g, '');
  if (!digits) return s;
  return `${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}원`;
}

function deriveAreaLabel(r: Record<string, unknown>): string {
  const explicit = str(pick(r, 'areaLabel', 'area_label', 'area'));
  if (explicit) return explicit;
  const m2Raw = pick(r, 'storeAreaM2', 'store_area_m2');
  const pyRaw = pick(r, 'storeAreaPyeong', 'store_area_pyeong');
  const m2 = m2Raw !== undefined && m2Raw !== null ? String(m2Raw).trim() : '';
  const py = pyRaw !== undefined && pyRaw !== null ? String(pyRaw).trim() : '';
  if (m2 && py) return `${m2}㎡ (약 ${py}평)`;
  if (m2) return `${m2}㎡`;
  if (py) return `약 ${py}평`;
  return '';
}

function deriveContractSummary(r: Record<string, unknown>): string {
  const explicit = str(pick(r, 'contractSummary', 'contract_summary'));
  if (explicit) return explicit;
  return str(pick(r, 'storeContractType', 'store_contract_type', 'storeLeaseType', 'store_lease_type'));
}

function deriveAmountSummary(r: Record<string, unknown>, posting: RealEstatePostingFormSnapshot): string {
  const explicit = str(pick(r, 'amountSummary', 'amount_summary', 'price_label', 'priceLabel'));
  if (explicit) return explicit;
  const contract = str(pick(r, 'storeContractType', 'store_contract_type', 'storeLeaseType', 'store_lease_type'));
  if (contract === '매매') {
    const sale = formatWonSummary(pick(r, 'storeSaleAmount', 'store_sale_amount'));
    if (sale) return sale;
  }
  if (contract === '전세') {
    const dep = formatWonSummary(
      pick(r, 'storeJeonseDeposit', 'store_jeonse_deposit', 'storeDeposit', 'store_deposit'),
    );
    if (dep) return dep;
  }
  if (contract === '월세') {
    const dep = formatWonSummary(pick(r, 'storeDeposit', 'store_deposit'));
    const rent = formatWonSummary(pick(r, 'storeMonthlyRent', 'store_monthly_rent'));
    if (dep && rent) return `보증금 ${dep} / 월 ${rent}`;
    if (dep) return `보증금 ${dep}`;
    if (rent) return `월 ${rent}`;
  }
  const keyMoney = formatWonSummary(pick(r, 'storeKeyMoney', 'store_key_money'));
  if (keyMoney) return keyMoney;
  const pay = str(posting.payAmount);
  return pay && pay !== '—' ? pay : '';
}

function normListingKind(_raw: unknown): '부동산' {
  return '부동산';
}

function defaultPosting(): RealEstatePostingFormSnapshot {
  return {
    type: 'posting',
    employmentType: '—',
    insurance: false,
    severance: false,
    period: '—',
    workTime: '—',
    holiday: '—',
    payType: '—',
    payAmount: '—',
    recruitCurrent: 0,
    recruitTotal: 1,
    nationality: '—',
    isMatching: false,
    isUrgent: false,
    status: '—',
  };
}

function parsePosting(raw: unknown): RealEstatePostingFormSnapshot {
  if (!raw || typeof raw !== 'object') return defaultPosting();
  const o = raw as Record<string, unknown>;
  return {
    type: str(pick(o, 'type'), 'posting'),
    employmentType: str(pick(o, 'employmentType', 'employment_type')),
    insurance: bool(pick(o, 'insurance')),
    severance: bool(pick(o, 'severance')),
    period: str(pick(o, 'period')),
    workTime: str(pick(o, 'workTime', 'work_time')),
    holiday: str(pick(o, 'holiday')),
    payType: str(pick(o, 'payType', 'pay_type')),
    payAmount: str(pick(o, 'payAmount', 'pay_amount')),
    recruitCurrent: num(pick(o, 'recruitCurrent', 'recruit_current')),
    recruitTotal: num(pick(o, 'recruitTotal', 'recruit_total'), 1),
    nationality: str(pick(o, 'nationality')),
    isMatching: bool(pick(o, 'isMatching', 'is_matching')),
    isUrgent: bool(pick(o, 'isUrgent', 'is_urgent')),
    status: str(pick(o, 'status')),
    matchCounterpartName: str(pick(o, 'matchCounterpartName', 'match_counterpart_name')) || undefined,
    matchCounterpartAddress: str(pick(o, 'matchCounterpartAddress', 'match_counterpart_address')) || undefined,
  };
}

function extractItems(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    const o = json as Record<string, unknown>;
    for (const k of ['items', 'data', 'results', 'list', 'listings', 'rows']) {
      const v = o[k];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

/**
 * API 한 건 → 관리자 부동산 목록/팝업용 (모바일 등록·카드와 동일 필드 권장)
 */
export function mapRemoteToRealEstateAdminListing(row: unknown): RealEstateAdminListing | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;

  const id = str(pick(r, 'id', 'listing_id', 'listingId'));
  if (!id) return null;

  const kind = normListingKind(pick(r, 'kind', 'category', 'type', 'listing_kind', 'listingKind'));
  const title = str(
    pick(
      r,
      'storeListingTitle',
      'store_listing_title',
      'title',
      'name',
      'store_name',
      'sellerStoreName',
      'seller_store_name',
    ),
  );
  const address = str(
    pick(r, 'address', 'road_address', 'full_address', 'addressListSummary', 'address_list_summary'),
  );
  const registeredAtRaw = pick(r, 'registeredAt', 'registered_at', 'created_at', 'createdAt', 'date');
  const registeredAt = registeredAtRaw ? new Date(str(registeredAtRaw)).toISOString() : new Date().toISOString();
  const storeDeliveryNoteRaw = str(pick(r, 'storeDeliveryNote', 'store_delivery_note'));
  const message =
    str(pick(r, 'message', 'description', 'detail', 'content')) || storeDeliveryNoteRaw;
  const image = str(
    pick(
      r,
      'storeMainPhoto',
      'store_main_photo',
      'listingImage',
      'listing_image',
      'image',
      'image_url',
      'imageUrl',
      'cover_url',
      'thumbnail_url',
      'representativeImageUrl',
    ),
  );
  const representativeImageUrl =
    str(
      pick(
        r,
        'representativeImageUrl',
        'representative_image_url',
        'coverImageUrl',
        'cover_image_url',
        'storeMainPhoto',
        'store_main_photo',
        'listingImage',
        'listing_image',
      ),
    ) || image;

  const registrantRaw = pick(r, 'registrant', 'user', 'owner', 'member', 'author');
  let registrant: UserRegistrationData | null = null;
  if (registrantRaw && typeof registrantRaw === 'object') {
    registrant = mapRemoteSignupToUserRegistration(registrantRaw);
  }
  if (!registrant) {
    registrant = {
      id: str(
        pick(r, 'registrant_id', 'user_id', 'authorUserId', 'author_user_id', 'loginId', 'login_id'),
        'unknown',
      ),
      name: str(pick(r, 'registrant_name', 'owner_name', 'sellerStoreName', 'seller_store_name'), '—'),
      phone: str(pick(r, 'registrant_phone', 'phone'), '—'),
      role: 'Employer',
      address: address || '—',
      date: registeredAt,
      status: 'Active',
      color: 'purple',
    };
  } else {
    const sellerName = str(pick(r, 'sellerStoreName', 'seller_store_name'));
    const authorLogin = str(
      pick(r, 'authorUserId', 'author_user_id', 'loginId', 'login_id', 'authorLoginId', 'author_login_id'),
    );
    if (!(registrant.tradeName || '').trim() && sellerName) {
      registrant = { ...registrant, tradeName: sellerName };
    }
    if (!(registrant.name || '').trim() && sellerName) {
      registrant = { ...registrant, name: sellerName };
    }
    if ((!registrant.id || registrant.id === 'unknown') && authorLogin) {
      registrant = { ...registrant, id: authorLogin };
    }
  }

  const postingRaw = pick(r, 'posting', 'job', 'snapshot');
  const posting = parsePosting(postingRaw && typeof postingRaw === 'object' ? postingRaw : r);

  const fuelType =
    str(pick(r, 'fuelType', 'fuel_type', 'energy_type', 'storeGasType', 'store_gas_type')) || undefined;
  const areaLabel = deriveAreaLabel(r) || undefined;
  const contractSummary = deriveContractSummary(r) || undefined;
  const amountSummary = deriveAmountSummary(r, posting);

  const storeMainPhoto =
    str(pick(r, 'storeMainPhoto', 'store_main_photo', 'listingImage', 'listing_image')) || undefined;
  const storeExtraPhotos = pickStrArr(r, 'storeExtraPhotos', 'store_extra_photos');
  const storeExtraPhotoNotes = pickStrArr(r, 'storeExtraPhotoNotes', 'store_extra_photo_notes');
  const storeDeliveryNote = storeDeliveryNoteRaw || undefined;
  const storeGasType = str(pick(r, 'storeGasType', 'store_gas_type')) || undefined;
  const storeAreaM2 = pick(r, 'storeAreaM2', 'store_area_m2');
  const storeAreaPyeong = pick(r, 'storeAreaPyeong', 'store_area_pyeong');
  const storeContractType = str(pick(r, 'storeContractType', 'store_contract_type')) || undefined;
  const storeLeaseType = str(pick(r, 'storeLeaseType', 'store_lease_type')) || undefined;
  const storeSaleAmount = pick(r, 'storeSaleAmount', 'store_sale_amount');
  const storeKeyMoney = pick(r, 'storeKeyMoney', 'store_key_money');
  const storeKeyMoneyNegotiableRaw = pick(r, 'storeKeyMoneyNegotiable', 'store_key_money_negotiable');
  const storeDeposit = pick(r, 'storeDeposit', 'store_deposit');
  const storeMonthlyRent = pick(r, 'storeMonthlyRent', 'store_monthly_rent');
  const storeManagementFee = pick(r, 'storeManagementFee', 'store_management_fee');

  return {
    id,
    kind,
    title: title || '—',
    address: address || '—',
    amountSummary: amountSummary || '—',
    registeredAt,
    message: message || '',
    image: image || representativeImageUrl || '',
    representativeImageUrl: representativeImageUrl || image || '',
    registrant,
    posting,
    fuelType,
    areaLabel,
    contractSummary,
    storeMainPhoto,
    storeExtraPhotos: storeExtraPhotos.length ? storeExtraPhotos : undefined,
    storeExtraPhotoNotes: storeExtraPhotoNotes.length ? storeExtraPhotoNotes : undefined,
    storeDeliveryNote: storeDeliveryNote || undefined,
    storeGasType: storeGasType || undefined,
    storeAreaM2:
      storeAreaM2 !== undefined && storeAreaM2 !== null && String(storeAreaM2).trim() !== ''
        ? (typeof storeAreaM2 === 'number' ? storeAreaM2 : str(storeAreaM2))
        : undefined,
    storeAreaPyeong:
      storeAreaPyeong !== undefined && storeAreaPyeong !== null && String(storeAreaPyeong).trim() !== ''
        ? (typeof storeAreaPyeong === 'number' ? storeAreaPyeong : str(storeAreaPyeong))
        : undefined,
    storeContractType: storeContractType || undefined,
    storeLeaseType: storeLeaseType || undefined,
    storeSaleAmount:
      storeSaleAmount !== undefined && storeSaleAmount !== null && String(storeSaleAmount).trim() !== ''
        ? (typeof storeSaleAmount === 'number' ? storeSaleAmount : str(storeSaleAmount))
        : undefined,
    storeKeyMoney:
      storeKeyMoney !== undefined && storeKeyMoney !== null && String(storeKeyMoney).trim() !== ''
        ? (typeof storeKeyMoney === 'number' ? storeKeyMoney : str(storeKeyMoney))
        : undefined,
    storeKeyMoneyNegotiable:
      storeKeyMoneyNegotiableRaw !== undefined && storeKeyMoneyNegotiableRaw !== null
        ? bool(storeKeyMoneyNegotiableRaw)
        : undefined,
    storeDeposit:
      storeDeposit !== undefined && storeDeposit !== null && String(storeDeposit).trim() !== ''
        ? (typeof storeDeposit === 'number' ? storeDeposit : str(storeDeposit))
        : undefined,
    storeMonthlyRent:
      storeMonthlyRent !== undefined && storeMonthlyRent !== null && String(storeMonthlyRent).trim() !== ''
        ? (typeof storeMonthlyRent === 'number' ? storeMonthlyRent : str(storeMonthlyRent))
        : undefined,
    storeManagementFee:
      storeManagementFee !== undefined && storeManagementFee !== null && String(storeManagementFee).trim() !== ''
        ? (typeof storeManagementFee === 'number' ? storeManagementFee : str(storeManagementFee))
        : undefined,
  };
}

/**
 * 순서대로 시도.
 * - `/api/jobs/admin-real-estate` 를 먼저: Nginx/Spring 분리 환경에서 `/api/jobs/*` 만 Node(8888)로 가는 경우가 많음.
 * - 그다음 표준 관리자 경로 (동일 Node 풀배포 시 여기서 성공).
 */
const LIST_PATHS = [
  '/api/jobs/admin-real-estate',
  '/api/admin/real-estate/listings',
  '/api/admin/listings/real-estate',
];

/** 부동산 등록 목록 (모바일 카드 데이터) */
export async function fetchRealEstateListingsFromApi(signal?: AbortSignal): Promise<RealEstateAdminListing[]> {
  if (!isRealEstateListingsApiEnabled()) return [];

  const failures: string[] = [];
  for (const base of listRealEstateFetchBases()) {
    for (const path of LIST_PATHS) {
      try {
        const json = await fetchJsonAtBase<unknown>(base, path, { method: 'GET', signal });
        const rows = extractItems(json);
        const mapped = rows.map(mapRemoteToRealEstateAdminListing).filter(Boolean) as RealEstateAdminListing[];
        return mapped;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        failures.push(compactFetchFailureLabel(base, path, msg));
      }
    }
  }
  if (failures.length) {
    throw new Error(
      `부동산 목록 API 전 경로 실패 (${failures.length}회 시도). ` +
        failures.join(' · ') +
        ' — Node에 최신 server/index.mjs 배포·재시작, Nginx에서 위 경로가 Node로 프록시되는지 확인하세요. `VITE_ADMIN_API_BASE_URL`이 API와 다른 호스트를 가리키면 `location.origin`으로도 자동 재시도합니다.',
    );
  }
  return [];
}

/** PC 관리자 — 부동산 등록 건을 목록에서 숨김(soft-delete, 모바일 DB 유지) */
export async function hideRealEstateListingFromAdmin(
  listingId: string,
  signal?: AbortSignal,
): Promise<void> {
  const id = String(listingId || '').trim();
  if (!id) throw new Error('listing id가 비어 있습니다.');
  await deleteAdminJob(id, signal);
}

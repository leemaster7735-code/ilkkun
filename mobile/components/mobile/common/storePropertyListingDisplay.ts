import { formatCurrency } from '../utils/formatter';
import { resolveBackendMediaUrl } from '../../../services/api/mediaUrl';
import { isGuinListingPlaceholderImage } from '../../../services/guin/guinRegistrantListingImage';
import {
  registrantCompanyMemberNoRaw,
  registrantMemberNoRaw,
} from '../utils/listingAuthorDisplay';
import { formatCompanyMemberNoForDisplay } from '../../../services/listing/listingRegistrationMeta';
import { formatPersonalMemberNoDisplay } from '../../../services/profile/memberProfileStore';
import { formatGujikListingAddressSidoSigungu } from '../../../services/gujik/gujikListingAddresses';
import { formatGuinListingAddressSidoSigungu } from '../../../services/guin/guinListingAddresses';
import { resolveStorePropertyListingMapAddress } from '../../../services/listing/storePropertyListingAddress';

function pickStoreField(item: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const v = item[key];
    if (v == null) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return '';
}

function pickStoreListingUserPhotoField(item: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const v = item[key];
    if (v == null) continue;
    const s = String(v).trim();
    if (!s || isGuinListingPlaceholderImage(s)) continue;
    return s;
  }
  return '';
}

/** 부동산·점포임대 — 등록 시 업로드한 대표매장사진만 (프로필 listingImage/sellerStorePhoto 제외) */
export function resolveStorePropertyListingImage(item: Record<string, unknown>): string {
  const listingImage = pickStoreField(item, 'listingImage', 'listing_image');
  const sellerStorePhoto = pickStoreField(item, 'sellerStorePhoto', 'seller_store_photo');
  const storeMainPhoto = pickStoreListingUserPhotoField(
    item,
    'storeMainPhoto',
    'store_main_photo',
  );
  const image = pickStoreListingUserPhotoField(item, 'image');

  const profileSignupDupes = new Set(
    [listingImage, sellerStorePhoto].filter((v) => Boolean(v && String(v).trim())),
  );

  // 레거시: corp create 가 storeMainPhoto 를 가입 매장사진으로 덮은 경우 image 가 실제 등록 사진
  if (
    storeMainPhoto &&
    image &&
    image !== storeMainPhoto &&
    profileSignupDupes.has(storeMainPhoto)
  ) {
    return resolveBackendMediaUrl(image) || image;
  }

  // 목록 API 가 base64 storeMainPhoto 를 비운 경우 image(동일 업로드) 우선
  if (!storeMainPhoto && image && !profileSignupDupes.has(image)) {
    return resolveBackendMediaUrl(image) || image;
  }

  const raw = storeMainPhoto || image;
  if (!raw) return '';
  return resolveBackendMediaUrl(raw) || raw;
}

export function formatPropertyListingDateLabel(iso: unknown): string {
  const s = String(iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '-';
  try {
    return new Date(`${s}T12:00:00`).toLocaleDateString('ko-KR');
  } catch {
    return s;
  }
}

export function getPropertyListingStartIso(item: Record<string, unknown>): string | null {
  const s = item.adStartDate;
  if (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const createdAt = item.createdAt;
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const d = new Date(createdAt);
    if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
  }
  return null;
}

export function getPropertyListingEndIso(item: Record<string, unknown>): string | null {
  const e = item.adEndDate;
  if (typeof e === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e)) return e;
  return null;
}

export function resolvePropertyMemberNoDisplay(item: Record<string, unknown>): string {
  return resolveStoreListingMemberNoDisplay(item);
}

export function resolveStoreListingMemberKind(item: Record<string, unknown>): 'personal' | 'company' {
  const acct = String(item.authorAccountType || '').toUpperCase();
  if (acct.includes('EMPLOY') || acct.includes('BUSINESS') || acct.includes('CORP')) {
    return 'company';
  }
  if (item.sellerStoreName || item.storeName || item.businessName) return 'company';
  return 'personal';
}

export function resolveStoreListingMemberNoDisplay(item: Record<string, unknown>): string {
  const kind = resolveStoreListingMemberKind(item);
  const raw =
    registrantCompanyMemberNoRaw(item) ??
    registrantMemberNoRaw(item) ??
    item.sellerMemberNo ??
    item.memberNo ??
    item.authorUserId;
  const s = String(raw ?? '').trim();
  if (!s) return '—';
  return kind === 'company'
    ? formatCompanyMemberNoForDisplay(s)
    : formatPersonalMemberNoDisplay(s);
}

export function resolveStoreListingReceiptNo(item: Record<string, unknown>): string {
  return String(
    item.listingReceiptNo ??
      item.listing_receipt_no ??
      item.receiptNo ??
      item.receipt_no ??
      '',
  ).trim();
}

/** 목록·상세 하단 — 시·군·구까지만 (예: 서울시 강북구) */
export function formatStoreListingAddressSidoSigungu(item: Record<string, unknown>): string {
  const fromWork = formatGuinListingAddressSidoSigungu(item);
  if (fromWork) return fromWork;
  const full = formatGujikListingAddressSidoSigungu({ address: item.address });
  if (full) return full;
  const summary = formatGujikListingAddressSidoSigungu({
    address: item.addressListSummary,
  });
  if (summary) return summary;
  const registrant = formatGujikListingAddressSidoSigungu({
    address: item.registrantSignupAddress,
  });
  return registrant || '';
}

export { resolveStorePropertyListingMapAddress };

function fmtMoney(v: unknown): string {
  const raw = String(v ?? '').trim();
  if (!raw || raw === '협의') return raw === '협의' ? '협의' : '-';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return formatCurrency(digits);
}

export type PropertyListingMetaRow = { label: string; value: string; highlight?: boolean };

export function buildStorePropertyListingMetaRows(
  item: Record<string, unknown>,
): PropertyListingMetaRow[] {
  const rows: PropertyListingMetaRow[] = [];
  const contract = String(item.storeContractType || item.storeLeaseType || '').trim();
  if (contract) rows.push({ label: '계약유형', value: contract });

  const start = formatPropertyListingDateLabel(getPropertyListingStartIso(item));
  const end = formatPropertyListingDateLabel(getPropertyListingEndIso(item));
  rows.push({ label: '접수·마감', value: `${start} · ${end}` });

  if (contract === '매매') {
    if (String(item.storeLoanAmount || '').trim()) {
      rows.push({ label: '대출금', value: fmtMoney(item.storeLoanAmount) });
    }
    if (String(item.storeSaleAmount || '').trim()) {
      rows.push({ label: '매매가', value: fmtMoney(item.storeSaleAmount), highlight: true });
    }
  }
  if (contract === '전세') {
    if (String(item.storeJeonseDeposit || '').trim()) {
      rows.push({ label: '전세금', value: fmtMoney(item.storeJeonseDeposit), highlight: true });
    }
  }
  if (contract === '월세') {
    if (String(item.storeDeposit || '').trim()) {
      rows.push({ label: '보증금', value: fmtMoney(item.storeDeposit) });
    }
    if (String(item.storeMonthlyRent || '').trim()) {
      rows.push({ label: '월세', value: fmtMoney(item.storeMonthlyRent), highlight: true });
    }
  }
  const keyMoney = item.storeKeyMoneyNegotiable ? '협의' : item.storeKeyMoney;
  if (String(keyMoney || '').trim()) {
    rows.push({ label: '권리금', value: fmtMoney(keyMoney) });
  }
  if (String(item.storeManagementFee || '').trim()) {
    rows.push({ label: '관리비', value: fmtMoney(item.storeManagementFee) });
  }

  const pyeong = String(item.storeAreaPyeong || '').trim();
  const m2 = String(item.storeAreaM2 || '').trim();
  if (pyeong || m2) {
    rows.push({
      label: '면적',
      value: [pyeong ? `${pyeong}평` : '', m2 ? `${m2}㎡` : ''].filter(Boolean).join(' · '),
    });
  }
  const gas = pickStoreField(item, 'storeGasType', 'store_gas_type', 'fuelType', 'fuel_type');
  if (gas) rows.push({ label: '가스', value: gas });

  const msg = pickStoreField(item, 'storeDeliveryNote', 'store_delivery_note', 'message', 'comment');
  if (msg) {
    rows.push({ label: '설명', value: msg.length > 48 ? `${msg.slice(0, 48)}…` : msg });
  }

  return rows;
}

export function shortenPropertyAddress(address: unknown): string {
  return formatStoreListingAddressSidoSigungu({ address });
}

function fmtStoreMoney(v: unknown): string {
  const raw = String(v ?? '').trim();
  if (!raw || raw === '협의') return raw === '협의' ? '협의' : '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return formatCurrency(digits);
}

/** SubPageView / StoreListingCard — 계약유형별 금액 칩 */
export function buildStoreListingContractAmounts(
  item: Record<string, unknown>,
): Array<{ label: string; value: string }> {
  const contractType = String(item.storeContractType || item.storeLeaseType || '').trim();
  const fmt = fmtStoreMoney;
  const out: Array<{ label: string; value: string }> = [];
  const push = (label: string, v: unknown) => {
    const s = fmt(v);
    if (s) out.push({ label, value: s });
  };
  if (contractType === '매매') {
    push('대출', item.storeLoanAmount);
    push('매매', item.storeSaleAmount);
  } else if (contractType === '전세') {
    push('월관리비', item.storeManagementFee);
    push('권리금', item.storeKeyMoneyNegotiable ? '협의' : item.storeKeyMoney);
    push('전세', item.storeJeonseDeposit || item.storeDeposit);
  } else if (contractType === '월세') {
    push('월관리비', item.storeManagementFee);
    push('권리금', item.storeKeyMoneyNegotiable ? '협의' : item.storeKeyMoney);
    push('보증금', item.storeDeposit);
    push('월세', item.storeMonthlyRent);
  } else {
    push('매매', item.storeSaleAmount);
    push('권리금', item.storeKeyMoneyNegotiable ? '협의' : item.storeKeyMoney);
    push('전세', item.storeJeonseDeposit);
    push('보증금', item.storeDeposit);
    push('월세', item.storeMonthlyRent);
  }
  return out;
}

/** StoreListingCard(분리 전 amber 카드)용 row 보강 */
/** 목록·상세 — 등록 제목(상호명과 별도) */
export function resolveStoreListingTitle(item: Record<string, unknown>): string {
  return pickStoreField(item, 'storeListingTitle', 'store_listing_title', 'title');
}

/** 목록·상세 — 등록자 상호·성명 */
export function resolveStoreListingSellerName(item: Record<string, unknown>): string {
  return String(
    item.sellerStoreName || item.storeName || item.businessName || item.name || '',
  ).trim();
}

/** 금액 칩 — 2열×N행 그리드용 */
export function chunkStoreListingAmountRows(
  amounts: Array<{ label: string; value: string }>,
  cols = 2,
): Array<Array<{ label: string; value: string }>> {
  const rows: Array<Array<{ label: string; value: string }>> = [];
  for (let i = 0; i < amounts.length; i += cols) {
    rows.push(amounts.slice(i, i + cols));
  }
  return rows;
}

export function enrichItemForStoreListingCard(item: Record<string, unknown>): Record<string, unknown> {
  return {
    ...item,
    storeListingTitle: resolveStoreListingTitle(item),
    sellerDisplayName: resolveStoreListingSellerName(item),
    storeFuelType:
      pickStoreField(item, 'storeFuelType', 'store_fuel_type', 'storeGasType', 'store_gas_type', 'fuelType', 'fuel_type') ||
      undefined,
    storeGasType:
      pickStoreField(item, 'storeGasType', 'store_gas_type', 'fuelType', 'fuel_type') || undefined,
    storeDeliveryNote:
      pickStoreField(item, 'storeDeliveryNote', 'store_delivery_note', 'message', 'comment') || undefined,
    storeAreaPyeong: item.storeAreaPyeong ?? item.storeAreaM2,
    contractAmounts: item.contractAmounts ?? buildStoreListingContractAmounts(item),
    memberNoDisplay: resolveStoreListingMemberNoDisplay(item),
    memberNoKind: resolveStoreListingMemberKind(item),
    listingReceiptNoDisplay: resolveStoreListingReceiptNo(item),
    addressShort: formatStoreListingAddressSidoSigungu(item),
  };
}

export type StorePropertyFormSnapshot = {
  storeListingTitle: string;
  storeContractType: '매매' | '전세' | '월세';
  storeAreaM2: string;
  storeAreaPyeong: string;
  storeGasType: string;
  storeKeyMoney: string;
  storeKeyMoneyNegotiable: boolean;
  storeSaleAmount: string;
  storeLoanAmount: string;
  storeManagementFee: string;
  storeJeonseDeposit: string;
  storeDeposit: string;
  storeMonthlyRent: string;
  storeMainPhoto: string;
  storeExtraPhotos: string[];
  storeExtraPhotoNotes: string[];
  storeDeliveryNote: string;
  isUrgent: boolean;
  adStartDate: string;
  adEndDate: string;
};

/** 부동산·점포임대 수정/상세 — API 행 → 폼 필드 */
export function readStorePropertyFieldsFromRow(
  d: Record<string, unknown>,
): StorePropertyFormSnapshot {
  let storeContractType: '매매' | '전세' | '월세' = '전세';
  if (d.storeContractType === '매매' || d.storeLeaseType === '매매') storeContractType = '매매';
  else if (d.storeContractType === '월세' || d.storeLeaseType === '월세') storeContractType = '월세';

  let storeAreaM2 = '';
  let storeAreaPyeong = '';
  if (d.storeAreaM2 != null) {
    storeAreaM2 = String(d.storeAreaM2);
    const m2 = parseFloat(storeAreaM2);
    if (!isNaN(m2)) storeAreaPyeong = (m2 / 3.3058).toFixed(1);
  }
  if (d.storeAreaPyeong != null && !storeAreaPyeong) {
    storeAreaPyeong = String(d.storeAreaPyeong);
  }

  let storeGasType = '';
  const gasRaw = pickStoreField(d, 'storeGasType', 'store_gas_type', 'fuelType', 'fuel_type');
  if (gasRaw === 'LPG') storeGasType = 'LPG';
  else if (gasRaw === '없음') storeGasType = '없음';

  const baseExtra = ['', '', '', '', ''];
  if (Array.isArray(d.storeExtraPhotos)) {
    const ex = d.storeExtraPhotos as string[];
    for (let i = 0; i < 5 && i < ex.length; i++) {
      if (ex[i]) baseExtra[i] = ex[i];
    }
  }
  const noteBase = ['', '', '', '', ''];
  if (Array.isArray(d.storeExtraPhotoNotes)) {
    const notes = (d.storeExtraPhotoNotes as unknown[]).slice(0, 5).map((v) => String(v || '').slice(0, 100));
    for (let i = 0; i < 5 && i < notes.length; i++) noteBase[i] = notes[i];
  }

  return {
    storeListingTitle: pickStoreField(d, 'storeListingTitle', 'store_listing_title', 'title').slice(0, 50),
    storeContractType,
    storeAreaM2,
    storeAreaPyeong,
    storeGasType,
    storeKeyMoney: d.storeKeyMoney != null ? String(d.storeKeyMoney) : '',
    storeKeyMoneyNegotiable: !!d.storeKeyMoneyNegotiable,
    storeSaleAmount: d.storeSaleAmount != null ? String(d.storeSaleAmount) : '',
    storeLoanAmount: d.storeLoanAmount != null ? String(d.storeLoanAmount) : '',
    storeManagementFee: d.storeManagementFee != null ? String(d.storeManagementFee) : '',
    storeJeonseDeposit: d.storeJeonseDeposit != null ? String(d.storeJeonseDeposit) : '',
    storeDeposit: d.storeDeposit != null ? String(d.storeDeposit) : '',
    storeMonthlyRent: d.storeMonthlyRent != null ? String(d.storeMonthlyRent) : '',
    storeMainPhoto: pickStoreField(
      d,
      'storeMainPhoto',
      'store_main_photo',
      'listingImage',
      'listing_image',
      'image',
    ),
    storeExtraPhotos: baseExtra,
    storeExtraPhotoNotes: noteBase,
    storeDeliveryNote: pickStoreField(d, 'storeDeliveryNote', 'store_delivery_note', 'message', 'comment').slice(0, 100),
    isUrgent: !!d.isUrgent,
    adStartDate: typeof d.adStartDate === 'string' ? d.adStartDate : '',
    adEndDate: typeof d.adEndDate === 'string' ? d.adEndDate : '',
  };
}

import {
  ensureKoreanAdminPrefix,
  spaceGluedKoreanLotNumbers,
} from '../../../services/map/geocodeNormalize';

export type AddressSearchResult = {
  /** 도로명·지번 본문(시·군·구 포함 권장) */
  address: string;
  /**
   * 지오코딩 전용 풀주소 — sido/sigungu 가 보장된 라인.
   * 지도 핀·거리 계산은 이 값을 우선 사용하세요.
   */
  geocodeAddress?: string;
  /** 괄호 안 동·건물명 등 — 상세 주소 입력란에 합칠 값 */
  addressDetailExtra?: string;
  /** 5자리 새우편번호 (다음 우편번호 API zonecode) */
  zonecode?: string;
  /**
   * @deprecated 다음 우편번호 API는 WGS84 좌표를 주지 않습니다.
   * 하위 호환용으로만 남겨 두며, 신규 코드는 geocodeAddress 로 지오코딩하세요.
   */
  lat?: number;
  lng?: number;
  /** 다음 우편번호 oncomplete `sido` — 지역 통계용 */
  sido?: string;
  /** 다음 우편번호 `sigungu` */
  sigungu?: string;
};

/**
 * 다음(카카오) 우편번호 oncomplete → 등록폼 페이로드.
 *
 * 근본 이슈:
 * - Postcode API 는 lat/lng(x/y) 를 **제공하지 않음**
 * - 짧은 지번만으로 네이버 지오코딩하면 같은 동의 옆 필지(예: 미아동42-74 → 197-1)로 오탐
 * - 따라서 sido+sigungu 가 포함된 풀주소를 address/geocodeAddress 로 내려줍니다.
 */
export function buildAddressSearchPayload(data: any): AddressSearchResult {
  const road = String(data?.roadAddress || data?.autoRoadAddress || '').trim();
  const jibun = String(data?.jibunAddress || data?.autoJibunAddress || '').trim();
  const fallback = String(data?.address || '').trim();

  const isRoad = data?.userSelectedType === 'R' || data?.addressType === 'R';
  const rawSelected = isRoad ? road || jibun || fallback : jibun || road || fallback;

  const sido = String(data?.sido || '').trim();
  const sigungu = String(data?.sigungu || '').trim();

  const address = ensureKoreanAdminPrefix(spaceGluedKoreanLotNumbers(rawSelected), sido, sigungu);

  /** 지오코딩은 도로명(있을 때) 또는 지번 풀주소 — 항상 행정구역 접두 보장 */
  const geocodeRaw = isRoad ? road || jibun || address : jibun || road || address;
  const geocodeAddress = ensureKoreanAdminPrefix(
    spaceGluedKoreanLotNumbers(geocodeRaw || address),
    sido,
    sigungu,
  );

  const zonecode =
    data?.zonecode != null && String(data.zonecode).trim() !== ''
      ? String(data.zonecode).trim()
      : undefined;

  return {
    address,
    geocodeAddress: geocodeAddress || address,
    ...(zonecode ? { zonecode } : {}),
    ...(sido ? { sido } : {}),
    ...(sigungu ? { sigungu } : {}),
  };
}

/** DB road 필드·지오코딩용 — `[12345]` 접두·본문 내 우편번호 괄호 제거 */
export function stripZonecodePrefixFromRoad(road: string): string {
  return String(road || '')
    .replace(/^\[\d{4,5}\]\s*/, '')
    .replace(/\[\d{5}\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** @deprecated UI 도로명란은 stripZonecodePrefixFromRoad(road) 만 사용 — 우편번호는 별도 1줄 칩 */
export function formatAddressRoadDisplay(zonecode: string | undefined, road: string): string {
  return stripZonecodePrefixFromRoad(road);
}

/** 주소 검색 oncomplete → 등록 폼 state (zonecode·road·geocodeAddress 분리) */
export function parseAddressSearchForRegister(result: AddressSearchResult): {
  zonecode: string;
  road: string;
  geocodeAddress: string;
} {
  return {
    zonecode: String(result.zonecode || '').trim(),
    road: stripZonecodePrefixFromRoad(String(result.address || '')),
    geocodeAddress: String(result.geocodeAddress || result.address || '').trim(),
  };
}

/** 상세 주소란 — Daum Postcode addressDetailExtra 병합 */
export function mergeAddressDetailExtra(prev: string, extra?: string): string {
  const e = String(extra || '').trim();
  if (!e) return prev;
  const t = prev.trim();
  if (t.includes(e)) return prev;
  return t ? `${t} ${e}` : e;
}

/** Submit 직전 DB 저장용 — zonecode·road·detail 정규화 */
export function normalizeRegisterAddressPayload(fields: {
  zonecode?: string;
  road?: string;
  detail?: string;
}): { zonecode: string; road: string; detail: string } {
  return {
    zonecode: String(fields.zonecode || '').trim(),
    road: stripZonecodePrefixFromRoad(String(fields.road || '').trim()),
    detail: String(fields.detail || '').trim(),
  };
}

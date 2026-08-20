import type { RealEstateAdminListing } from '../data/mockRealEstateListings';

/** 목록 가로 스트립·모바일 상세 상단에 쓰는 요약 값 (API/모바일 스냅샷 또는 파생) */
export function getRegistrantSummaryLine(u: RealEstateAdminListing['registrant']): string {
  const trade = (u.tradeName || u.business?.name || '').trim();
  const name = (u.name || '').trim();
  const who = trade ? `${trade} (${name})` : name || '—';
  const phone = (u.phone || '').trim();
  return phone ? `${who} · ${phone}` : who;
}

export function getListingStripFields(row: RealEstateAdminListing): {
  fuelType: string;
  areaLabel: string;
  contractSummary: string;
} {
  const p = row.posting;
  const fuelType = (row.fuelType ?? row.storeGasType ?? '').trim() || '—';
  const areaLabel =
    (row.areaLabel ?? '').trim() ||
    (() => {
      const m2 = row.storeAreaM2 != null ? String(row.storeAreaM2).trim() : '';
      const py = row.storeAreaPyeong != null ? String(row.storeAreaPyeong).trim() : '';
      if (m2 && py) return `${m2}㎡ (약 ${py}평)`;
      if (m2) return `${m2}㎡`;
      if (py) return `약 ${py}평`;
      return '';
    })() ||
    '—';
  const contractSummary =
    (row.contractSummary ?? '').trim() ||
    (row.storeContractType ?? row.storeLeaseType ?? '').trim() ||
    [p.period, p.employmentType].filter(Boolean).join(' · ') ||
    '—';
  return { fuelType, areaLabel, contractSummary };
}

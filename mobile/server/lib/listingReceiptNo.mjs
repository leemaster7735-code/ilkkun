/** 목록 신규 등록 — 접수번호 (클라이언트 listingRegistrationMeta 와 동일 규칙) */
const RECEIPT_SUFFIX_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateListingReceiptNo(at = new Date()) {
  const d = at instanceof Date ? at : new Date(at);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const prefix = `${y}${m}${day}`;
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += RECEIPT_SUFFIX_ALPHABET[Math.floor(Math.random() * RECEIPT_SUFFIX_ALPHABET.length)];
  }
  return `${prefix}-${suffix}`;
}

/**
 * 원글에 접수번호가 없으면 생성해 붙임(목록·상세 표시 + DB 백필용).
 * @returns {{ row: Record<string, unknown>; changed: boolean }}
 */
export function withGeneratedListingReceiptNo(row) {
  if (!row || typeof row !== 'object' || row.isMatchHistory === true) {
    return { row, changed: false };
  }
  const existing = String(row.listingReceiptNo || row.listing_receipt_no || '').trim();
  if (existing) return { row, changed: false };

  const receivedAt =
    row.listingReceivedAt != null && Number.isFinite(Number(row.listingReceivedAt))
      ? Number(row.listingReceivedAt)
      : Date.parse(String(row.createdAt || row.date || '')) || Date.now();

  return {
    row: {
      ...row,
      listingReceiptNo: generateListingReceiptNo(new Date(receivedAt)),
      listingReceivedAt: row.listingReceivedAt ?? receivedAt,
    },
    changed: true,
  };
}

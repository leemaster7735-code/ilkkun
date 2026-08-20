import React from 'react';

const LISTING_META_BASE =
  'font-mono text-[10px] font-bold tabular-nums leading-snug';

/** 회원번호(개인·기업) */
const LISTING_MEMBER_NO_CLASS = `${LISTING_META_BASE} text-cyan-300`;

/** 접수번호 — 회원번호와 구분 */
const LISTING_RECEIPT_NO_CLASS = `${LISTING_META_BASE} text-amber-300`;

/** 라벨 + 번호 — 첫 하이픈 뒤에서 2줄 (접수번호·회원번호 공통) */
function ListingIdTwoLines({
  label,
  value,
  className,
}: {
  label: string;
  value: string | null | undefined;
  className: string;
}) {
  const raw = String(value || '').trim() || '—';
  const dash = raw.indexOf('-');
  if (dash > 0 && dash < raw.length - 1) {
    return (
      <p className={className}>
        <span className="block">
          {label} {raw.slice(0, dash + 1)}
        </span>
        <span className="block">{raw.slice(dash + 1)}</span>
      </p>
    );
  }
  return (
    <p className={className}>
      <span className="block">{label}</span>
      <span className="block break-all">{raw}</span>
    </p>
  );
}

/** 접수번호 — 회원번호와 다른 색(amber), 동일 서체·2줄 */
export function ListingReceiptNoLines({
  receiptNo,
  className = LISTING_RECEIPT_NO_CLASS,
}: {
  receiptNo: string | null | undefined;
  className?: string;
}) {
  return <ListingIdTwoLines label="접수번호" value={receiptNo} className={className} />;
}

/** 개인회원 / 기업회원 번호 — 접수번호와 다른 색(cyan), 동일 서체·2줄 */
export function ListingMemberNoLines({
  kind,
  memberNo,
  className = LISTING_MEMBER_NO_CLASS,
}: {
  kind: 'personal' | 'company';
  memberNo: string | null | undefined;
  className?: string;
}) {
  return (
    <ListingIdTwoLines
      label={kind === 'company' ? '기업회원' : '개인회원'}
      value={memberNo}
      className={className}
    />
  );
}

/**
 * 진행내역(상품경매)에 쓰이던 데모 id 접두사·구 샘플 id 판별만 유지합니다.
 * 데모 행 생성(build*) 및 isDevAuction* 판별은 제거되었습니다.
 */
export const DEMO_AUCTION_PREFIX = '__dev_auction_';

export const LEGACY_SAMPLE_AUCTION_PREFIX = '__sample_auction_';

export function isLegacySampleAuctionRowId(id: unknown): boolean {
    return String(id ?? '').startsWith(LEGACY_SAMPLE_AUCTION_PREFIX);
}

/** 모크 저장소·목록에서 제거할 데모/구 샘플 행 */
export function isDevOrLegacyAuctionSampleRow(row: unknown): boolean {
    const r = row as Record<string, unknown> | null | undefined;
    const id = String(r?.id ?? '');
    const origin = String(r?.matchOriginId ?? '');
    return (
        id.startsWith(DEMO_AUCTION_PREFIX) ||
        origin.startsWith(DEMO_AUCTION_PREFIX) ||
        isLegacySampleAuctionRowId(id) ||
        isLegacySampleAuctionRowId(origin)
    );
}

/**
 * 메뉴 고정 글 저장 매퍼.
 * pageLabel·extraFields 를 주입하고, JSON 필드로 다른 메뉴 스키마를 고르지 않는다.
 */

export type MenuWriteMapperOpts = {
  pageLabel: string;
  categoryFallback?: string;
  forceType?: 'posting' | 'seeker';
  extraFields?: (data: Record<string, unknown>) => Record<string, unknown>;
  resolveStatus?: (data: Record<string, unknown>) => string | null | undefined;
};

function stripLocalUpdatedAt(data: Record<string, unknown>): void {
  if ('_localUpdatedAt' in data) {
    try {
      delete data._localUpdatedAt;
    } catch {
      /* ignore */
    }
  }
}

export function createMenuWriteMapper(opts: MenuWriteMapperOpts) {
  function mapFrontendToBackend(data: object | null | undefined): Record<string, unknown> {
    const src = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    stripLocalUpdatedAt(src);
    const name = String(src.name ?? src.title ?? '').trim();
    const resolved = opts.resolveStatus?.(src);
    const statusOut =
      resolved != null && String(resolved).trim()
        ? String(resolved).trim()
        : String(src.status ?? '').trim() || '대기중';
    const extras = typeof opts.extraFields === 'function' ? opts.extraFields(src) : {};
    const typeOut =
      opts.forceType === 'seeker' || src.type === 'seeker' || src.type === '구직'
        ? 'seeker'
        : opts.forceType === 'posting'
          ? 'posting'
          : src.type === 'seeker' || src.type === '구직'
            ? 'seeker'
            : 'posting';
    return {
      ...(src.id != null && String(src.id).trim() ? { id: String(src.id).trim() } : {}),
      type: typeOut,
      userId: src.userId,
      name,
      title: src.title || name || '',
      category: src.category || opts.categoryFallback || '기타',
      address: src.address || '',
      payType: src.payType || '',
      payAmount: src.payAmount || '',
      status: statusOut,
      age: src.age,
      memberNo: src.memberNo,
      authorMemberNo: src.authorMemberNo,
      rating: src.rating,
      latitude: src.latitude,
      longitude: src.longitude,
      message: src.message,
      comment: src.comment,
      image: src.image,
      isUrgent: src.isUrgent,
      matchRequesterName: src.matchRequesterName,
      matchRequesterUserId: src.matchRequesterUserId,
      matchRequesterRole: src.matchRequesterRole,
      matchRequesterPhotoUrl: src.matchRequesterPhotoUrl,
      matchOriginAuthorUserId: src.matchOriginAuthorUserId,
      matchOriginAuthorName: src.matchOriginAuthorName,
      matchOriginAuthorMemberNo: src.matchOriginAuthorMemberNo,
      matchOriginAuthorAccountType: src.matchOriginAuthorAccountType,
      authorUserId: src.authorUserId,
      authorAccountType: src.authorAccountType,
      page: src.page || src.matchSourcePage || opts.pageLabel,
      matchSourcePage: src.matchSourcePage || src.page || opts.pageLabel,
      matchWindowExpiresAt: src.matchWindowExpiresAt,
      matchedAt: src.matchedAt,
      matchedPartner: src.matchedPartner,
      isMatching: src.isMatching,
      matchOwnerWorkAt: src.matchOwnerWorkAt,
      matchRequesterWorkAt: src.matchRequesterWorkAt,
      matchRegistrantAckAt: src.matchRegistrantAckAt,
      matchCompletedAt: src.matchCompletedAt,
      ownerFinalOk: src.ownerFinalOk,
      requesterFinalOk: src.requesterFinalOk,
      agreedWorkAt: src.agreedWorkAt,
      ownerAttendanceOk: src.ownerAttendanceOk,
      requesterAttendanceOk: src.requesterAttendanceOk,
      isMatchHistory: src.isMatchHistory,
      matchOriginId: src.matchOriginId,
      feeChargeId: src.feeChargeId,
      matchFeeChargeId: src.matchFeeChargeId,
      createdAt: src.createdAt,
      listingReceiptNo: src.listingReceiptNo,
      listingReceivedAt: src.listingReceivedAt,
      registrantSignupAddress: src.registrantSignupAddress,
      ...extras,
    };
  }

  return { mapFrontendToBackend };
}

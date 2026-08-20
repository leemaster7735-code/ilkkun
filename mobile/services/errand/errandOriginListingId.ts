/**
 * 심부름 원글 ID — AI 자동배차·매칭 신청·진행 탭 중복 제외가 동일 키를 쓰도록 한다.
 */
export function getErrandOriginListingId(
  job: Record<string, unknown> | null | undefined,
): string {
  if (!job) return '';
  return String(
    job.id ??
      job.jobId ??
      job.listingId ??
      job.originId ??
      job.matchOriginId ??
      job.no ??
      job.postId ??
      job._id ??
      '',
  ).trim();
}

/** 지도 실시간 동선 키 — MH 행은 matchOriginId(원글) 를 쓴다 */
export function getErrandMapRouteListingId(
  job: Record<string, unknown> | null | undefined,
  origin?: Record<string, unknown> | null,
): string {
  const fromMatch = String(
    job?.matchOriginId ?? job?.originId ?? job?.listingId ?? '',
  ).trim();
  if (fromMatch) return fromMatch;
  const fromOrigin = origin ? getErrandOriginListingId(origin) : '';
  if (fromOrigin) return fromOrigin;
  return getErrandOriginListingId(job);
}

/** 원글·MH 행이 같은 origin 을 가리키는지(별칭 id 포함) */
export function errandOriginListingIdsMatch(
  a: string,
  b: string,
  originRow?: Record<string, unknown> | null,
): boolean {
  const left = String(a || '').trim();
  const right = String(b || '').trim();
  if (!left || !right) return false;
  if (left === right) return true;
  if (originRow) {
    const canonical = getErrandOriginListingId(originRow);
    if (canonical && (canonical === left || canonical === right)) return true;
  }
  return false;
}

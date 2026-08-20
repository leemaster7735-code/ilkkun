/** 심부름 목록·채팅 소유 글 id */
import { errandRepo } from './errandRepoAccess';

export async function fetchErrandOwnedListingIds(authUserId: string): Promise<string[]> {
  const uid = String(authUserId || '').trim();
  if (!uid) return [];
  try {
    const data = await errandRepo.getErrandList();
    return (Array.isArray(data) ? data : [])
      .filter(
        (p) =>
          String(
            (p as { authorUserId?: string; userId?: string }).authorUserId ||
              (p as { userId?: string }).userId ||
              '',
          ).trim() === uid,
      )
      .map((p) => String((p as { id?: string }).id || ''))
      .filter(Boolean);
  } catch {
    return [];
  }
}

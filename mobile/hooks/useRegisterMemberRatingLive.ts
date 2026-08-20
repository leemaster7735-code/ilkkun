import { useEffect, type Dispatch, type SetStateAction } from 'react';

function parseRegisterModalRatingLoose(v: unknown): number | undefined {
  if (v == null || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v).trim());
  if (!Number.isFinite(n) || n < 0 || n > 5.01) return undefined;
  return Math.round(n * 10) / 10;
}

/** 등록 모달 열림 중 GET /users/me 로 평점 갱신 — 가시성·열림 시 1회만 (주기 폴링 없음) */
export function useRegisterMemberRatingLive(
  isOpen: boolean,
  fetchMyInfo: () => Promise<{ rating?: number; averageRating?: number } | null | undefined>,
  setMyInfo: Dispatch<SetStateAction<Record<string, unknown> | null>>,
): void {
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const apply = (info: { rating?: number; averageRating?: number } | null | undefined) => {
      const next =
        parseRegisterModalRatingLoose(info?.rating) ??
        parseRegisterModalRatingLoose(info?.averageRating);
      setMyInfo((prev) => {
        if (!prev) return prev;
        if (prev.rating === next) return prev;
        return { ...prev, rating: next };
      });
    };

    const tick = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const info = await fetchMyInfo();
        if (!cancelled) apply(info);
      } catch {
        /* 오프라인·401 — 기존 myInfo 유지 */
      }
    };

    void tick();
    const onVis = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isOpen, fetchMyInfo, setMyInfo]);
}

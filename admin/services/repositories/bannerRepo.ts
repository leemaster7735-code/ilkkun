/**
 * 로컬 캐시(localStorage). 정본은 Node API + PostgreSQL `mobile_ads` 입니다.
 * `fetchMobileBannersMerged` 성공 시 서버 목록으로 덮어씁니다. 빈 캐시는 시드 없이 `[]` 입니다.
 */
import { Banner } from '../../types';
import { ensureAllBannersManagementNos } from '../banners/bannerManagementNo';

const STORAGE_KEY = 'ilkkun_banners_v1';

export const bannerRepo = {
    getAll: (): Banner[] => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (!stored) return [];
            const parsed = JSON.parse(stored) as Banner[];
            const sorted = parsed.sort((a, b) => (a.order || 0) - (b.order || 0));
            const withNos = ensureAllBannersManagementNos(sorted);
            const changed = withNos.some((b, i) => b.managementNo !== sorted[i]?.managementNo);
            if (changed) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(withNos));
            }
            return withNos;
        } catch (e) {
            console.error("Failed to load banners", e);
            return [];
        }
    },

    getByPosition: (position: 'top' | 'bottom'): Banner[] => {
        const all = bannerRepo.getAll();
        return all.filter(b => b.position === position).sort((a, b) => (a.order || 0) - (b.order || 0));
    },

    saveAll: (banners: Banner[]) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(banners));
            window.dispatchEvent(new Event('banner-update'));
        } catch (e) {
            console.error("Failed to save banners", e);
        }
    },

    reset: () => {
        localStorage.removeItem(STORAGE_KEY);
        return [] as Banner[];
    },
};

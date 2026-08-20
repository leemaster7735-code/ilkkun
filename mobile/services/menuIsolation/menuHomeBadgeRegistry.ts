/**
 * 홈 대시보드 타일 배지 — 메뉴 자기 등록 레지스트리.
 */
export type HomeMenuCountViewer = {
  userName?: string;
  authUserId?: string;
};

export type MenuHomeBadgeProvider = {
  menuId: string;
  /** 대시보드 그리드 라벨 (예: 구인) */
  menuLabel: string;
  count: (viewer: HomeMenuCountViewer) => number | Promise<number>;
};

const providers: MenuHomeBadgeProvider[] = [];

export function registerMenuHomeBadgeProvider(provider: MenuHomeBadgeProvider): void {
  const id = String(provider.menuId || '').trim();
  const label = String(provider.menuLabel || '').trim();
  if (!id || !label) return;
  if (providers.some((p) => p.menuId === id)) return;
  providers.push(provider);
}

export function getRegisteredMenuHomeBadgeProviders(): readonly MenuHomeBadgeProvider[] {
  return providers;
}

export async function getMobileHomeBadgeCounts(
  viewer: HomeMenuCountViewer,
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!viewer.authUserId && !viewer.userName) return out;
  for (const provider of providers) {
    const raw = await provider.count(viewer);
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) out[provider.menuLabel] = n;
  }
  return out;
}

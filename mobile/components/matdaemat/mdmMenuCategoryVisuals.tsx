/**
 * 맛대맛 메뉴판 — 카테고리별 아이콘·글로우 색
 */
import type { LucideIcon } from 'lucide-react';
import {
  Coffee,
  CupSoda,
  Fish,
  Flame,
  Pizza,
  Sandwich,
  Soup,
  UtensilsCrossed,
  Wine,
  type LucideProps,
} from 'lucide-react';
import type { MdmMenuCategory } from '../../services/matdaemat/mdmMenuCategories';

export type MdmMenuCategoryVisual = {
  Icon: LucideIcon;
  /** 보조 이모지(아이콘 위 작은 악센트) */
  emoji: string;
  glow: string;
  ring: string;
  label: string;
};

export const MDM_MENU_CATEGORY_VISUALS: Record<MdmMenuCategory, MdmMenuCategoryVisual> = {
  한식: {
    Icon: Soup,
    emoji: '🍚',
    glow: 'rgba(239,68,68,0.45)',
    ring: 'rgba(252,165,165,0.55)',
    label: 'K-Food',
  },
  중식: {
    Icon: UtensilsCrossed,
    emoji: '🥟',
    glow: 'rgba(220,38,38,0.42)',
    ring: 'rgba(254,202,202,0.5)',
    label: 'Chinese',
  },
  일식: {
    Icon: Fish,
    emoji: '🍣',
    glow: 'rgba(244,63,94,0.4)',
    ring: 'rgba(253,164,175,0.52)',
    label: 'Japanese',
  },
  양식: {
    Icon: Wine,
    emoji: '🍝',
    glow: 'rgba(168,85,247,0.38)',
    ring: 'rgba(216,180,254,0.5)',
    label: 'Western',
  },
  치킨: {
    Icon: Flame,
    emoji: '🍗',
    glow: 'rgba(245,158,11,0.48)',
    ring: 'rgba(253,224,71,0.55)',
    label: 'Chicken',
  },
  피자: {
    Icon: Pizza,
    emoji: '🍕',
    glow: 'rgba(249,115,22,0.45)',
    ring: 'rgba(254,215,170,0.52)',
    label: 'Pizza',
  },
  분식: {
    Icon: CupSoda,
    emoji: '🍢',
    glow: 'rgba(234,179,8,0.4)',
    ring: 'rgba(253,230,138,0.5)',
    label: 'Snack',
  },
  '족발·보쌈': {
    Icon: Flame,
    emoji: '🥩',
    glow: 'rgba(180,83,9,0.42)',
    ring: 'rgba(253,186,116,0.52)',
    label: 'Jokbal',
  },
  패스트푸드: {
    Icon: Sandwich,
    emoji: '🍔',
    glow: 'rgba(234,88,12,0.42)',
    ring: 'rgba(254,215,170,0.5)',
    label: 'Fast',
  },
  카페: {
    Icon: Coffee,
    emoji: '☕',
    glow: 'rgba(120,53,15,0.38)',
    ring: 'rgba(253,230,138,0.45)',
    label: 'Cafe',
  },
  '도시락·죽': {
    Icon: Soup,
    emoji: '🍱',
    glow: 'rgba(14,165,233,0.38)',
    ring: 'rgba(186,230,253,0.5)',
    label: 'Box',
  },
};

export function MdmMenuCategoryIcon({
  category,
  active,
  size = 22,
}: {
  category: MdmMenuCategory;
  active?: boolean;
  size?: number;
}) {
  const v = MDM_MENU_CATEGORY_VISUALS[category];
  const Icon = v.Icon;
  const iconProps: LucideProps = {
    size,
    strokeWidth: 2.2,
    className: active ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.65)]' : 'text-white/90',
  };
  return (
    <span
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[3px]"
      style={{
        background: active
          ? `radial-gradient(circle at 30% 20%, ${v.ring}, transparent 70%), rgba(255,255,255,0.08)`
          : `radial-gradient(circle at 30% 20%, ${v.glow}, transparent 72%), rgba(255,255,255,0.04)`,
        boxShadow: active
          ? `0 0 24px ${v.glow}, inset 0 1px 0 rgba(255,255,255,0.22)`
          : `0 0 14px ${v.glow}, inset 0 1px 0 rgba(255,255,255,0.12)`,
        borderColor: active ? v.ring : 'rgba(255,255,255,0.72)',
      }}
    >
      <Icon {...iconProps} />
      <span
        className="pointer-events-none absolute -right-0.5 -top-0.5 text-[11px] leading-none drop-shadow-md"
        aria-hidden
      >
        {v.emoji}
      </span>
    </span>
  );
}

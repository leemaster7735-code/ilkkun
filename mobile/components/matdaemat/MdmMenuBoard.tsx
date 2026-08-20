/**
 * 맛대맛 — 화면 중앙 투명 홀로그램 메뉴판
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { MDM_ACCENT } from './mdmDisplay';
import type { MdmMenuCategory } from '../../services/matdaemat/mdmMenuCategories';
import { MDM_MENU_CATEGORIES } from '../../services/matdaemat/mdmMenuCategories';
import { MDM_MENU_CATEGORY_VISUALS, MdmMenuCategoryIcon } from './mdmMenuCategoryVisuals';

type Props = {
  selectedCategory?: MdmMenuCategory | null;
  onSelectCategory: (category: MdmMenuCategory) => void;
  onClose: () => void;
};

export default function MdmMenuBoard({ selectedCategory, onSelectCategory, onClose }: Props) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [touchedCategory, setTouchedCategory] = useState<MdmMenuCategory | null>(null);

  useEffect(() => {
    setTouchedCategory(selectedCategory ?? null);
  }, [selectedCategory]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const board = boardRef.current;
      if (!board) return;
      if (!board.contains(event.target as Node)) {
        setTouchedCategory(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const handleClose = useCallback(() => {
    setTouchedCategory(null);
    onClose();
  }, [onClose]);

  const handleTilePointerDown = useCallback(
    (cat: MdmMenuCategory, event: React.PointerEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      setTouchedCategory(cat);
    },
    [],
  );

  const handleTileSelect = useCallback(
    (cat: MdmMenuCategory) => {
      setTouchedCategory(cat);
      onSelectCategory(cat);
    },
    [onSelectCategory],
  );

  return (
    <motion.div
      ref={boardRef}
      layout
      data-mdm-menu-board
      initial={{ opacity: 0, scale: 0.94, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 16 }}
      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
      className="mdm-menu-board-holo relative box-border flex max-h-full w-full max-w-full min-h-0 flex-col overflow-hidden rounded-[1.6rem]"
    >
      {/* 홀로그램 외곽 글로우 — 배경 투명 */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[1.6rem]"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,107,0,0.12) 0%, transparent 42%, rgba(56,189,248,0.1) 100%)',
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -1px 0 rgba(255,107,0,0.12), 0 0 40px rgba(255,107,0,0.15)',
        }}
        aria-hidden
      />
      <div className="mdm-menu-board-grid pointer-events-none absolute inset-0 opacity-[0.35]" aria-hidden />

      <div className="mdm-menu-board-body relative flex min-h-0 flex-1 flex-col border border-white/[0.14] backdrop-blur-[2px]">
        <div className="mdm-menu-board-header flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#ff6b00]/35 bg-[#ff6b00]/10 shadow-[0_0_18px_rgba(255,107,0,0.25)]"
              style={{ backdropFilter: 'blur(8px)' }}
            >
              <Sparkles size={17} strokeWidth={2.4} style={{ color: MDM_ACCENT }} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-black tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.35)]">
                HOLOGRAM MENU
              </p>
              <p className="truncate text-[10px] font-medium tracking-wide text-white/45">투명 메뉴판 · 배경 그대로</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="메뉴판 닫기"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/[0.04] text-neutral-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-sm active:bg-white/10"
          >
            <X size={18} strokeWidth={2.4} />
          </button>
        </div>

        <div className="mdm-menu-board-tiles grid min-h-0 flex-1 grid-cols-3 gap-2.5 p-3">
          <AnimatePresence initial={false}>
            {MDM_MENU_CATEGORIES.map((cat, i) => {
              const highlighted = touchedCategory === cat;
              const visual = MDM_MENU_CATEGORY_VISUALS[cat];
              return (
                <motion.button
                  key={cat}
                  type="button"
                  data-mdm-menu-tile
                  data-selected={highlighted ? 'true' : undefined}
                  onPointerDown={(e) => handleTilePointerDown(cat, e)}
                  onTouchStart={() => setTouchedCategory(cat)}
                  onClick={() => handleTileSelect(cat)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03, type: 'spring', stiffness: 420, damping: 28 }}
                  whileTap={{ scale: 0.97 }}
                  className={`mdm-menu-board-tile group relative flex min-h-0 w-full min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-[3px] border-solid px-1 py-1.5 text-center transition-[border-color] duration-150 ${
                    highlighted
                      ? 'mdm-menu-board-tile--selected border-amber-400'
                      : 'border-white/25 hover:border-white/40'
                  }`}
                  style={{
                    background:
                      'linear-gradient(160deg, rgba(255,255,255,0.05) 0%, transparent 55%)',
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  <span
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-60"
                    aria-hidden
                  />
                  <MdmMenuCategoryIcon category={cat} active={highlighted} />
                  <span
                    className={`max-w-full truncate px-0.5 text-[10.5px] font-bold leading-tight ${
                      highlighted ? 'text-[#ffb347] drop-shadow-[0_0_8px_rgba(255,107,0,0.45)]' : 'text-white/92'
                    }`}
                  >
                    {cat}
                  </span>
                  <span className="max-w-full truncate text-[7.5px] font-semibold uppercase tracking-[0.12em] text-white/35">
                    {visual.label}
                  </span>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

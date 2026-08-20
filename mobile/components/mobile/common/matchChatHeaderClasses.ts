/** 채팅 탭(embedded) — 앱 상단바 바로 아래, 여백·safe-area 중복 제거 */
export function matchChatHeaderClassForVariant(
  overlayHeaderClass: string,
  variant: 'overlay' | 'embedded',
): string {
  if (variant !== 'embedded') return overlayHeaderClass;
  return overlayHeaderClass
    .replace(/pt-\[max\(env\(safe-area-inset-top,0px\),2\.75rem\)\]/g, 'pt-0')
    .replace(/shadow-\[0_4px_24px_rgba\(0,0,0,0\.35\)\]/g, 'shadow-none');
}

export function matchChatTitleRowClassForVariant(variant: 'overlay' | 'embedded'): string {
  return variant === 'embedded'
    ? 'flex min-h-[2.5rem] items-center gap-0.5 pb-0'
    : 'flex items-center gap-1 pb-1';
}

export function matchChatDualProfileBarClassForVariant(variant: 'overlay' | 'embedded'): string {
  return variant === 'embedded' ? 'border-t border-cyan-500/12 py-1.5' : '';
}

/** 아르바이트 채팅 테마 — matchChatTheme 공유 미사용 */
/** 매칭 채팅 — TradeChatView·SeekerMatchConfirmChatPage 공통 톤 */
export const MATCH_CHAT_PAGE_BG = 'bg-[#080b10]';

export const MATCH_CHAT_HEADER_CLASS =
  'shrink-0 border-b border-cyan-500/12 bg-gradient-to-b from-[#0c1219]/98 via-[#0f1620]/95 to-[#080b10]/90 shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(34,211,238,0.08)] backdrop-blur-xl px-1 pb-0 pt-[max(env(safe-area-inset-top,0px),2.75rem)] pr-2';

/**
 * 매칭내역 등에서 portal(`#ilkkun-portal-root`) 위에 띄우는 풀스크린 오버레이.
 * 주의: `fixed + h-[100dvh]` 는 PC 시뮬레이터의 transform:scale 프레임 안에서
 * 100dvh 가 "프레임"이 아닌 "전체 뷰포트" 높이로 계산되어 입력바가 화면 밖으로
 * 밀려난다. portal root 가 프레임을 꽉 채우는 absolute 컨테이너이므로
 * `absolute inset-0 h-full` 로 부모(프레임)에 정확히 맞춘다(실모바일도 동일).
 */
export const MATCH_CHAT_SHELL_CLASS =
  'absolute inset-0 z-[200] flex h-full max-h-full min-h-0 w-full max-w-full flex-col overflow-hidden animate-[slideInRight_0.28s_ease-out]';

/** MatchChatFullscreenShell 내부 ChatWindow 공통 className */
export const MATCH_CHAT_WINDOW_SHELL_CLASS =
  'flex min-h-0 min-w-0 flex-1 overflow-hidden border-0 bg-transparent shadow-none';

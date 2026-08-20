import React, { useMemo } from 'react';
import { splitEmojiGraphemes } from './chatEmojiData';

const SESSION_END_LABEL = '상담종료';

/** 인사말 전송 후 종료 등: 본문과 `상담종료` 접미사 분리 (UI에서 배지로 표시) */
export function splitConsultationEnd(raw: string): { main: string; hasClosing: boolean } {
  const t = raw ?? '';
  const trimmed = t.trimEnd();
  const doubleNl = `\n\n${SESSION_END_LABEL}`;
  if (trimmed.endsWith(doubleNl)) {
    return { main: trimmed.slice(0, -doubleNl.length), hasClosing: true };
  }
  const singleNl = `\n${SESSION_END_LABEL}`;
  if (trimmed.endsWith(singleNl) && !trimmed.endsWith(doubleNl)) {
    return { main: trimmed.slice(0, -singleNl.length), hasClosing: true };
  }
  return { main: t, hasClosing: false };
}

export type ParsedMessageVisual =
  | { kind: 'plain'; text: string }
  | { kind: 'emoji-only-one'; emoji: string }
  | { kind: 'emoji-only-multi'; text: string }
  /** 본문 전체에 이모지 그라페임이 정확히 1개일 때(앞·뒤 어디든) — 그 이모지만 크게 */
  | { kind: 'single-emoji-mixed'; before: string; emoji: string; after: string };

function isWhitespaceGrapheme(g: string): boolean {
  return /^\s+$/.test(g);
}

function graphemeIsEmoji(g: string): boolean {
  const t = g.trim();
  if (!t) return false;
  return /\p{Extended_Pictographic}/u.test(g);
}

/**
 * 이모지 규칙: 본문 전체에 이모지 그라페임이 정확히 1개면 그 이모지만 크게(앞/뒤 무관).
 * 2개 이상이면 모두 글자(본문) 크기 — 이모지만 연속이면 emoji-only-multi, 글자와 섞이면 plain.
 * 이모지만 1개(단독)는 ChatWindow에서 말풍선 밖 대형 표시.
 */
export function parseMessageVisual(raw: string): ParsedMessageVisual {
  const text = raw ?? '';
  if (!text) return { kind: 'plain', text: '' };

  const g = splitEmojiGraphemes(text);
  if (g.length === 0) return { kind: 'plain', text };

  const emojiIdx: number[] = [];
  for (let i = 0; i < g.length; i++) {
    if (graphemeIsEmoji(g[i])) emojiIdx.push(i);
  }

  if (emojiIdx.length === 0) return { kind: 'plain', text };

  if (emojiIdx.length === 1) {
    const idx = emojiIdx[0];
    const before = g.slice(0, idx).join('');
    const emoji = g[idx];
    const after = g.slice(idx + 1).join('');
    if (!before.trim() && !after.trim()) return { kind: 'emoji-only-one', emoji };
    return { kind: 'single-emoji-mixed', before, emoji, after };
  }

  const onlyEmojiAndSpace = g.every((ch) => isWhitespaceGrapheme(ch) || graphemeIsEmoji(ch));
  if (onlyEmojiAndSpace) {
    return { kind: 'emoji-only-multi', text: (g.join('').trim() || text.trim()) };
  }

  return { kind: 'plain', text };
}

type ChatMessageTextProps = {
  text: string;
  bodyClassName?: string;
};

export function ChatMessageText({ text, bodyClassName = 'm-0 leading-relaxed' }: ChatMessageTextProps) {
  const parsed = useMemo(() => parseMessageVisual(text), [text]);

  if (parsed.kind === 'plain') {
    return <p className={bodyClassName}>{parsed.text}</p>;
  }

  if (parsed.kind === 'emoji-only-one') {
    return <p className={`ilk-msg-emoji-inline ${bodyClassName}`}>{parsed.emoji}</p>;
  }

  if (parsed.kind === 'emoji-only-multi') {
    return <p className={`ilk-msg-emoji-inline ${bodyClassName}`}>{parsed.text}</p>;
  }

  if (parsed.kind === 'single-emoji-mixed') {
    const { before, emoji, after } = parsed;
    return (
      <div className="ilk-msg-single-emoji-wrap flex flex-wrap items-end gap-x-2 gap-y-1">
        {before ? (
          <span className={`ilk-msg-mixed-text min-w-0 whitespace-pre-wrap ${bodyClassName}`}>{before}</span>
        ) : null}
        <span className="ilk-msg-emoji-one-big shrink-0 leading-none" role="img" aria-label="이모티콘">
          {emoji}
        </span>
        {after ? (
          <span className={`ilk-msg-mixed-text min-w-0 whitespace-pre-wrap ${bodyClassName}`}>{after}</span>
        ) : null}
      </div>
    );
  }
}

import React from 'react';
import { MessageSquare } from 'lucide-react';

type RecruitPersonalMessageBoxProps = {
  message: string;
  /** 목록 카드 — 2줄 말줄임 */
  compact?: boolean;
};

/** 구인·구직·일당·아르바이트 — 간단 메시지(구인중/대기중 바 위, 노란 테두리·아이콘+내용) */
export function RecruitPersonalMessageBox({ message, compact = false }: RecruitPersonalMessageBoxProps) {
  const text = String(message || '').trim();
  if (!text) return null;

  return (
    <div className="mb-2 w-full min-w-0 max-w-full rounded-lg border border-amber-400/90 bg-black/30 px-3 py-2">
      <div className="flex min-w-0 items-start gap-2">
        <MessageSquare size={14} className="mt-0.5 shrink-0 text-amber-400" aria-hidden />
        <p
          className={`min-w-0 flex-1 text-[10px] font-medium leading-snug text-white/88 ${
            compact ? 'line-clamp-2' : 'whitespace-pre-wrap'
          }`}
        >
          {text}
        </p>
      </div>
    </div>
  );
}

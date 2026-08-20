import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Loader2, MessageCircle } from 'lucide-react';
import { formatFullDateTime } from '../utils/adminFormatters';
import { adminAlert, adminConfirm } from '../../../utils/adminDialog';
import {
  fetchTradeChatAdminDetail,
  isTradeChatAdminApiEnabled,
  type AdminTradeChatDetail,
} from '../../../services/admin/chatAdminApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';

type Props = {
  roomKey: string;
  className?: string;
  onLeaveRoomDelete?: (roomKey: string) => void | Promise<void>;
  onExitRoom?: () => void;
};

/**
 * 플로팅 다중채팅 패널 전용 — `mobile-site-inbox__` 비회원 문의 스레드(수신·열람만).
 * 일반 `/chats/` ChatWindow 와 저장소가 다릅니다.
 */
const AdminDashboardGuestInboxThread: React.FC<Props> = ({
  roomKey,
  className = '',
  onLeaveRoomDelete,
  onExitRoom,
}) => {
  const [detail, setDetail] = useState<AdminTradeChatDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const rkRef = useRef(roomKey);
  rkRef.current = roomKey;

  /** 폴링 겹침·room 전환 시 이전 HTTP 취소 + 무응답 시 브라우저 pending 완화 */
  const fetchRunRef = useRef<{ ac: AbortController; tid: ReturnType<typeof window.setTimeout> } | null>(null);

  const load = useCallback(async () => {
    if (!isTradeChatAdminApiEnabled()) {
      setErr('관리자 API가 설정되지 않았습니다.');
      setLoading(false);
      return;
    }
    const rk = rkRef.current;
    const prev = fetchRunRef.current;
    if (prev) {
      window.clearTimeout(prev.tid);
      prev.ac.abort();
    }
    const ac = new AbortController();
    const tid = window.setTimeout(() => ac.abort(), 22_000);
    fetchRunRef.current = { ac, tid };
    try {
      const d = await fetchTradeChatAdminDetail(rk, ac.signal);
      if (rkRef.current !== rk) return;
      setDetail(d);
      setErr(null);
    } catch (e) {
      if (rkRef.current !== rk) return;
      const aborted = e instanceof Error && e.name === 'AbortError';
      if (aborted && fetchRunRef.current?.ac !== ac) return;
      setErr(
        aborted
          ? '응답이 지연되어 연결이 끊겼습니다. 잠시 후 자동으로 다시 시도됩니다.'
          : e instanceof Error
            ? e.message
            : '불러오지 못했습니다.',
      );
    } finally {
      window.clearTimeout(tid);
      if (fetchRunRef.current?.ac === ac) fetchRunRef.current = null;
      if (rkRef.current === rk) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    setDetail(null);
    setErr(null);
    setEnded(false);
    void load();
  }, [roomKey, load]);

  useEffect(() => {
    if (!isTradeChatAdminApiEnabled()) return;
    const id = window.setInterval(() => void load(), ADMIN_API_POLL_MS);
    return () => {
      window.clearInterval(id);
      const cur = fetchRunRef.current;
      if (cur) {
        window.clearTimeout(cur.tid);
        cur.ac.abort();
        fetchRunRef.current = null;
      }
    };
  }, [roomKey, load]);

  const onClickEnd = async () => {
    if (ended) return;
    if (!(await adminConfirm('상담종료 처리하시겠습니까? 종료 후 방나가기로 대화를 삭제할 수 있습니다.'))) return;
    setEnded(true);
  };

  const onClickLeaveAndDelete = async () => {
    if (!onLeaveRoomDelete) return;
    if (!(await adminConfirm('이 비회원 문의방의 상담내용을 삭제하고 방을 나가시겠습니까?'))) return;
    setDeleting(true);
    try {
      await onLeaveRoomDelete(roomKey);
      onExitRoom?.();
    } catch (e) {
      void adminAlert(e instanceof Error ? e.message : '채팅방 삭제에 실패했습니다.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={`flex min-h-0 min-w-0 flex-1 flex-col bg-gradient-to-b from-slate-950/95 to-black ${className}`.trim()}
    >
      <div className="shrink-0 border-b border-white/10 px-5 py-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300/80">비회원 문의</p>
        <h3 className="mt-0.5 truncate text-base font-bold text-white">{detail?.summary.topicTitle || '모바일 문의'}</h3>
        <p className="mt-1 truncate font-mono text-[10px] text-white/35">{roomKey}</p>
        <p className="mt-2 text-[11px] leading-relaxed text-amber-100/55">
          정책상 PC 화면에서는 <span className="font-semibold text-white/75">내용 확인만</span> 가능합니다. 답장은 보낼 수 없습니다.
        </p>
        <div className="mt-3">
          <button
            type="button"
            disabled={ended}
            onClick={onClickEnd}
            className="rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-100 transition hover:bg-amber-500/25 disabled:opacity-55"
          >
            상담종료
          </button>
          {ended ? (
            <div className="mt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void onClickLeaveAndDelete()}
                className="rounded-lg border border-rose-400/45 bg-rose-500/15 px-3 py-1 text-[11px] font-bold text-rose-100 transition hover:bg-rose-500/25 disabled:opacity-50"
              >
                {deleting ? '삭제 중…' : '방나가기'}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 custom-scrollbar">
        {loading && !detail ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-white/40">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-400/70" aria-hidden />
            <p className="text-sm">불러오는 중…</p>
          </div>
        ) : err ? (
          <p className="text-sm text-rose-200/90">{err}</p>
        ) : detail ? (
          <>
            <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/40">
              <MessageCircle size={14} aria-hidden />
              대화 ({detail.messages.length})
            </p>
            <ul className="space-y-2.5">
              {detail.messages.map((m) => (
                <li
                  key={m.id}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5 text-sm shadow-sm"
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-[10px] text-white/35">
                    <span className="font-semibold text-violet-200/90">{m.senderName}</span>
                    <span className="text-white/25">{m.senderId}</span>
                    <span className="tabular-nums">{formatFullDateTime(m.timestamp)}</span>
                    {detail.likes[m.id] ? (
                      <span className="inline-flex items-center gap-0.5 text-rose-300/80">
                        <Heart size={10} aria-hidden /> {detail.likes[m.id]}
                      </span>
                    ) : null}
                  </div>
                  {m.text ? <p className="whitespace-pre-wrap text-white/78">{m.text}</p> : null}
                  {m.imageDataUrl && m.imageDataUrl.length < 12000 ? (
                    <img
                      src={m.imageDataUrl}
                      alt=""
                      className="mt-2 max-h-52 rounded-lg border border-white/10 object-contain"
                    />
                  ) : m.imageDataUrl ? (
                    <p className="mt-1 text-[11px] text-white/35">[이미지 생략·용량]</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
};

export default AdminDashboardGuestInboxThread;

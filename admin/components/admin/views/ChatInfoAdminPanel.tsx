import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, MessageCircle, RefreshCw, X, Heart } from 'lucide-react';
import { formatFullDateTime } from '../utils/adminFormatters';
import { adminAlert } from '../../../utils/adminDialog';
import {
  fetchTradeChatAdminDetail,
  fetchTradeChatsForAdmin,
  isTradeChatAdminApiEnabled,
  type AdminTradeChatDetail,
  type AdminTradeChatListItem,
} from '../../../services/admin/chatAdminApi';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import { playChatNewMessageSoundOnce } from '../../../services/chat/chatNewMessageSound';
import {
  fetchMessagesV2Room,
  isMessagesV2Enabled,
  listMessagesV2Rooms,
  type MessagesV2RoomDetail,
  type MessagesV2RoomSummary,
} from '../../../services/messagesV2/messagesV2Api';

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function ymdFromParts(y: number, m: number, d: number): string {
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    const last = new Date(y, m, 0).getDate();
    return `${y}-${pad2(m)}-${pad2(Math.min(d, last))}`;
  }
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function todayParts() {
  const t = new Date();
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
}

/** 목록 기본 시작일 — 당일만 조회하면 서버·브라우저 날짜 경계로 방이 안 보일 수 있어 7일 전부터 */
function partsDaysAgo(days: number) {
  const t = new Date();
  t.setDate(t.getDate() - days);
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
}

function YearSelect({
  value,
  onChange,
  id,
}: {
  value: number;
  onChange: (y: number) => void;
  id: string;
}) {
  const cy = new Date().getFullYear();
  const years = [];
  for (let y = cy - 2; y <= cy + 1; y++) years.push(y);
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-base text-white outline-none focus:border-violet-400/50"
    >
      {years.map((y) => (
        <option key={y} value={y}>
          {y}년
        </option>
      ))}
    </select>
  );
}

function MonthSelect({
  value,
  onChange,
  id,
}: {
  value: number;
  onChange: (m: number) => void;
  id: string;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-base text-white outline-none focus:border-violet-400/50"
    >
      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
        <option key={m} value={m}>
          {m}월
        </option>
      ))}
    </select>
  );
}

function DaySelect({
  value,
  onChange,
  year,
  month,
  id,
}: {
  value: number;
  onChange: (d: number) => void;
  year: number;
  month: number;
  id: string;
}) {
  const last = new Date(year, month, 0).getDate();
  const days = Array.from({ length: last }, (_, i) => i + 1);
  return (
    <select
      id={id}
      value={Math.min(value, last)}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-lg border border-white/10 bg-black/40 px-3 py-2.5 text-base text-white outline-none focus:border-violet-400/50"
    >
      {days.map((d) => (
        <option key={d} value={d}>
          {d}일
        </option>
      ))}
    </select>
  );
}

const ChatInfoAdminPanel: React.FC<{ mode: 'operator' | 'member' }> = ({ mode }) => {
  const isOperator = mode === 'operator';
  const isMember = mode === 'member';
  const apiOn = isTradeChatAdminApiEnabled();
  const init = todayParts();
  const [fromP, setFromP] = useState(() => partsDaysAgo(7));
  const [toP, setToP] = useState(init);
  const [rows, setRows] = useState<AdminTradeChatListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailRoomKey, setDetailRoomKey] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<AdminTradeChatDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const v2ApiOn = isMessagesV2Enabled();
  const [v2Rows, setV2Rows] = useState<MessagesV2RoomSummary[]>([]);
  const [v2Loading, setV2Loading] = useState(false);
  const [v2Error, setV2Error] = useState<string | null>(null);
  const [v2DetailRoomId, setV2DetailRoomId] = useState<string | null>(null);
  const [v2DetailData, setV2DetailData] = useState<MessagesV2RoomDetail | null>(null);
  const [v2DetailLoading, setV2DetailLoading] = useState(false);

  const listLoadWasPollRef = useRef(false);
  const listMessageTotalRef = useRef<number | null>(null);
  const detailRoomKeyRef = useRef<string | null>(null);
  detailRoomKeyRef.current = detailRoomKey;

  const fromYmd = useMemo(() => ymdFromParts(fromP.y, fromP.m, fromP.d), [fromP]);
  const toYmd = useMemo(() => ymdFromParts(toP.y, toP.m, toP.d), [toP]);
  const viewRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          !String(r.roomKey || '').startsWith('mobile-site-inbox__') &&
          !String(r.roomKey || '').startsWith('pc-admin-member') &&
          !String(r.partyAId || '').startsWith('admin_') &&
          !String(r.partyBId || '').startsWith('admin_'),
      ),
    [rows],
  );

  const load = useCallback(
    async (fromPoll = false) => {
      if (!apiOn) {
        listLoadWasPollRef.current = false;
        setRows([]);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const list = await fetchTradeChatsForAdmin(fromYmd, toYmd);
        listLoadWasPollRef.current = fromPoll;
        setRows(list);
      } catch (e) {
        listLoadWasPollRef.current = false;
        setError(e instanceof Error ? e.message : '목록을 불러오지 못했습니다.');
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [apiOn, fromYmd, toYmd],
  );

  useEffect(() => {
    if (isMember) void load(false);
  }, [load, isMember]);

  /** 자동 폴링: 새 메시지(목록 합계 증가) 시 알림음 */
  useEffect(() => {
    if (!apiOn || !isMember) return;
    const id = window.setInterval(() => void load(true), ADMIN_API_POLL_MS);
    return () => clearInterval(id);
  }, [apiOn, isMember, load]);

  useEffect(() => {
    if (!apiOn || !isMember || loading) return;
    const total = rows.reduce((s, r) => s + (Number(r.messageCount) || 0), 0);
    const fromPoll = listLoadWasPollRef.current;
    if (!fromPoll) {
      listMessageTotalRef.current = total;
      return;
    }
    if (listMessageTotalRef.current === null) {
      listMessageTotalRef.current = total;
      return;
    }
    if (total > listMessageTotalRef.current) {
      const delta = total - listMessageTotalRef.current;
      for (let i = 0; i < delta; i += 1) {
        window.setTimeout(() => playChatNewMessageSoundOnce(), i * 320);
      }
    }
    listMessageTotalRef.current = total;
  }, [apiOn, isMember, loading, rows]);

  /** 상세 모달 열림 + 모바일 등 신규 메시지 시 알림음 (관리자 본인 답장 제외) */
  useEffect(() => {
    if (!apiOn || !isMember || !detailRoomKey || detailLoading) return;
    const rk = detailRoomKey;
    const tick = async () => {
      try {
        const cur = detailRoomKeyRef.current;
        if (!cur || cur !== rk) return;
        const d = await fetchTradeChatAdminDetail(cur);
        if (!d || detailRoomKeyRef.current !== rk) return;
        setDetailData((prev) => {
          if (!prev || detailRoomKeyRef.current !== rk) return prev;
          const prevIds = new Set(prev.messages.map((m) => m.id));
          const newMsgs = d.messages.filter((m) => !prevIds.has(m.id));
          if (newMsgs.length) {
            const inboundList = newMsgs.filter(
              (m) => m.senderId !== 'pc_admin' && m.senderId !== 'admin_inbox',
            );
            inboundList.forEach((_, i) => {
              window.setTimeout(() => playChatNewMessageSoundOnce(), i * 320);
            });
          }
          return d;
        });
      } catch {
        /* ignore */
      }
    };
    const id = window.setInterval(() => void tick(), ADMIN_API_POLL_MS);
    return () => clearInterval(id);
  }, [apiOn, isMember, detailRoomKey, detailLoading]);

  const openDetail = async (roomKey: string) => {
    if (!apiOn) return;
    setDetailRoomKey(roomKey);
    setDetailData(null);
    setDetailLoading(true);
    try {
      const d = await fetchTradeChatAdminDetail(roomKey);
      if (!d) {
        await adminAlert('상세 정보를 찾을 수 없습니다.', 'error');
        setDetailRoomKey(null);
        return;
      }
      setDetailData(d);
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '상세를 불러오지 못했습니다.', 'error');
      setDetailRoomKey(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setDetailRoomKey(null);
    setDetailData(null);
  };

  const loadV2 = useCallback(async () => {
    if (!v2ApiOn) {
      setV2Rows([]);
      setV2Error(null);
      return;
    }
    setV2Loading(true);
    setV2Error(null);
    try {
      const list = await listMessagesV2Rooms();
      const from = new Date(`${fromYmd}T00:00:00`).getTime();
      const to = new Date(`${toYmd}T23:59:59`).getTime();
      const filtered = list.filter((r) => {
        const t = new Date(r.updatedAt || r.createdAt || '').getTime();
        if (!Number.isFinite(t)) return true;
        return t >= from && t <= to;
      });
      setV2Rows(filtered);
    } catch (e) {
      setV2Error(e instanceof Error ? e.message : '다중채팅 목록을 불러오지 못했습니다.');
      setV2Rows([]);
    } finally {
      setV2Loading(false);
    }
  }, [fromYmd, toYmd, v2ApiOn]);

  useEffect(() => {
    if (isOperator) void loadV2();
  }, [loadV2, isOperator]);

  const openV2Detail = async (roomId: string) => {
    if (!v2ApiOn) return;
    setV2DetailRoomId(roomId);
    setV2DetailData(null);
    setV2DetailLoading(true);
    try {
      const d = await fetchMessagesV2Room(roomId);
      setV2DetailData(d);
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '다중채팅 상세를 불러오지 못했습니다.', 'error');
      setV2DetailRoomId(null);
    } finally {
      setV2DetailLoading(false);
    }
  };

  const closeV2Detail = () => {
    setV2DetailRoomId(null);
    setV2DetailData(null);
  };

  const dateRow = (label: string, p: typeof init, set: React.Dispatch<React.SetStateAction<typeof init>>, prefix: string) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm font-bold uppercase tracking-wider text-white/75">{label}</span>
      <YearSelect
        id={`${prefix}-y`}
        value={p.y}
        onChange={(y) => set((prev) => ({ ...prev, y }))}
      />
      <MonthSelect
        id={`${prefix}-m`}
        value={p.m}
        onChange={(m) => set((prev) => ({ ...prev, m }))}
      />
      <DaySelect
        id={`${prefix}-d`}
        value={p.d}
        year={p.y}
        month={p.m}
        onChange={(d) => set((prev) => ({ ...prev, d }))}
      />
    </div>
  );

  return (
    <div className="admin-page admin-chat-info space-y-6 animate-[fadeIn_0.5s_ease-out]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-3xl font-bold text-white">
            <MessageSquare className={isOperator ? 'text-cyan-400' : 'text-violet-400'} size={24} aria-hidden />
            채팅정보
            <span className="text-lg font-bold text-white/90">·</span>
            <span className="text-xl font-bold text-white/95">
              {isOperator ? '운영관리자채팅' : '개인채팅'}
            </span>
          </h2>
          <p className="mt-1 text-xl leading-relaxed text-white/95 [text-rendering:geometricPrecision]">
            {isOperator
              ? '운영관리자 1:1 상담(messages V2) 내역을 기간별로 조회합니다. 답장·상담 종료는 다중채팅상담 패널에서 진행합니다.'
              : '개인회원·기업회원 간 1:1 매칭·거래 채팅 내역을 기간별로 조회합니다.'}
          </p>
          {isMember && !apiOn && (
            <p className="mt-2 max-w-2xl text-[11px] text-amber-200/55">
              API 미설정: <code className="rounded bg-black/30 px-1">VITE_ADMIN_API_BASE_URL</code> 및 Bearer 설정 후 Node
              서버의 <code className="rounded bg-black/30 px-1">GET /api/admin/trade-chats</code>를 사용하세요.
            </p>
          )}
          {isOperator && !v2ApiOn && (
            <p className="mt-2 max-w-2xl text-[11px] text-amber-200/55">
              API 미설정: Node 서버 <code className="rounded bg-black/30 px-1">GET /api/v2/messages/rooms</code> (관리자 Bearer)
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => {
              if (isOperator) void loadV2();
              else void load(false);
            }}
            disabled={(isOperator && (!v2ApiOn || v2Loading)) || (isMember && (!apiOn || loading))}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-5 py-3 text-base font-semibold text-white transition hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RefreshCw size={16} className={loading || v2Loading ? 'animate-spin' : ''} aria-hidden />
            조회
          </button>
        </div>
      </div>

      {(apiOn || v2ApiOn) && (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-900/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
            {dateRow('시작', fromP, setFromP, 'chat-from')}
            <span className="hidden text-white/25 sm:inline">~</span>
            {dateRow('종료', toP, setToP, 'chat-to')}
          </div>
          <p className="text-sm leading-relaxed text-white/75">
            기본: 최근 7일(종료일=오늘) · 시작·종료 모두 포함. 모바일에서 보냈는데 비면 기간을 더 넓히거나 roomKey로 방 열기를
            사용하세요.
          </p>
        </div>
      )}

      {isMember && error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>
      )}

      {isOperator ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white/65">상담방</div>
            <div className="mt-1 text-3xl font-bold text-white">{v2Rows.length}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white/65">기간</div>
            <div className="mt-1 text-lg font-semibold leading-snug text-white/90">
              {fromYmd} ~ {toYmd}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white/65">저장</div>
            <div className="mt-1 text-lg font-semibold text-white/90">messages_v2_rooms</div>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white/65">채팅방</div>
            <div className="mt-1 text-3xl font-bold text-white">{viewRows.length}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white/65">기간</div>
            <div className="mt-1 text-lg font-semibold leading-snug text-white/90">
              {fromYmd} ~ {toYmd}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-white/65">동기화</div>
            <div className="mt-1 text-lg font-semibold text-white/90">모바일 → 서버</div>
            <div className="mt-1 text-xs text-white/55">POST /api/trade-chat/sync · trade_chat_rooms</div>
          </div>
        </div>
      )}

      {isOperator && v2Error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{v2Error}</div>
      ) : null}

      {isOperator ? (
        <div className="overflow-hidden rounded-2xl border border-cyan-400/20 bg-slate-900/40">
          <div className="border-b border-cyan-400/20 bg-cyan-500/10 px-4 py-3">
            <h3 className="text-lg font-bold text-cyan-100">운영관리자 상담 (messages V2)</h3>
            <p className="mt-1 text-sm text-cyan-50/80">
              FAB·페이지 채팅 버튼 상담 — <code className="rounded bg-black/30 px-1">messages_v2_rooms</code> 저장
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-base leading-snug">
              <thead className="border-b border-white/10 bg-black/30 text-sm font-bold uppercase tracking-wider text-white/90">
                <tr>
                  <th className="px-4 py-3.5">상담회원</th>
                  <th className="px-4 py-3.5">회원종류</th>
                  <th className="px-4 py-3.5">상태</th>
                  <th className="px-4 py-3.5">최근메시지</th>
                  <th className="px-4 py-3.5 text-center">총메시지</th>
                  <th className="px-4 py-3.5 text-center">미읽음</th>
                  <th className="px-4 py-3.5">최근갱신</th>
                </tr>
              </thead>
              <tbody>
                {!v2ApiOn ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-lg text-white/85">
                      API 설정 후 목록이 표시됩니다.
                    </td>
                  </tr>
                ) : v2Loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-lg text-white/85">
                      다중채팅 목록 불러오는 중…
                    </td>
                  </tr>
                ) : v2Rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-lg text-white/85">
                      해당 기간 운영관리자 상담 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  v2Rows.map((r) => (
                    <tr
                      key={r.id}
                      className="cursor-pointer border-b border-white/5 transition hover:bg-white/[0.06]"
                      onClick={() => void openV2Detail(r.id)}
                    >
                      <td className="px-4 py-3.5 text-base text-white/95">
                        <div className="font-semibold text-white">{r.ownerName || '—'}</div>
                        <div className="mt-0.5 text-sm text-white/70">ID {r.ownerId}</div>
                      </td>
                      <td className="px-4 py-3.5 text-base text-white/90">{r.ownerKind === 'member' ? '개인/기업회원' : '비회원'}</td>
                      <td className="px-4 py-3.5 text-base text-white/90">{r.status === 'open' ? '상담중' : '종료'}</td>
                      <td className="max-w-[260px] truncate px-4 py-3.5 text-base text-white/90">
                        {r.lastMessage?.text || (r.lastMessage?.hasImage ? '[이미지]' : '—')}
                      </td>
                      <td className="px-4 py-3.5 text-center text-base tabular-nums font-semibold text-white">{r.messageCount}</td>
                      <td className="px-4 py-3.5 text-center text-base tabular-nums font-semibold text-cyan-200">{r.unreadForAdmin}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-base tabular-nums text-white/80">{formatFullDateTime(r.updatedAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/40">
          <div className="border-b border-violet-400/20 bg-violet-500/10 px-4 py-3">
            <h3 className="text-lg font-bold text-violet-100">회원↔회원 1:1 매칭·거래 채팅</h3>
            <p className="mt-1 text-sm text-violet-50/80">
              매칭·거래 메시지 버튼 채팅 — <code className="rounded bg-black/30 px-1">trade_chat_rooms</code> 저장
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-base leading-snug">
              <thead className="border-b border-white/10 bg-black/30 text-sm font-bold uppercase tracking-wider text-white/90">
                <tr>
                  <th className="px-4 py-3.5">매물/주제</th>
                  <th className="px-4 py-3.5">구분</th>
                  <th className="px-4 py-3.5">회원 A (신청·구매)</th>
                  <th className="px-4 py-3.5">회원 B (등록·판매)</th>
                  <th className="px-4 py-3.5">채팅일시</th>
                  <th className="px-4 py-3.5 text-center">메시지</th>
                  <th className="px-4 py-3.5 text-center">댓글수</th>
                  <th className="px-4 py-3.5 text-center">좋아요</th>
                </tr>
              </thead>
              <tbody>
                {!apiOn ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-lg text-white/85 [text-rendering:geometricPrecision]">
                      API 설정 후 목록이 표시됩니다.
                    </td>
                  </tr>
                ) : loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-lg text-white/85 [text-rendering:geometricPrecision]">
                      불러오는 중…
                    </td>
                  </tr>
                ) : viewRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-lg text-white/85 [text-rendering:geometricPrecision]">
                      해당 기간에 조회 가능한 회원간 채팅방이 없습니다.
                    </td>
                  </tr>
                ) : (
                  viewRows.map((r) => (
                    <tr
                      key={r.roomKey}
                      className="cursor-pointer border-b border-white/5 transition hover:bg-white/[0.06]"
                      onClick={() => void openDetail(r.roomKey)}
                    >
                      <td className="max-w-[220px] truncate px-4 py-3.5 text-lg font-semibold text-white">{r.topicTitle || '—'}</td>
                      <td className="px-4 py-3.5 text-base text-violet-100">{r.categoryLabel || '—'}</td>
                      <td className="px-4 py-3.5 text-base text-white/95">
                        <div className="font-semibold text-white">{r.partyAName}</div>
                        <div className="mt-0.5 text-sm text-white/70">ID {r.partyAId}</div>
                        {r.partyAMemberNo ? (
                          <div className="mt-0.5 text-sm text-cyan-200">회원번호 {r.partyAMemberNo}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-base text-white/95">
                        <div className="font-semibold text-white">{r.partyBName}</div>
                        <div className="mt-0.5 text-sm text-white/70">ID {r.partyBId}</div>
                        {r.partyBMemberNo ? (
                          <div className="mt-0.5 text-sm text-cyan-200">회원번호 {r.partyBMemberNo}</div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-base tabular-nums text-white/85">
                        {formatFullDateTime(r.lastChatAt)}
                      </td>
                      <td className="px-4 py-3.5 text-center text-base tabular-nums font-semibold text-white">{r.messageCount}</td>
                      <td className="px-4 py-3.5 text-center text-base tabular-nums font-semibold text-white">{r.commentCount}</td>
                      <td className="px-4 py-3.5 text-center text-base tabular-nums font-semibold text-white">
                        <span className="inline-flex items-center justify-center gap-1">
                          <Heart size={16} className="text-rose-400" aria-hidden />
                          {r.likeCount}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isMember && detailRoomKey &&
        createPortal(
          <div
            className="fixed inset-0 z-[240] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && closeDetail()}
          >
            <div
              className="max-h-[min(90vh,820px)] w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 shadow-2xl"
              role="dialog"
              aria-modal="true"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-widest text-violet-300/85">채팅 상세</p>
                  <h3 className="truncate text-2xl font-bold text-white">
                    {detailData?.summary.topicTitle || '채팅방'}
                  </h3>
                  <p className="truncate text-sm text-white/60">{detailRoomKey}</p>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  className="rounded-full p-2 text-white/40 transition hover:bg-white/[0.08] hover:text-white"
                  aria-label="닫기"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="max-h-[calc(min(90vh,820px)-5rem)] overflow-y-auto px-5 py-4">
                {detailLoading || !detailData ? (
                  <p className="text-base text-white/60">불러오는 중…</p>
                ) : (
                  <>
                    <div className="mb-4 grid gap-2 rounded-xl border border-white/10 bg-black/25 p-4 text-sm sm:grid-cols-2">
                      <div>
                        <div className="text-white/55">회원 A</div>
                        <div className="text-lg font-semibold text-white">{detailData.summary.partyAName}</div>
                        <div className="text-sm text-white/55">{detailData.summary.partyAId}</div>
                        {detailData.summary.partyAMemberNo ? (
                          <div className="text-sm text-cyan-200/90">회원번호 {detailData.summary.partyAMemberNo}</div>
                        ) : null}
                      </div>
                      <div>
                        <div className="text-white/55">회원 B</div>
                        <div className="text-lg font-semibold text-white">{detailData.summary.partyBName}</div>
                        <div className="text-sm text-white/55">{detailData.summary.partyBId}</div>
                        {detailData.summary.partyBMemberNo ? (
                          <div className="text-sm text-cyan-200/90">회원번호 {detailData.summary.partyBMemberNo}</div>
                        ) : null}
                      </div>
                    </div>

                    <p className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-white/70">
                      <MessageCircle size={14} />
                      대화 내용 ({detailData.messages.length})
                    </p>
                    <ul className="mb-6 space-y-3">
                      {detailData.messages.map((m) => (
                        <li
                          key={m.id}
                          className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-base"
                        >
                          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-white/55">
                            <span className="font-semibold text-violet-200/90">{m.senderName}</span>
                            <span className="text-white/25">{m.senderId}</span>
                            <span className="tabular-nums">{formatFullDateTime(m.timestamp)}</span>
                            {detailData.likes[m.id] ? (
                              <span className="inline-flex items-center gap-1 text-rose-300">
                                <Heart size={12} /> {detailData.likes[m.id]}
                              </span>
                            ) : null}
                          </div>
                          {m.text ? <p className="whitespace-pre-wrap text-white/90">{m.text}</p> : null}
                          {m.imageDataUrl && m.imageDataUrl.length < 12000 ? (
                            <img src={m.imageDataUrl} alt="" className="mt-2 max-h-48 rounded-lg border border-white/10 object-contain" />
                          ) : m.imageDataUrl ? (
                            <p className="mt-1 text-sm text-white/50">[이미지 생략·용량]</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>

                    <p className="mb-2 text-sm font-bold uppercase tracking-wider text-white/70">댓글·메시지 요약</p>
                    <p className="text-base text-white/75">
                      총 메시지 {detailData.summary.messageCount}건 · 후속 대화(댓글) 수 {detailData.summary.commentCount} · 좋아요 합{' '}
                      {detailData.summary.likeCount}
                    </p>

                    <div className="mt-6 border-t border-white/10 pt-4">
                      <p className="mb-2 text-sm font-bold uppercase tracking-wider text-cyan-200">조회 전용 안내</p>
                      <p className="text-base leading-relaxed text-white/85 [text-rendering:geometricPrecision]">
                        개인채팅 탭은 개인회원·기업회원 간 채팅 내역을 확인하는 전용 화면입니다.
                        운영자 상담·답장은 다중채팅상담 탭에서 처리해 주세요.
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {isOperator && v2DetailRoomId &&
        createPortal(
          <div
            className="fixed inset-0 z-[240] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && closeV2Detail()}
          >
            <div
              className="max-h-[min(90vh,820px)] w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 shadow-2xl"
              role="dialog"
              aria-modal="true"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-widest text-cyan-300/85">다중 채팅 상담 상세</p>
                  <h3 className="truncate text-2xl font-bold text-white">{v2DetailData?.room.ownerName || '상담방'}</h3>
                  <p className="truncate text-sm text-white/60">{v2DetailRoomId}</p>
                </div>
                <button
                  type="button"
                  onClick={closeV2Detail}
                  className="rounded-full p-2 text-white/40 transition hover:bg-white/[0.08] hover:text-white"
                  aria-label="닫기"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="max-h-[calc(min(90vh,820px)-5rem)] overflow-y-auto px-5 py-4">
                {v2DetailLoading || !v2DetailData ? (
                  <p className="text-base text-white/60">불러오는 중…</p>
                ) : (
                  <ul className="space-y-3">
                    {v2DetailData.messages.map((m) => (
                      <li key={m.id} className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-base">
                        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-white/55">
                          <span className="font-semibold text-cyan-200/90">{m.senderName}</span>
                          <span className="tabular-nums">{formatFullDateTime(m.timestamp)}</span>
                        </div>
                        {m.text ? <p className="whitespace-pre-wrap text-white/90">{m.text}</p> : null}
                        {m.imageDataUrl ? (
                          <img src={m.imageDataUrl} alt="" className="mt-2 max-h-48 rounded-lg border border-white/10 object-contain" />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default ChatInfoAdminPanel;

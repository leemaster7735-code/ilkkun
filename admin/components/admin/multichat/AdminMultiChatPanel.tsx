import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  LogOut,
  MessageCircle,
  PhoneOff,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  User,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { adminAlert, adminConfirm } from '../../../utils/adminDialog';
import {
  ADMIN_DISPLAY_NAME,
  adminStartMessagesV2Room,
  closeMessagesV2Room,
  deleteMessagesV2Room,
  fetchMessagesV2Room,
  isMessagesV2Enabled,
  listMessagesV2Rooms,
  postMessagesV2AdminMessage,
  postMessagesV2Typing,
  searchMembersForMessagesV2,
  type MessagesV2Message,
  type MessagesV2RoomDetail,
  type MessagesV2RoomSummary,
} from '../../../services/messagesV2/messagesV2Api';
import { getMemberAdminApiBase } from '../../../services/admin/memberSignupApi';
import { playMessagesV2NewMessageSound } from '../../../services/messagesV2/messagesV2Audio';
import { isAdInquiryMessagesRoom } from '../../../services/messagesV2/messagesV2RoomClassifier';
import { ADMIN_API_POLL_MS } from '../../../services/admin/adminApiPollInterval';
import { CHAT_EMOJI_CATEGORIES, splitEmojiGraphemes } from '../../common/chat/chatEmojiData';
import '../../../styles/multichatV2.css';

const MAX_TEXT = 1500;

type Props = {
  open: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
  mode?: 'default' | 'ad_inquiry';
};

function fmtTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ko-KR', { hour: '2-digit', minute: '2-digit', month: '2-digit', day: '2-digit' });
}

function fmtTimeShort(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function initials(name: string): string {
  const t = String(name || '').trim();
  if (!t) return '?';
  // 한글이면 첫 글자, 영문이면 단어 첫 글자 2개
  if (/[\uAC00-\uD7AF]/.test(t)) return t[0];
  const parts = t.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return t.slice(0, 2).toUpperCase();
}

function resolveOwnerPhotoUrl(raw: string | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:)/i.test(s)) return s;
  const base = getMemberAdminApiBase().replace(/\/$/, '');
  return s.startsWith('/') ? `${base}${s}` : `${base}/${s}`;
}

function OwnerAvatar({
  name,
  photoUrl,
  className = 'ilk-mcv2-avatar',
  children,
}: {
  name: string;
  photoUrl?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const src = resolveOwnerPhotoUrl(photoUrl);
  return (
    <div className={className}>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      ) : (
        initials(name)
      )}
      {children}
    </div>
  );
}

const FAREWELL_PRESETS = [
  '오늘 상담은 여기까지입니다. 좋은 하루 되세요!',
  '문의 주셔서 감사합니다. 추가 도움이 필요하면 언제든 연락 주세요.',
  '상담을 마칩니다. 이용해 주셔서 감사합니다!',
];

const DRAFT_ROOM_PREFIX = 'draft:';

function isDraftRoomId(id: string | null | undefined): boolean {
  return !!id && id.startsWith(DRAFT_ROOM_PREFIX);
}

function draftRoomId(memberId: string): string {
  return `${DRAFT_ROOM_PREFIX}${memberId}`;
}

function playAdInquiryPanelSound(): void {
  try {
    const a = new Audio('/audio/tts/Advertising.mp3');
    a.volume = 1;
    void a.play().catch(() => {});
  } catch {
    // ignore autoplay/device restrictions
  }
}

const AdminMultiChatPanel: React.FC<Props> = ({ open, onClose, onUnreadChange, mode = 'default' }) => {
  const enabled = isMessagesV2Enabled();
  const [rooms, setRooms] = useState<MessagesV2RoomSummary[]>([]);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MessagesV2RoomDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErr, setDetailErr] = useState<string | null>(null);
  const [roomsErr, setRoomsErr] = useState<string | null>(null);
  const [composerText, setComposerText] = useState('');
  const [composerImage, setComposerImage] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiCat, setEmojiCat] = useState(CHAT_EMOJI_CATEGORIES[0]?.key ?? 'smileys');
  const [endOpen, setEndOpen] = useState(false);
  const [farewell, setFarewell] = useState(FAREWELL_PRESETS[0]);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberHits, setMemberHits] = useState<{ memberId: string; name: string; tradeName?: string; phone?: string }[]>(
    [],
  );
  const [memberSearchOpen, setMemberSearchOpen] = useState(false);
  const [memberSearchLoading, setMemberSearchLoading] = useState(false);
  const [pendingDraftMember, setPendingDraftMember] = useState<{
    memberId: string;
    name: string;
    tradeName?: string;
  } | null>(null);

  const lastUnreadByRoomRef = useRef<Map<string, number>>(new Map());
  const initRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const isAdInquiryRoom = useCallback((r: MessagesV2RoomSummary) => isAdInquiryMessagesRoom(r), []);
  const visibleRooms = useMemo(
    () => (mode === 'ad_inquiry' ? rooms.filter(isAdInquiryRoom) : rooms.filter((r) => !isAdInquiryRoom(r))),
    [rooms, mode, isAdInquiryRoom],
  );
  const activeRoom = useMemo(() => visibleRooms.find((r) => r.id === activeId) || null, [visibleRooms, activeId]);
  const isDraftSession = isDraftRoomId(activeId);
  const headerOwnerName = activeRoom?.ownerName || pendingDraftMember?.name || '대화를 선택하세요';
  const headerOwnerId = activeRoom?.ownerId || pendingDraftMember?.memberId || '';
  const headerTradeName = activeRoom?.ownerTradeName || pendingDraftMember?.tradeName || '';

  /* ---------- polling ---------- */
  const refreshRooms = useCallback(async () => {
    if (!enabled) return;
    try {
      const list = await listMessagesV2Rooms();
      let newSoundNeeded = false;
      const next = lastUnreadByRoomRef.current;
      const targetRooms = mode === 'ad_inquiry' ? list.filter(isAdInquiryRoom) : list.filter((r) => !isAdInquiryRoom(r));
      if (initRef.current) {
        for (const r of targetRooms) {
          const before = next.get(r.id) ?? 0;
          if (r.unreadForAdmin > before) {
            newSoundNeeded = true;
            break;
          }
        }
      }
      next.clear();
      let total = 0;
      for (const r of targetRooms) {
        next.set(r.id, r.unreadForAdmin);
        total += r.unreadForAdmin;
      }
      setRooms(list);
      setRoomsErr(null);
      onUnreadChange?.(total);
      if (newSoundNeeded) {
        if (mode === 'ad_inquiry') playAdInquiryPanelSound();
        else playMessagesV2NewMessageSound();
      }
      initRef.current = true;
    } catch (e) {
      console.warn('[multichat] list error', e);
      setRoomsErr(e instanceof Error ? e.message : '다중채팅 목록 API를 불러오지 못했습니다.');
    }
  }, [enabled, onUnreadChange, mode, isAdInquiryRoom]);

  useEffect(() => {
    if (!enabled) return;
    void refreshRooms();
    const id = window.setInterval(refreshRooms, ADMIN_API_POLL_MS);
    return () => window.clearInterval(id);
  }, [enabled, refreshRooms]);

  /* 목록과 선택 방 동기화: 빈 목록·삭제된 방 ID면 폴링 404 방지 (draft 세션은 유지) */
  useEffect(() => {
    if (!open) return;
    if (isDraftRoomId(activeId)) return;
    if (visibleRooms.length === 0) {
      if (activeId) setActiveId(null);
      return;
    }
    if (!activeId || !visibleRooms.some((r) => r.id === activeId)) {
      setActiveId(visibleRooms[0].id);
    }
  }, [open, visibleRooms, activeId]);

  const abandonEmptyOrDraft = useCallback(async () => {
    if (isDraftRoomId(activeId)) {
      setPendingDraftMember(null);
      setActiveId(null);
      setDetail(null);
      setComposerText('');
      setComposerImage(undefined);
      return;
    }
    if (!activeId) return;
    const empty =
      (detail?.messages.length ?? 0) === 0 &&
      (activeRoom?.messageCount ?? detail?.room.messageCount ?? 0) === 0;
    if (empty) {
      try {
        await deleteMessagesV2Room(activeId);
      } catch {
        /* ignore — idempotent */
      }
    }
    setActiveId(null);
    setDetail(null);
    setComposerText('');
    setComposerImage(undefined);
  }, [activeId, activeRoom, detail]);

  const handlePanelClose = useCallback(() => {
    void abandonEmptyOrDraft().finally(() => {
      void refreshRooms();
      onClose();
    });
  }, [abandonEmptyOrDraft, onClose, refreshRooms]);

  /* ---------- detail ---------- */
  useEffect(() => {
    // 패널이 닫혀 있으면 방 상세를 조회하지 않는다.
    // (조회 시 서버가 adminLastReadAt 을 갱신 → 미읽음이 0 이 되어 알림음이 안 울림)
    if (!open || !activeId || isDraftRoomId(activeId)) {
      setDetail(null);
      setDetailErr(null);
      setDetailLoading(false);
      return;
    }
    let cancelled = false;
    let timer: number | null = null;
    const ac = new AbortController();
    const load = async (showLoading: boolean) => {
      try {
        if (showLoading) {
          setDetailLoading(true);
          setDetailErr(null);
        }
        const d = await fetchMessagesV2Room(activeId, ac.signal);
        if (cancelled) return;
        setDetail(d);
        setDetailErr(null);
      } catch (e) {
        if (cancelled) return;
        setDetailErr(e instanceof Error ? e.message : '불러오지 못했습니다.');
      } finally {
        if (!cancelled && showLoading) setDetailLoading(false);
      }
    };
    void load(true);
    timer = window.setInterval(() => void load(false), ADMIN_API_POLL_MS);
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      ac.abort();
    };
  }, [activeId, open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [detail?.messages.length]);

  /* ---------- typing (admin -> owner) ---------- */
  useEffect(() => {
    if (!activeId || isDraftRoomId(activeId) || activeRoom?.status !== 'open') return;
    const id = window.setTimeout(() => {
      void postMessagesV2Typing(activeId, { active: composerText.trim().length > 0 }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(id);
  }, [activeId, activeRoom?.status, composerText]);

  /* ---------- send ---------- */
  const handleSend = useCallback(async () => {
    if (!activeId) return;
    const text = composerText.trim();
    const img = composerImage;
    if (!text && !img) return;

    if (isDraftRoomId(activeId)) {
      if (!pendingDraftMember) return;
      setSending(true);
      try {
        const { roomId } = await adminStartMessagesV2Room({
          memberId: pendingDraftMember.memberId,
          memberName: pendingDraftMember.name || pendingDraftMember.memberId,
          tradeName: pendingDraftMember.tradeName,
        });
        const sent = await postMessagesV2AdminMessage(roomId, {
          text,
          imageDataUrl: img,
          senderName: ADMIN_DISPLAY_NAME,
        });
        setPendingDraftMember(null);
        setActiveId(roomId);
        setComposerText('');
        setComposerImage(undefined);
        try {
          const d = await fetchMessagesV2Room(roomId);
          setDetail(d);
        } catch (refreshErr) {
          console.warn('[AdminMultiChat] draft refresh after send failed', refreshErr);
          if (sent?.message) {
            setDetail({
              room: {
                id: roomId,
                ownerKind: 'member',
                ownerId: pendingDraftMember.memberId,
                ownerName: pendingDraftMember.name || pendingDraftMember.memberId,
                ownerTradeName: pendingDraftMember.tradeName || '',
                status: 'open',
                createdAt: sent.message.timestamp,
                updatedAt: sent.message.timestamp,
                closedAt: null,
                lastMessage: {
                  id: sent.message.id,
                  senderKind: sent.message.senderKind,
                  senderName: sent.message.senderName,
                  text: sent.message.text,
                  hasImage: !!sent.message.imageDataUrl,
                  timestamp: sent.message.timestamp,
                },
                messageCount: 1,
                unreadForAdmin: 0,
              },
              messages: [sent.message],
            });
          }
        }
        void refreshRooms();
      } catch (e) {
        void adminAlert(e instanceof Error ? e.message : '전송에 실패했습니다.', 'error');
      } finally {
        setSending(false);
      }
      return;
    }

    if (!activeRoom) return;
    if (activeRoom.status !== 'open') return;
    setSending(true);
    try {
      const sent = await postMessagesV2AdminMessage(activeId, {
        text,
        imageDataUrl: img,
        senderName: ADMIN_DISPLAY_NAME,
      });
      void postMessagesV2Typing(activeId, { active: false }).catch(() => {});
      setComposerText('');
      setComposerImage(undefined);
      try {
        const d = await fetchMessagesV2Room(activeId);
        setDetail(d);
      } catch (refreshErr) {
        console.warn('[AdminMultiChat] refresh after send failed', refreshErr);
        setDetail((prev) => {
          if (!prev || !sent?.message) return prev;
          const already = prev.messages.some((m) => m.id === sent.message.id);
          if (already) return prev;
          return {
            ...prev,
            messages: [...prev.messages, sent.message],
            room: {
              ...prev.room,
              updatedAt: sent.message.timestamp,
              messageCount: (prev.room.messageCount || prev.messages.length) + 1,
              lastMessage: {
                id: sent.message.id,
                senderKind: sent.message.senderKind,
                senderName: sent.message.senderName,
                text: sent.message.text,
                hasImage: !!sent.message.imageDataUrl,
                timestamp: sent.message.timestamp,
              },
            },
          };
        });
      }
      void refreshRooms();
    } catch (e) {
      void adminAlert(e instanceof Error ? e.message : '전송에 실패했습니다.', 'error');
    } finally {
      setSending(false);
    }
  }, [activeId, activeRoom, composerText, composerImage, pendingDraftMember, refreshRooms]);

  const handleClose = useCallback(async () => {
    if (!activeId) return;
    if (!(await adminConfirm('상담을 종료하시겠습니까? 이용자는 더 이상 메시지를 보낼 수 없습니다.'))) return;
    setSending(true);
    try {
      await closeMessagesV2Room(activeId, { farewell, senderName: ADMIN_DISPLAY_NAME });
      setEndOpen(false);
      const d = await fetchMessagesV2Room(activeId);
      setDetail(d);
      void refreshRooms();
    } catch (e) {
      void adminAlert(e instanceof Error ? e.message : '종료에 실패했습니다.', 'error');
    } finally {
      setSending(false);
    }
  }, [activeId, farewell, refreshRooms]);

  const handleLeave = useCallback(async () => {
    if (!activeId) return;
    if (isDraftRoomId(activeId)) {
      await abandonEmptyOrDraft();
      return;
    }
    const empty = (detail?.messages.length ?? 0) === 0 && (activeRoom?.messageCount ?? 0) === 0;
    if (empty) {
      try {
        await deleteMessagesV2Room(activeId);
        setActiveId(null);
        setDetail(null);
        void refreshRooms();
      } catch (e) {
        void adminAlert(e instanceof Error ? e.message : '삭제에 실패했습니다.', 'error');
      }
      return;
    }
    if (!(await adminConfirm('이 채팅방을 삭제하고 나가시겠습니까? (복구 불가)'))) return;
    try {
      await deleteMessagesV2Room(activeId);
      setActiveId(null);
      setDetail(null);
      void refreshRooms();
    } catch (e) {
      void adminAlert(e instanceof Error ? e.message : '삭제에 실패했습니다.', 'error');
    }
  }, [activeId, activeRoom, detail, abandonEmptyOrDraft, refreshRooms]);

  /* ---------- 회원 검색 ---------- */
  useEffect(() => {
    if (!memberSearchOpen) return;
    const q = memberQuery.trim();
    if (!q) {
      setMemberHits([]);
      return;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      setMemberSearchLoading(true);
      try {
        const items = await searchMembersForMessagesV2(q);
        if (!cancelled) setMemberHits(items);
      } catch {
        if (!cancelled) setMemberHits([]);
      } finally {
        if (!cancelled) setMemberSearchLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [memberQuery, memberSearchOpen]);

  const onPickFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 1.5 * 1024 * 1024) {
      void adminAlert('1.5MB 이하 이미지를 첨부해 주세요.', 'info');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setComposerImage(String(reader.result || ''));
    reader.readAsDataURL(file);
  }, []);

  const startWithMember = useCallback(
    (m: { memberId: string; name: string; tradeName?: string }) => {
      setMemberSearchOpen(false);
      setMemberQuery('');
      setMemberHits([]);
      setPendingDraftMember({
        memberId: m.memberId,
        name: m.name || m.memberId,
        tradeName: m.tradeName,
      });
      setActiveId(draftRoomId(m.memberId));
      setDetail(null);
      setDetailErr(null);
      setComposerText('');
      setComposerImage(undefined);
    },
    [],
  );

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return visibleRooms;
    return visibleRooms.filter((r) => {
      const hay = `${r.ownerName || ''} ${r.ownerTradeName || ''} ${r.ownerId}`.toLowerCase();
      return hay.includes(q);
    });
  }, [visibleRooms, search]);

  if (!open) return null;

  const composerLocked = isDraftSession ? false : activeRoom?.status !== 'open';

  return (
    <div className="ilk-mcv2-overlay" onClick={(e) => e.target === e.currentTarget && handlePanelClose()}>
      <div className="ilk-mcv2-shell">
        {/* HUD 코너 브라켓 */}
        <span className="ilk-mcv2-corner ilk-mcv2-corner--tl" aria-hidden />
        <span className="ilk-mcv2-corner ilk-mcv2-corner--tr" aria-hidden />
        <span className="ilk-mcv2-corner ilk-mcv2-corner--bl" aria-hidden />
        <span className="ilk-mcv2-corner ilk-mcv2-corner--br" aria-hidden />
        <div className="ilk-mcv2-scan" aria-hidden>
          <span />
        </div>

        {/* ─────────────── 좌측: 보낸 사람 카드 목록 ─────────────── */}
        <aside className="ilk-mcv2-aside">
          <div className="ilk-mcv2-aside-head">
            <div className="ilk-mcv2-title-row">
              <span className="ilk-mcv2-title-pill">
                <Sparkles size={11} /> CHAT
              </span>
              <span className="ilk-mcv2-title-meta">MULTI · V2</span>
            </div>
            <h2 className="ilk-mcv2-title-bar">{mode === 'ad_inquiry' ? '광고문의 다중채팅상담' : '다중 채팅 상담'}</h2>
            <p className="ilk-mcv2-title-sub">
              {mode === 'ad_inquiry' ? '광고 배너 문의 전용 · 운영관리자 채널' : '실시간 회원 상담 · 운영관리자 채널'}
            </p>
            <div className="ilk-mcv2-status-row">
              <span className="ilk-mcv2-status-dot" />
              <span>SYSTEM ONLINE · {ADMIN_DISPLAY_NAME}</span>
            </div>

            <div className="ilk-mcv2-search">
              <Search size={14} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="이름·상호·회원번호 검색"
              />
            </div>
            {mode !== 'ad_inquiry' ? (
              <button
                type="button"
                className="ilk-mcv2-side-action"
                onClick={() => setMemberSearchOpen((v) => !v)}
              >
                <UserPlus size={14} /> 회원에게 메시지 보내기
              </button>
            ) : null}

            {mode !== 'ad_inquiry' && memberSearchOpen && (
              <div className="ilk-mcv2-member-pop">
                <input
                  className="ilk-mcv2-member-input"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="회원명·상호·전화번호"
                />
                <div className="ilk-mcv2-member-list">
                  {memberSearchLoading ? (
                    <p style={{ fontSize: 12, textAlign: 'center', color: 'rgba(196,181,253,0.7)', fontWeight: 700 }}>
                      검색 중…
                    </p>
                  ) : memberQuery.trim() && memberHits.length === 0 ? (
                    <p style={{ fontSize: 12, textAlign: 'center', color: 'rgba(196,181,253,0.6)', fontWeight: 700 }}>
                      결과가 없습니다.
                    </p>
                  ) : (
                    memberHits.map((h) => (
                      <button
                        key={h.memberId}
                        type="button"
                        className="ilk-mcv2-member-item"
                        onClick={() => startWithMember(h)}
                      >
                        <p className="ilk-mcv2-member-name">
                          {h.name || h.memberId}
                          {h.tradeName ? (
                            <span style={{ color: '#c4b5fd', marginLeft: 6 }}>· {h.tradeName}</span>
                          ) : null}
                        </p>
                        <p className="ilk-mcv2-member-meta">{h.memberId}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="ilk-mcv2-list">
            {roomsErr ? (
              <div
                style={{
                  margin: '8px 10px 12px',
                  border: '1px solid rgba(244,63,94,0.45)',
                  background: 'rgba(127,29,29,0.32)',
                  color: '#fecaca',
                  borderRadius: 10,
                  padding: '9px 10px',
                  fontSize: 11.5,
                  lineHeight: 1.4,
                  fontWeight: 700,
                }}
              >
                {roomsErr}
              </div>
            ) : null}
            {filteredRooms.length === 0 ? (
              <div className="ilk-mcv2-empty">
                <MessageCircle size={30} style={{ marginBottom: 10, color: 'rgba(165,243,252,0.45)' }} />
                <p style={{ fontSize: 14, fontWeight: 800, color: '#ffffff' }}>아직 대화가 없습니다.</p>
                <p style={{ fontSize: 12.5, marginTop: 8, color: 'rgba(186,230,253,0.65)' }}>
                  회원에게 직접 메시지를 보내려면 위의
                  <span style={{ fontWeight: 900, color: '#c4b5fd' }}> 회원에게 메시지 보내기</span>를 사용하세요.
                </p>
              </div>
            ) : (
              filteredRooms.map((r) => {
                const isActive = r.id === activeId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setActiveId(r.id)}
                    className={`ilk-mcv2-row${isActive ? ' ilk-mcv2-row--active' : ''}${
                      r.status === 'closed' ? ' ilk-mcv2-row--closed' : ''
                    }`}
                  >
                    {/* 사진 / 이니셜 아바타 */}
                    <OwnerAvatar name={r.ownerName || r.ownerId} photoUrl={r.ownerPhotoUrl}>
                      {r.unreadForAdmin > 0 && (
                        <span className="ilk-mcv2-badge-unread">
                          {r.unreadForAdmin > 9 ? '9+' : r.unreadForAdmin}
                        </span>
                      )}
                    </OwnerAvatar>

                    {/* 회원 정보 본문 */}
                    <div className="ilk-mcv2-row-main">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                        <p className="ilk-mcv2-row-name">{r.ownerName || '회원'}</p>
                        <span className="ilk-mcv2-row-time">{fmtTimeShort(r.updatedAt)}</span>
                      </div>
                      <p className="ilk-mcv2-row-memberno">회원번호 · {r.ownerId}</p>
                      {r.ownerTradeName ? (
                        <p className="ilk-mcv2-row-trade">{r.ownerTradeName}</p>
                      ) : null}
                      <p className="ilk-mcv2-row-preview">
                        {r.lastMessage?.text || (r.lastMessage?.hasImage ? '[사진]' : '대화를 시작해 보세요')}
                      </p>
                      <div className="ilk-mcv2-row-tags">
                        <span className="ilk-mcv2-tag ilk-mcv2-tag--member">{mode === 'ad_inquiry' ? '광고문의' : '회원'}</span>
                        <span className={`ilk-mcv2-tag ${r.status === 'open' ? 'ilk-mcv2-tag--open' : 'ilk-mcv2-tag--closed'}`}>
                          {r.status === 'open' ? '진행' : '종료'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ─────────────── 우측: 메시지 ─────────────── */}
        <section className="ilk-mcv2-main">
          <header className="ilk-mcv2-main-head">
            {activeRoom || isDraftSession ? (
              <OwnerAvatar
                name={headerOwnerName || headerOwnerId}
                photoUrl={activeRoom?.ownerPhotoUrl}
                className="ilk-mcv2-main-icon"
              />
            ) : (
              <div className="ilk-mcv2-main-icon">
                <User size={26} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h3 className="ilk-mcv2-main-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '60%', margin: 0 }}>
                  {headerOwnerName}
                </h3>
                {headerTradeName && (
                  <span className="ilk-mcv2-main-trade">{headerTradeName}</span>
                )}
                {(activeRoom || isDraftSession) && (
                  <span className="ilk-mcv2-tag ilk-mcv2-tag--member">{mode === 'ad_inquiry' ? '광고문의' : '회원'}</span>
                )}
                {activeRoom?.status === 'closed' && (
                  <span className="ilk-mcv2-tag ilk-mcv2-tag--closed">종료</span>
                )}
                {isDraftSession && (
                  <span className="ilk-mcv2-tag ilk-mcv2-tag--open">작성 중</span>
                )}
                <span className="ilk-mcv2-main-admin">
                  <ShieldCheck size={14} /> {ADMIN_DISPLAY_NAME}
                </span>
              </div>
              {(activeRoom || isDraftSession) && headerOwnerId && (
                <span className="ilk-mcv2-main-memberno">회원번호 · {headerOwnerId}</span>
              )}
              <p className="ilk-mcv2-main-id">
                {activeRoom
                  ? `세션 · ${activeRoom.id}`
                  : isDraftSession
                    ? '메시지를 보내면 채팅방이 개설됩니다.'
                    : '좌측 목록에서 회원을 선택하거나 회원 검색으로 새 대화를 시작하세요.'}
              </p>
              {(activeRoom || isDraftSession) && (
                <div className="ilk-mcv2-action-row">
                  <button
                    type="button"
                    disabled={!activeRoom || activeRoom.status !== 'open'}
                    onClick={() => setEndOpen(true)}
                    className="ilk-mcv2-btn ilk-mcv2-btn--end"
                  >
                    <PhoneOff size={12} /> 상담 종료
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLeave()}
                    className="ilk-mcv2-btn ilk-mcv2-btn--leave"
                  >
                    <LogOut size={12} /> 방 나가기
                  </button>
                </div>
              )}
            </div>
            <button type="button" onClick={handlePanelClose} className="ilk-mcv2-btn ilk-mcv2-btn--close" aria-label="닫기">
              <X size={15} />
            </button>
          </header>

          <div ref={scrollRef} className="ilk-mcv2-feed">
            {!activeRoom && !isDraftSession ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  height: '100%',
                  color: 'rgba(186,230,253,0.65)',
                }}
              >
                <div
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 26,
                    background: 'linear-gradient(135deg, rgba(34,211,238,0.25), rgba(168,85,247,0.25))',
                    border: '1px solid rgba(165,243,252,0.45)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#a5f3fc',
                    boxShadow: '0 12px 32px rgba(34,211,238,0.25), inset 0 0 14px rgba(168,85,247,0.18)',
                  }}
                >
                  <MessageCircle size={34} />
                </div>
                <p style={{ fontSize: 17, fontWeight: 900, color: '#ffffff', textShadow: '0 0 12px rgba(34,211,238,0.35)' }}>
                  대화를 선택해 주세요
                </p>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'rgba(186,230,253,0.7)' }}>
                  좌측 목록에서 보낸 사람을 선택하세요.
                </p>
              </div>
            ) : detailLoading && !detail && !isDraftSession ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  color: '#a5f3fc',
                  fontWeight: 700,
                }}
              >
                <Loader2 size={20} className="animate-spin" style={{ marginRight: 8 }} /> 불러오는 중…
              </div>
            ) : detailErr && !detail ? (
              <p
                style={{
                  border: '1px solid rgba(244,63,94,0.4)',
                  background: 'rgba(244,63,94,0.12)',
                  color: '#fda4af',
                  padding: 14,
                  borderRadius: 14,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {detailErr}
              </p>
            ) : (isDraftSession || (detail && detail.messages.length === 0)) ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  height: '100%',
                  color: 'rgba(186,230,253,0.65)',
                }}
              >
                <div
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 26,
                    background: 'linear-gradient(135deg, rgba(34,211,238,0.25), rgba(168,85,247,0.25))',
                    border: '1px solid rgba(165,243,252,0.45)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#a5f3fc',
                    boxShadow: '0 12px 32px rgba(34,211,238,0.25), inset 0 0 14px rgba(168,85,247,0.18)',
                  }}
                >
                  <MessageCircle size={34} />
                </div>
                <p style={{ fontSize: 15, fontWeight: 800, color: '#ffffff' }}>
                  {isDraftSession ? '첫 메시지를 보내면 채팅방이 개설됩니다.' : '아직 대화가 없습니다.'}
                </p>
                <p style={{ fontSize: 12, fontWeight: 600, color: 'rgba(186,230,253,0.7)' }}>
                  입력 없이 나가면 채팅방이 생성되지 않습니다.
                </p>
              </div>
            ) : (
              detail?.messages.map((m: MessagesV2Message) => {
                const fromAdmin = m.senderKind === 'admin';
                return (
                  <div key={m.id} className={`ilk-mcv2-msg-row ${fromAdmin ? 'ilk-mcv2-msg-row--admin' : 'ilk-mcv2-msg-row--owner'}`}>
                    <div className={`ilk-mcv2-bubble ${fromAdmin ? 'ilk-mcv2-bubble--admin' : 'ilk-mcv2-bubble--owner'}`}>
                      {m.text ? <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.text}</p> : null}
                      {m.imageDataUrl ? (
                        <img
                          src={m.imageDataUrl}
                          alt=""
                          style={{
                            marginTop: m.text ? 8 : 0,
                            maxHeight: 240,
                            maxWidth: '100%',
                            borderRadius: 12,
                            objectFit: 'contain',
                            border: '1px solid rgba(255,255,255,0.5)',
                          }}
                        />
                      ) : null}
                    </div>
                    <span className="ilk-mcv2-msg-meta">
                      {m.senderName} · {fmtTime(m.timestamp)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {activeRoom?.status === 'closed' && (
            <div className="ilk-mcv2-banner ilk-mcv2-banner--closed">
              종료된 상담입니다. 동일 회원이 새 메시지를 보내면 자동으로 새 채팅방이 생성됩니다.
            </div>
          )}
          {activeRoom?.status === 'open' && detail?.typing?.owner ? (
            <div className="ilk-mcv2-banner" style={{ background: 'rgba(16,185,129,0.18)', borderColor: 'rgba(16,185,129,0.38)', color: '#d1fae5' }}>
              회원이 메시지를 입력 중입니다…
            </div>
          ) : null}

          {(activeRoom || isDraftSession) && !composerLocked && (
            <footer className="ilk-mcv2-composer">
              {composerImage ? (
                <div className="ilk-mcv2-attach">
                  <img src={composerImage} alt="" />
                  <button
                    type="button"
                    onClick={() => setComposerImage(undefined)}
                    className="ilk-mcv2-btn"
                  >
                    첨부 취소
                  </button>
                </div>
              ) : null}
              {emojiOpen && (
                <div className="ilk-mcv2-emoji-pop">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                    {CHAT_EMOJI_CATEGORIES.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setEmojiCat(c.key)}
                        className="ilk-mcv2-btn"
                        style={{
                          padding: '4px 8px',
                          background:
                            emojiCat === c.key
                              ? 'linear-gradient(135deg, rgba(99,102,241,0.15), rgba(139,92,246,0.15))'
                              : 'white',
                          color: emojiCat === c.key ? 'rgb(99,102,241)' : 'rgb(71,85,105)',
                          borderColor: emojiCat === c.key ? 'rgb(99,102,241)' : 'rgba(148,163,184,0.4)',
                        }}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8,1fr)', gap: 4, maxHeight: 180, overflowY: 'auto' }}>
                    {splitEmojiGraphemes(
                      CHAT_EMOJI_CATEGORIES.find((c) => c.key === emojiCat)?.chars ?? '',
                    ).map((ch, i) => (
                      <button
                        key={`${emojiCat}-${i}`}
                        type="button"
                        onClick={() => {
                          setComposerText((t) => `${t}${ch}`);
                          setEmojiOpen(false);
                        }}
                        style={{
                          fontSize: 20,
                          padding: 6,
                          borderRadius: 8,
                          background: 'transparent',
                          border: '1px solid transparent',
                          color: 'inherit',
                          cursor: 'pointer',
                        }}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="ilk-mcv2-input-stack">
                <div className="ilk-mcv2-composer-tools">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="ilk-mcv2-tool"
                    title="사진 첨부"
                  >
                    <ImageIcon size={18} />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void onPickFile(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((v) => !v)}
                    className={`ilk-mcv2-tool${emojiOpen ? ' ilk-mcv2-tool--on' : ''}`}
                    title="이모티콘"
                  >
                    <Smile size={18} />
                  </button>
                </div>
                <textarea
                  className="ilk-mcv2-input"
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value.slice(0, MAX_TEXT))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder="운영관리자 응답을 입력하세요. Enter 전송 · Shift+Enter 줄바꿈"
                  rows={2}
                />
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={sending || (!composerText.trim() && !composerImage)}
                  className="ilk-mcv2-send"
                >
                  {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  전송
                </button>
              </div>
              <p style={{ marginTop: 8, fontSize: 11, color: 'rgb(148,163,184)', fontWeight: 600 }}>
                {ADMIN_DISPLAY_NAME} · 메시지 V2
              </p>
            </footer>
          )}

          {endOpen && activeRoom && (
            <div className="ilk-mcv2-end-modal-overlay">
              <div className="ilk-mcv2-end-modal">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#ffffff' }}>
                  <Zap size={17} style={{ color: '#fbbf24' }} />
                  <h4 style={{ margin: 0, fontSize: 17, fontWeight: 900, letterSpacing: '0.02em' }}>상담 종료</h4>
                </div>
                <p style={{ marginTop: 10, marginBottom: 14, fontSize: 13, color: 'rgba(186,230,253,0.78)', lineHeight: 1.65 }}>
                  마감 인사를 보내고 채팅방을 종료합니다. 종료 후 회원은 메시지 입력이 불가하며, 새 문의 시 자동으로
                  새 채팅방이 생성됩니다.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {FAREWELL_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setFarewell(p)}
                      className="ilk-mcv2-btn"
                    >
                      {p.length > 22 ? `${p.slice(0, 22)}…` : p}
                    </button>
                  ))}
                </div>
                <textarea
                  value={farewell}
                  onChange={(e) => setFarewell(e.target.value)}
                  rows={3}
                  className="ilk-mcv2-input"
                  style={{ marginBottom: 14 }}
                  placeholder="마감 인사 (선택)"
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setEndOpen(false)}
                    className="ilk-mcv2-btn ilk-mcv2-btn--leave"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleClose()}
                    className="ilk-mcv2-send"
                  >
                    {sending ? '처리 중…' : '인사말 전송 후 종료'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminMultiChatPanel;

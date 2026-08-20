import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ImagePlus, MessageCircle, Send, Smile, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { AppView } from '../../../types';
import { ensureMessagesV2Room, postOwnerMessage } from '../../../services/api/messagesV2Api';
import { getApiBaseUrl } from '../../../services/api/apiConfig';
import { menuScopedLocalKey } from '../../../services/storage/menuScopedStorage';

const FAB_SIZE = 56;
const LS_LEFT = 'ilkkun_site_inbox_fab_left';
const LS_BOTTOM = 'ilkkun_site_inbox_fab_bottom';

function fabStorageKeys(scopeKey: string | undefined) {
  const s = String(scopeKey || '').trim();
  if (s) {
    return {
      left: menuScopedLocalKey(s, 'site_inbox_fab_left'),
      bottom: menuScopedLocalKey(s, 'site_inbox_fab_bottom'),
    };
  }
  return { left: LS_LEFT, bottom: LS_BOTTOM };
}
const DRAG_THRESHOLD_PX = 8;

const GUEST_INBOX_EMOJIS = [
  '😀', '😃', '😄', '😁', '😅', '😂', '🙂', '😊', '😍', '🥰',
  '😘', '🙏', '👍', '👏', '💪', '🔥', '✨', '❤️', '🎉', '👋',
];

async function compressImageFile(file: File, maxW = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('image'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
/** 비회원 1회 문의용 ID — 이 창에 대화를 쌓지 않고, 전송·창을 열 때마다 새 스레드 */
function newEphemeralGuestSiteInboxId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `guest_${crypto.randomUUID()}`;
  }
  return `guest_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function clampFabPosition(left: number, bottom: number): { left: number; bottom: number } {
  const m = 6;
  const w = typeof window !== 'undefined' ? window.innerWidth : 400;
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  return {
    left: Math.min(Math.max(m, left), Math.max(m, w - FAB_SIZE - m)),
    bottom: Math.min(Math.max(m, bottom), Math.max(m, h - FAB_SIZE - m)),
  };
}

function loadFabPosition(scopeKey: string | undefined): { left: number; bottom: number } {
  const fallback = clampFabPosition(16, 72);
  if (typeof window === 'undefined') return fallback;
  try {
    const keys = fabStorageKeys(scopeKey);
    const l = parseInt(localStorage.getItem(keys.left) || '', 10);
    const b = parseInt(localStorage.getItem(keys.bottom) || '', 10);
    if (Number.isFinite(l) && Number.isFinite(b)) return clampFabPosition(l, b);
  } catch {
    /* ignore */
  }
  return fallback;
}

type DragRef = {
  pointerId: number;
  startX: number;
  startY: number;
  origLeft: number;
  origBottom: number;
  dragged: boolean;
};

function viewLabel(v: AppView): string {
  const map: Partial<Record<AppView, string>> = {
    [AppView.MOBILE_LOGIN]: '로그인',
    [AppView.MOBILE_ROLE_SELECT]: '회원유형',
    [AppView.MOBILE_SIGNUP]: '가입',
    [AppView.MOBILE_DASHBOARD]: '홈',
    [AppView.MOBILE_JOB_POSTING]: '구인등',
    [AppView.MOBILE_JOB_HISTORY]: '이용내역',
    [AppView.MOBILE_NOTICE]: '공지',
    [AppView.MOBILE_SETTINGS]: '설정',
    [AppView.MOBILE_MY_INFO]: '내정보',
    [AppView.MOBILE_EDIT_PROFILE]: '프로필수정',
    [AppView.MOBILE_PAYMENT]: '결재',
    [AppView.MOBILE_COMMUNITY]: '커뮤니티',
    [AppView.MOBILE_TRADE_CHAT]: '운영채팅',
    [AppView.MOBILE_MATDAEMAT]: '맛대맛',
    [AppView.MOBILE_SPLASH]: '스플래시',
    [AppView.ADMIN_DASHBOARD]: '관리자',
    [AppView.ADMIN_MONITOR]: '관제',
  };
  return map[v] || String(v);
}

type MobileSiteInboxFabProps = {
  activeView: AppView;
  /** `MobileApp`의 `listPageStorageLabel` — 화면마다 FAB 위치가 덮어쓰이지 않게 분리 */
  storageScopeKey?: string;
  onMemberOpenAdminChat?: () => void;
  hideFab?: boolean;
  /** 밝은 배경(커뮤니티 등)에서 FAB 대비 강화 */
  fabTone?: 'default' | 'light';
  /** 운영관리자 상담 미읽음 수 — 배지 표시 */
  unreadCount?: number;
};

const MobileSiteInboxFab: React.FC<MobileSiteInboxFabProps> = ({
  activeView,
  storageScopeKey,
  onMemberOpenAdminChat,
  hideFab,
  fabTone = 'default',
  unreadCount = 0,
}) => {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [guestText, setGuestText] = useState('');
  const [guestSending, setGuestSending] = useState(false);
  const [guestPendingImage, setGuestPendingImage] = useState<string | null>(null);
  const [guestShowEmoji, setGuestShowEmoji] = useState(false);
  /** 비회원: 모달을 열 때·전송 성공 후마다 바뀌는 1회성 스레드 ID */
  const [guestClientId, setGuestClientId] = useState('');
  const [guestSendSuccessOpen, setGuestSendSuccessOpen] = useState(false);
  const guestFileRef = useRef<HTMLInputElement>(null);
  const fabPosRef = useRef(loadFabPosition(storageScopeKey));
  const [fabPos, setFabPosState] = useState(() => ({ ...fabPosRef.current }));
  const dragRef = useRef<DragRef | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const setFabPos = useCallback((next: { left: number; bottom: number }) => {
    const c = clampFabPosition(next.left, next.bottom);
    fabPosRef.current = c;
    setFabPosState(c);
  }, []);

  useEffect(() => {
    const onResize = () => setFabPos({ ...fabPosRef.current });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setFabPos]);

  useEffect(() => {
    const p = loadFabPosition(storageScopeKey);
    fabPosRef.current = p;
    setFabPosState(p);
  }, [activeView, storageScopeKey]);

  /** 문의 창을 열 때마다 새 1회용 ID — 비회원 정책상 보낸 내역은 유지하지 않음 */
  useEffect(() => {
    if (!open) return;
    setGuestClientId(newEphemeralGuestSiteInboxId());
    setGuestText('');
    setGuestPendingImage(null);
    setGuestShowEmoji(false);
    setLoadErr(null);
  }, [open]);

  const onGuestSendInquiry = useCallback(async () => {
    const t = guestText.trim();
    if ((!t && !guestPendingImage) || !getApiBaseUrl() || !guestClientId) return;
    setGuestSending(true);
    try {
      const created = await ensureMessagesV2Room({
        ownerKind: 'guest',
        ownerId: guestClientId,
        ownerName: '비회원',
      });
      const tagged = `[${viewLabel(activeView)}] ${t}`.trim();
      await postOwnerMessage({
        roomId: created.roomId,
        ownerId: guestClientId,
        ownerToken: created.ownerToken,
        text: tagged,
        imageDataUrl: guestPendingImage || undefined,
        senderName: '비회원',
      });
      setGuestText('');
      setGuestPendingImage(null);
      setGuestShowEmoji(false);
      setLoadErr(null);
      // 비회원은 모달 닫고 다음 전송은 새 ID로
      setGuestClientId(newEphemeralGuestSiteInboxId());
      setOpen(false);
      setGuestSendSuccessOpen(true);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : '전송에 실패했습니다.');
    } finally {
      setGuestSending(false);
    }
  }, [guestText, guestPendingImage, activeView, guestClientId]);

  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [open]);

  const isMember = !!auth.isAuthenticated && !!auth.user?.id;

  const openFabAction = useCallback(() => {
    if (isMember) onMemberOpenAdminChat?.();
    else setOpen(true);
  }, [isMember, onMemberOpenAdminChat]);

  const persistFabPos = useCallback(() => {
    const { left, bottom } = fabPosRef.current;
    const keys = fabStorageKeys(storageScopeKey);
    try {
      localStorage.setItem(keys.left, String(Math.round(left)));
      localStorage.setItem(keys.bottom, String(Math.round(bottom)));
    } catch {
      /* ignore */
    }
  }, [storageScopeKey]);

  const onFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: fabPosRef.current.left,
      origBottom: fabPosRef.current.bottom,
      dragged: false,
    };
  };

  const onFabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) d.dragged = true;
    if (!d.dragged) return;
    setFabPos({
      left: d.origLeft + dx,
      bottom: d.origBottom - dy,
    });
  };

  const endFabPointer = (e: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    dragRef.current = null;
    if (cancelled) return;
    if (d.dragged) {
      persistFabPos();
      return;
    }
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (dist <= DRAG_THRESHOLD_PX) openFabAction();
  };

  if (hideFab) return null;
  // 메시지 기능은 로그인 회원 전용 — 비회원에게는 FAB 자체를 숨김
  if (!isMember) return null;

  const portalEl =
    typeof document !== 'undefined' ? document.getElementById('ilkkun-portal-root') ?? document.body : null;
  if (!portalEl) return null;

  const onGuestPickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 12 * 1024 * 1024) {
      setLoadErr('12MB 이하 이미지를 선택해 주세요.');
      return;
    }
    try {
      setGuestPendingImage(await compressImageFile(file));
      setLoadErr(null);
    } catch {
      setLoadErr('이미지를 불러올 수 없습니다.');
    }
  };

  const fabButtonClass =
    fabTone === 'light'
      ? 'pointer-events-auto fixed z-[221] flex select-none items-center justify-center rounded-2xl border-2 border-indigo-600 bg-white shadow-[0_8px_28px_rgba(79,70,229,0.38),0_0_0_1px_rgba(99,102,241,0.15)_inset] touch-none active:scale-[0.97]'
      : 'pointer-events-auto fixed z-[221] flex select-none items-center justify-center rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-br from-slate-950/98 via-slate-900/95 to-black shadow-[0_10px_32px_rgba(0,0,0,0.5),0_0_0_1px_rgba(212,175,55,0.2)_inset] backdrop-blur-md touch-none';
  const fabIconClass =
    fabTone === 'light'
      ? 'h-6 w-6 text-indigo-600'
      : 'h-6 w-6 text-amber-100/95 drop-shadow-[0_0_10px_rgba(212,175,55,0.35)]';

  const fabButton = (
    <button
      type="button"
      onPointerDown={onFabPointerDown}
      onPointerMove={onFabPointerMove}
      onPointerUp={(e) => endFabPointer(e, false)}
      onPointerCancel={(e) => endFabPointer(e, true)}
      className={fabButtonClass}
      style={{
        left: fabPos.left,
        bottom: fabPos.bottom,
        width: FAB_SIZE,
        height: FAB_SIZE,
        touchAction: 'none',
      }}
      aria-label={isMember ? '운영관리자와 채팅(드래그로 위치 이동)' : 'PC 관리자에게 문의 보내기(드래그로 위치 이동)'}
    >
      <MessageCircle className={fabIconClass} strokeWidth={1.85} />
      {isMember && unreadCount > 0 ? (
        <span
          className="pointer-events-none absolute -right-1.5 -top-1.5 inline-flex min-h-[20px] min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-black leading-none text-white shadow-md"
          aria-label={`읽지 않은 운영관리자 메시지 ${unreadCount}건`}
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      ) : null}
    </button>
  );

  return (
    <>
      {createPortal(fabButton, portalEl)}

      {guestSendSuccessOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[235] flex items-center justify-center bg-black/65 px-5 backdrop-blur-md"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ilkkun-guest-send-success-title"
              onClick={() => setGuestSendSuccessOpen(false)}
            >
              <div
                className="relative w-full max-w-[min(22rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-white/[0.12] bg-gradient-to-b from-slate-900 via-slate-950 to-black shadow-[0_24px_80px_rgba(0,0,0,0.75),0_0_0_1px_rgba(255,255,255,0.04)_inset]"
                onClick={(ev) => ev.stopPropagation()}
              >
                <div className="pointer-events-none absolute -right-16 -top-24 h-48 w-48 rounded-full bg-cyan-500/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 -left-12 h-44 w-44 rounded-full bg-violet-600/25 blur-3xl" />
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-300/50 to-transparent" />
                <div className="relative px-6 pb-6 pt-8 text-center">
                  <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-500/25 to-cyan-600/20 shadow-[0_0_32px_rgba(52,211,153,0.25)]">
                    <CheckCircle2 className="h-9 w-9 text-emerald-300" strokeWidth={1.75} aria-hidden />
                  </div>
                  <div className="mb-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
                    <Sparkles className="h-3.5 w-3.5 text-amber-200/80" aria-hidden />
                    전송 완료
                  </div>
                  <h2
                    id="ilkkun-guest-send-success-title"
                    className="text-lg font-bold leading-snug tracking-tight text-white"
                  >
                    메세지가 전송 되었습니다
                  </h2>
                  <p className="mt-3 text-[12px] leading-relaxed text-white/50">
                    PC 관리자 <span className="font-semibold text-white/70">다중채팅 상담</span>으로 전달되었습니다. 비회원 문의는
                    이 기기에 남지 않으며, 다음 문의는 새 입력창에서 보내실 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => setGuestSendSuccessOpen(false)}
                    className="mt-7 w-full rounded-xl bg-gradient-to-r from-teal-600/90 via-cyan-700 to-violet-700 py-3.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 active:scale-[0.99]"
                  >
                    확인
                  </button>
                </div>
              </div>
            </div>,
            portalEl,
          )
        : null}

      {open && portalEl
        ? createPortal(
            <div
              className="fixed inset-0 z-[230] flex items-end justify-center bg-black/70 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-10 backdrop-blur-sm sm:items-center"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ilkkun-site-inbox-title"
              onClick={() => setOpen(false)}
            >
              <div
                className="relative flex h-[min(88vh,640px)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 via-slate-950 to-black shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
                onClick={(ev) => ev.stopPropagation()}
              >
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent" />
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 pb-3 pt-4">
                  <div>
                    <h2 id="ilkkun-site-inbox-title" className="text-base font-bold tracking-tight text-white">
                      PC 관리자에게 문의
                    </h2>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/45">
                      비회원 문의는 <span className="font-semibold text-amber-100/90">1회 전송</span>만 가능합니다(사진·이모티콘 포함).
                      전송 후 이 창에는 내용이 남지 않으며, 창을 닫았다 다시 열면{' '}
                      <span className="font-semibold text-white/60">항상 새 입력창</span>입니다. PC 관리자{' '}
                      <span className="font-semibold text-white/60">다중채팅상담</span>으로만 전달됩니다. 로그인 회원은 채팅 화면에서
                      운영자와 주고받기 할 수 있습니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-full p-2 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="닫기"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="shrink-0 border-b border-white/10 px-4 py-2">
                  <div className="rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-[11px] text-white/55">
                    이번 문의 ID:{' '}
                    <span className="font-mono text-[10px] text-cyan-100/80">{guestClientId || '…'}</span>
                    <span className="mx-1.5 text-white/25">·</span>
                    화면: <span className="text-white/70">{viewLabel(activeView)}</span>
                  </div>
                </div>

                <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
                  {!getApiBaseUrl() ? (
                    <p className="text-center text-[12px] text-amber-200/80">
                      API 주소가 없습니다. Vite 개발 서버는 <code className="rounded bg-black/40 px-1">/api</code> 프록시를
                      사용합니다.
                    </p>
                  ) : loadErr ? (
                    <p className="text-center text-[12px] text-rose-200/90">{loadErr}</p>
                  ) : (
                    <p className="py-6 text-center text-[12px] text-white/40">
                      아래에 입력한 뒤 <span className="font-semibold text-white/55">문의 보내기</span>를 누르면 PC 관리자 다중채팅 상담으로
                      1회 전달됩니다. 비회원 문의는 이 창에 쌓이지 않으며, 답장은 받지 않습니다.
                    </p>
                  )}
                </div>

                <div className="shrink-0 space-y-2 border-t border-white/10 px-4 py-3">
                  <input ref={guestFileRef} type="file" accept="image/*" className="hidden" onChange={onGuestPickImage} />
                  {guestPendingImage ? (
                    <div className="relative overflow-hidden rounded-xl border border-white/10">
                      <img src={guestPendingImage} alt="" className="max-h-36 w-full object-contain" />
                      <button
                        type="button"
                        onClick={() => setGuestPendingImage(null)}
                        className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-1 text-[10px] font-bold text-white"
                      >
                        첨부 취소
                      </button>
                    </div>
                  ) : null}
                  {guestShowEmoji ? (
                    <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/30 p-2">
                      {GUEST_INBOX_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          className="rounded-lg px-2 py-1 text-lg leading-none hover:bg-white/10"
                          onClick={() => {
                            setGuestText((prev) => `${prev}${em}`);
                            setGuestShowEmoji(false);
                          }}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => guestFileRef.current?.click()}
                      disabled={guestSending}
                      className="rounded-xl border border-white/12 p-2.5 text-white/70 hover:bg-white/10 disabled:opacity-40"
                      aria-label="사진 첨부"
                    >
                      <ImagePlus size={20} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestShowEmoji((v) => !v)}
                      disabled={guestSending}
                      className="rounded-xl border border-white/12 p-2.5 text-white/70 hover:bg-white/10 disabled:opacity-40"
                      aria-label="이모티콘"
                    >
                      <Smile size={20} />
                    </button>
                  </div>
                  <textarea
                    value={guestText}
                    onChange={(e) => setGuestText(e.target.value)}
                    rows={3}
                    maxLength={800}
                    placeholder="문의 내용을 입력하세요…"
                    disabled={guestSending}
                    className="w-full resize-none rounded-xl border border-white/12 bg-black/40 px-3 py-2.5 text-[13px] text-white outline-none placeholder:text-white/30 focus:border-cyan-500/35 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={guestSending || !guestClientId || (!guestText.trim() && !guestPendingImage)}
                    onClick={() => void onGuestSendInquiry()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-700 to-violet-700 px-4 py-3 text-sm font-bold text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send size={16} aria-hidden />
                    {guestSending ? '전송 중…' : '문의 보내기'}
                  </button>
                  <p className="text-center text-[10px] text-white/30">
                    로그인 후에는 채팅 화면에서 운영자와 주고받기 할 수 있습니다.
                  </p>
                </div>
              </div>
            </div>,
            portalEl,
          )
        : null}
    </>
  );
};

export default MobileSiteInboxFab;

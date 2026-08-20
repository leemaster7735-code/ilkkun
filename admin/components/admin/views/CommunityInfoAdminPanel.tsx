import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessagesSquare, Flag, RefreshCw, X, Bell, Trash2, User, Calendar, MessageCircle, Eye, Heart, Clock } from 'lucide-react';
import { formatFullDateTime } from '../utils/adminFormatters';
import { adminAlert } from '../../../utils/adminDialog';
import { sharpPhotoUrl } from '../utils/sharpPhotoUrl';
import {
  deleteCommunityAdminPost,
  fetchCommunityAdminPosts,
  isCommunityAdminApiEnabled,
  notifyCommunityPostAuthorRemote,
  type CommunityAdminPostRow,
} from '../../../services/admin/communityAdminApi';
import { MOCK_COMMUNITY_ADMIN_POSTS } from '../data/mockCommunityAdminPosts';

function formatListDate(iso: string): string {
  const s = String(iso || '').trim();
  if (!s) return '—';
  return s.includes('T') ? s.split('T')[0] : s.slice(0, 10);
}

/** 등록일·시간 분리 (커뮤니티정보 등록자 블록용) */
function formatAuthorRegisteredParts(iso: string): { dateStr: string; timeStr: string } {
  const s = String(iso || '').trim();
  if (!s) return { dateStr: '—', timeStr: '' };
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    const p = s.includes('T') ? s.split('T') : [s.slice(0, 10), ''];
    return { dateStr: p[0] || '—', timeStr: (p[1] || '').slice(0, 8) };
  }
  return {
    dateStr: d.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    }),
    timeStr: d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
  };
}

/** API 미설정 시 레이아웃·상세 UI 확인용 (실제 데이터 아님) */
type CommunitySortMode = 'created_desc' | 'report_desc';

function demoPostsAsRows(): CommunityAdminPostRow[] {
  return MOCK_COMMUNITY_ADMIN_POSTS.map((m) => ({
    id: m.id,
    category: m.board,
    title: m.title,
    authorLoginId: m.authorId,
    authorDisplayName: m.authorName,
    authorPhotoUrl: null,
    authorMemberNo: undefined,
    content: `【화면 미리보기】API 연동 후에는 모바일 앱에서 등록한 본문이 여기에 표시됩니다.\n\n· 제목: ${m.title}`,
    image: null,
    reportCount: m.reportCount,
    views: 24,
    likes: 2,
    createdAt: m.createdAt,
    comments: [
      {
        id: `${m.id}-demo-c1`,
        authorLoginId: 'demo_user',
        authorDisplayName: '샘플 댓글',
        content: '연동 후에는 실제 댓글 작성자·내용이 표시됩니다.',
        image: null,
        createdAt: m.createdAt,
      },
    ],
  }));
}

const CommunityInfoAdminPanel: React.FC = () => {
  const [posts, setPosts] = useState<CommunityAdminPostRow[]>([]);
  const [sortMode, setSortMode] = useState<CommunitySortMode>('created_desc');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<CommunityAdminPostRow | null>(null);
  const [notifyBody, setNotifyBody] = useState('');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteDoneOpen, setDeleteDoneOpen] = useState(false);

  const apiOn = isCommunityAdminApiEnabled();

  const load = useCallback(async () => {
    if (!apiOn) {
      setPosts(demoPostsAsRows());
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchCommunityAdminPosts();
      setPosts(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : '목록을 불러오지 못했습니다.');
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [apiOn]);

  useEffect(() => {
    void load();
  }, [load]);

  const sortedPosts = useMemo(() => {
    const copy = [...posts];
    if (sortMode === 'report_desc') {
      copy.sort((a, b) => {
        const ra = a.reportCount ?? 0;
        const rb = b.reportCount ?? 0;
        if (rb !== ra) return rb - ra;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
    } else {
      copy.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    }
    return copy;
  }, [posts, sortMode]);

  const closeDetail = () => {
    setDetail(null);
    setNotifyBody('');
    setDeleteConfirmOpen(false);
    setDeleteDoneOpen(false);
  };

  const handleNotify = async () => {
    if (!detail) return;
    if (!apiOn) {
      await adminAlert(
        '관리자 API(VITE_ADMIN_API_BASE_URL 등)를 설정한 뒤에 작성자 알림을 보낼 수 있습니다. 지금 표시는 샘플 목록입니다.',
        'info',
      );
      return;
    }
    const msg = notifyBody.trim();
    if (!msg) {
      await adminAlert('작성자에게 보낼 내용을 입력해 주세요.', 'error');
      return;
    }
    setNotifyBusy(true);
    try {
      await notifyCommunityPostAuthorRemote(detail.id, msg);
      await adminAlert('작성자 앱 알림으로 전송되었습니다.', 'success');
      setNotifyBody('');
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '알림 전송에 실패했습니다.', 'error');
    } finally {
      setNotifyBusy(false);
    }
  };

  const runDelete = async () => {
    if (!detail) return;
    if (!apiOn) {
      await adminAlert(
        'API가 연결되면 서버에서 삭제됩니다. 지금은 샘플 목록만 표시 중입니다. (VITE_ADMIN_API_BASE_URL · Node 서버)',
        'info',
      );
      setDeleteConfirmOpen(false);
      return;
    }
    setDeleteBusy(true);
    try {
      await deleteCommunityAdminPost(detail.id);
      setDeleteConfirmOpen(false);
      setDeleteDoneOpen(true);
    } catch (e) {
      await adminAlert(e instanceof Error ? e.message : '삭제에 실패했습니다.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const acknowledgeDeleted = () => {
    setDeleteDoneOpen(false);
    closeDetail();
    void load();
  };

  const overlay = (children: React.ReactNode, z: string) =>
    createPortal(
      <div
        className={`fixed inset-0 ${z} flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm`}
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !deleteConfirmOpen && !deleteDoneOpen) closeDetail();
        }}
      >
        {children}
      </div>,
      document.body,
    );

  return (
    <div className="admin-page admin-community-info space-y-6 animate-[fadeIn_0.5s_ease-out]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-white">
            <MessagesSquare className="text-sky-400" size={24} aria-hidden />
            커뮤니티정보
          </h2>
          <p className="mt-1 text-sm text-white/45">
            모바일 앱에서 등록된 커뮤니티 글이 API로 연동되면 여기에 표시됩니다.
          </p>
          {!apiOn && (
            <p className="mt-2 max-w-3xl text-[11px] leading-relaxed text-amber-200/55">
              <span className="font-semibold text-amber-200/75">API 미연동</span> — 아래는 화면 확인용 샘플입니다. 실제
              글을 쓰려면 <code className="rounded bg-black/30 px-1 text-amber-100/80">VITE_ADMIN_API_BASE_URL</code> 또는{' '}
              <code className="rounded bg-black/30 px-1 text-amber-100/80">VITE_CONFIG_API_BASE_URL</code>에 Node 서버
              주소를 넣고 <code className="rounded bg-black/30 px-1 text-amber-100/80">GET /api/admin/community/posts</code>를
              제공하면 됩니다.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-white/55">
            정렬
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as CommunitySortMode)}
              className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm font-medium text-white/90 outline-none focus:border-sky-400/50"
            >
              <option value="created_desc">등록일 최신순</option>
              <option value="report_desc">신고 많은 순</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-white/85 transition hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden />
            새로고침
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>
      )}

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/40">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-white/10 bg-black/30 text-[10px] font-bold uppercase tracking-wider text-white/45">
              <tr>
                <th className="w-14 px-2 py-3 text-center">등록자</th>
                <th className="px-4 py-3">분야</th>
                <th className="px-4 py-3">제목</th>
                <th className="px-4 py-3">성명 · 아이디</th>
                <th className="px-4 py-3">회원번호</th>
                <th className="px-4 py-3">등록일</th>
                <th className="px-3 py-3 text-center">좋아요</th>
                <th className="px-3 py-3 text-center">댓글</th>
                <th className="px-4 py-3 text-center">조회</th>
                <th className="px-4 py-3 text-center">신고</th>
              </tr>
            </thead>
            <tbody>
              {loading && posts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-white/35">
                    불러오는 중…
                  </td>
                </tr>
              ) : posts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-white/35">
                    등록된 글이 없습니다.
                  </td>
                </tr>
              ) : (
                sortedPosts.map((p) => (
                  <tr
                    key={p.id}
                    className="cursor-pointer border-b border-white/5 transition hover:bg-white/[0.04]"
                    onClick={() => setDetail(p)}
                  >
                    <td className="px-2 py-3">
                      <div className="mx-auto flex h-11 w-11 shrink-0 overflow-hidden rounded-full border border-sky-500/25 bg-gradient-to-br from-slate-800 to-slate-900 ring-1 ring-white/10">
                        {p.authorPhotoUrl ? (
                          <img
                            src={sharpPhotoUrl(p.authorPhotoUrl)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center">
                            <User size={18} className="text-sky-300/50" aria-hidden />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-bold text-sky-300/90">{p.category}</td>
                    <td className="max-w-[220px] truncate px-4 py-3 font-medium text-white/90">{p.title}</td>
                    <td className="px-4 py-3 text-white/55">
                      <span className="block text-white/85">{p.authorDisplayName || '—'}</span>
                      {p.authorLoginId ? (
                        <span className="text-[10px] text-white/35">{p.authorLoginId}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-cyan-200/75">{p.authorMemberNo || '—'}</td>
                    <td className="px-4 py-3 text-xs text-white/40">{formatListDate(p.createdAt)}</td>
                    <td className="px-3 py-3 text-center text-xs tabular-nums text-rose-200/80">
                      <span className="inline-flex items-center justify-center gap-0.5">
                        <Heart size={11} className="text-rose-400/50" aria-hidden />
                        {(p.likes ?? 0).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center text-xs tabular-nums text-sky-200/80">
                      <span className="inline-flex items-center justify-center gap-0.5">
                        <MessageCircle size={11} className="text-sky-400/45" aria-hidden />
                        {(p.comments?.length ?? 0).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs tabular-nums text-white/45">
                      <span className="inline-flex items-center justify-center gap-1">
                        <Eye size={12} className="text-white/25" aria-hidden />
                        {(p.views ?? 0).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {p.reportCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          <Flag size={10} /> {p.reportCount}
                        </span>
                      ) : (
                        <span className="text-white/25">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detail &&
        overlay(
          <div
            className="z-[56] flex max-h-[min(92vh,880px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="community-detail-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400/70">Community</p>
                <h3 id="community-detail-title" className="truncate text-lg font-bold text-white">
                  글 상세
                </h3>
                {!apiOn && (
                  <p className="mt-1 text-[10px] font-medium text-amber-200/55">샘플 · 삭제·알림은 API 연동 후 사용</p>
                )}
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

            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <div className="mb-4 flex flex-wrap gap-2">
                <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-200">
                  {detail.category}
                </span>
                {detail.reportCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-200">
                    <Flag size={12} /> 신고 누적 {detail.reportCount}건
                  </span>
                ) : null}
                {detail.reportCount > 0 && detail.reportReporterLoginIds && detail.reportReporterLoginIds.length > 0 ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-500/35 bg-violet-500/10 px-3 py-1 text-xs font-bold text-violet-100"
                    title={
                      detail.reportReporterLoginIds.length !== detail.reportCount
                        ? '과거에는 동일인 반복 신고가 건수에 포함되었을 수 있어, 누적 건수와 고유 신고자 수가 다를 수 있습니다.'
                        : '서버에 기록된 서로 다른 신고자(로그인 id) 수입니다.'
                    }
                  >
                    고유 신고자 {detail.reportReporterLoginIds.length}명
                  </span>
                ) : null}
                {detail.reportCount > 0 &&
                (!detail.reportReporterLoginIds || detail.reportReporterLoginIds.length === 0) ? (
                  <span className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-white/40">
                    고유 신고자 목록은 신규 서버 데이터부터 집계됩니다.
                  </span>
                ) : null}
                {detail.deletedByAuthorAt ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-100"
                    title={detail.deletedByAuthorAt}
                  >
                    작성자 모바일 삭제 · 관리자 기록 유지
                  </span>
                ) : null}
              </div>

              <h4 className="mb-4 text-xl font-bold leading-snug text-white">{detail.title}</h4>

              {(() => {
                const reg = formatAuthorRegisteredParts(detail.createdAt);
                return (
                  <div className="mb-6 overflow-hidden rounded-2xl border border-sky-500/20 bg-gradient-to-r from-slate-900/90 via-slate-900/70 to-slate-950/90 p-4 shadow-lg shadow-sky-500/5">
                    <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-sky-400/70">등록자 정보</p>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-stretch">
                      <div className="flex shrink-0 justify-center sm:justify-start">
                        <div className="relative h-28 w-28 overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-slate-800 to-slate-950 shadow-inner ring-2 ring-sky-500/15">
                          {detail.authorPhotoUrl ? (
                            <img
                              src={sharpPhotoUrl(detail.authorPhotoUrl)}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/35">
                              <User size={40} strokeWidth={1.25} className="text-sky-400/35" aria-hidden />
                              <span className="px-2 text-center text-[10px] font-medium text-white/25">사진 없음</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 space-y-3">
                        <div>
                          <p className="text-lg font-bold tracking-tight text-white">{detail.authorDisplayName || '—'}</p>
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                            <div>
                              <span className="block text-[10px] font-bold uppercase tracking-wide text-white/35">아이디</span>
                              <span className="font-mono text-cyan-200/90">{detail.authorLoginId || '—'}</span>
                            </div>
                            <div>
                              <span className="block text-[10px] font-bold uppercase tracking-wide text-white/35">회원번호</span>
                              <span className="font-mono text-violet-200/90">{detail.authorMemberNo || '—'}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-3 text-sm text-white/70">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar size={15} className="shrink-0 text-sky-400/70" aria-hidden />
                            <span className="font-medium text-white/85">{reg.dateStr}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock size={15} className="shrink-0 text-sky-400/70" aria-hidden />
                            <span className="tabular-nums text-white/80">{reg.timeStr || '—'}</span>
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <span className="inline-flex items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-100/95">
                            <Heart size={16} className="text-rose-400/80" aria-hidden />
                            좋아요 <span className="tabular-nums">{(detail.likes ?? 0).toLocaleString()}</span>
                          </span>
                          <span className="inline-flex items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-sm font-semibold text-sky-100/95">
                            <MessageCircle size={16} className="text-sky-400/85" aria-hidden />
                            댓글 <span className="tabular-nums">{(detail.comments?.length ?? 0).toLocaleString()}</span>
                          </span>
                        </div>
                        {detail.authorPhone ? (
                          <p className="text-xs text-white/40">
                            연락처 <span className="text-white/55">{detail.authorPhone}</span>
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="mb-6">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-white/35">내용</p>
                <div className="whitespace-pre-wrap rounded-xl border border-white/10 bg-black/20 p-4 text-sm leading-relaxed text-white/80">
                  {detail.content || '—'}
                </div>
                {detail.image ? (
                  <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
                    <img src={detail.image} alt="" className="max-h-72 w-full object-contain" />
                  </div>
                ) : null}
              </div>

              <div className="mb-6 border-t border-white/10 pt-6">
                <p className="mb-3 flex items-center gap-2 text-sm font-bold text-white/80">
                  <MessageCircle size={16} className="text-sky-400/80" />
                  댓글 ({detail.comments.length})
                </p>
                {detail.comments.length === 0 ? (
                  <p className="text-sm text-white/30">댓글이 없습니다.</p>
                ) : (
                  <ul className="space-y-3">
                    {detail.comments.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-sm"
                      >
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white/75">{c.authorDisplayName || c.authorLoginId}</span>
                          <span className="text-[10px] text-white/30">{formatFullDateTime(c.createdAt)}</span>
                        </div>
                        {c.content ? <p className="text-white/60">{c.content}</p> : null}
                        {c.image ? (
                          <img src={c.image} alt="" className="mt-2 max-h-48 rounded-lg border border-white/10 object-contain" />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.06] p-4">
                <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-200/80">
                  <Bell size={14} />
                  작성자에게 알림
                </p>
                <p className="mb-2 text-[11px] leading-relaxed text-white/45">
                  이 글의 <span className="font-semibold text-white/70">작성자(로그인 아이디)</span>에게만 앱 알림이 전달됩니다.
                  {detail.authorLoginId ? (
                    <span className="mt-1 block text-[10px] text-cyan-200/70">
                      대상: {detail.authorDisplayName || '—'} ({detail.authorLoginId})
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10px] text-amber-200/60">작성자 아이디가 없으면 서버에서 전송할 수 없습니다.</span>
                  )}
                </p>
                <textarea
                  value={notifyBody}
                  onChange={(e) => setNotifyBody(e.target.value)}
                  rows={3}
                  placeholder="관리자 안내 문구를 입력하세요."
                  className="mb-3 w-full resize-none rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-cyan-500/40"
                />
                <button
                  type="button"
                  onClick={() => void handleNotify()}
                  disabled={notifyBusy || (apiOn && !String(detail.authorLoginId || '').trim())}
                  className="w-full rounded-lg border border-cyan-500/35 bg-cyan-500/15 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  {notifyBusy ? '전송 중…' : '알림 보내기 (작성자)'}
                </button>
              </div>

              <div className="mt-6 border-t border-white/10 pt-6 pb-1">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 py-3 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20"
                >
                  <Trash2 size={16} />
                  삭제
                </button>
              </div>
            </div>
          </div>,
          'z-[55]',
        )}

      {detail && deleteConfirmOpen &&
        overlay(
          <div
            className="z-[60] w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="del-confirm-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <h4 id="del-confirm-title" className="text-lg font-bold text-white">
              정말 삭제 하시겠습니까?
            </h4>
            <p className="mt-2 text-sm text-white/45">삭제된 글은 복구할 수 없습니다.</p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={deleteBusy}
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.05] py-3 text-sm font-semibold text-white/80 transition hover:bg-white/[0.08] disabled:opacity-50"
              >
                아니오
              </button>
              <button
                type="button"
                onClick={() => void runDelete()}
                disabled={deleteBusy}
                className="flex-1 rounded-xl border border-rose-500/40 bg-rose-500/20 py-3 text-sm font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-50"
              >
                {deleteBusy ? '처리 중…' : '예'}
              </button>
            </div>
          </div>,
          'z-[60]',
        )}

      {deleteDoneOpen &&
        overlay(
          <div
            className="z-[61] w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-6 text-center shadow-2xl"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <p className="text-lg font-bold text-white">삭제 되었습니다</p>
            <button
              type="button"
              onClick={acknowledgeDeleted}
              className="mt-6 w-full rounded-xl border border-white/12 bg-white/[0.08] py-3 text-sm font-semibold text-white transition hover:bg-white/[0.12]"
            >
              확인
            </button>
          </div>,
          'z-[61]',
        )}
    </div>
  );
};

export default CommunityInfoAdminPanel;

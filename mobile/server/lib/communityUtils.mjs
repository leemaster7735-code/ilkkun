/**
 * 커뮤니티 데이터 정규화·응답 가공 — 순수 함수 모음.
 */
import { nowIso } from './commonUtils.mjs';

export function normalizeCommunityStringIdArray(raw, maxLen) {
  const cap = Math.max(0, Math.min(Number(maxLen) || 0, 100000));
  const arr = Array.isArray(raw) ? raw : [];
  const out = [...new Set(arr.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean))];
  return out.slice(0, cap);
}

export function normalizeCommunityComment(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const av =
    c.authorAvatar != null && String(c.authorAvatar).trim()
      ? String(c.authorAvatar).trim()
      : null;
  const parentId =
    c.parentId != null && String(c.parentId).trim() ? String(c.parentId).trim() : null;
  return {
    id: String(c.id || crypto.randomUUID()),
    authorLoginId: String(c.authorLoginId || '').trim(),
    authorDisplayName: String(c.authorDisplayName || '').trim(),
    authorAvatar: av,
    content: String(c.content || '').trim(),
    image: c.image != null && String(c.image).length > 0 ? String(c.image) : null,
    ...(parentId ? { parentId } : {}),
    createdAt: String(c.createdAt || nowIso()),
  };
}

export function normalizeCommunityPost(raw, authorLoginId, authorDisplayName) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const av =
    o.authorAvatar != null && String(o.authorAvatar).trim()
      ? String(o.authorAvatar).trim()
      : null;
  const likedByLoginIds = normalizeCommunityStringIdArray(o.likedByLoginIds, 50000);
  const reportReporterLoginIds = normalizeCommunityStringIdArray(o.reportReporterLoginIds, 5000);
  let likes = Number.isFinite(Number(o.likes)) ? Math.max(0, Math.floor(Number(o.likes))) : 0;
  likes = Math.max(likes, likedByLoginIds.length);
  let reportCount = Number.isFinite(Number(o.reportCount)) ? Math.max(0, Math.floor(Number(o.reportCount))) : 0;
  reportCount = Math.max(reportCount, reportReporterLoginIds.length);
  const authorMemberNoRaw = String(o.authorMemberNo || o.author_member_no || o.memberNo || o.member_no || '')
    .trim();
  return {
    id: String(o.id || crypto.randomUUID()),
    category: String(o.category || '자유게시판').trim() || '자유게시판',
    title: String(o.title || '').trim(),
    content: String(o.content || '').trim(),
    image: o.image != null && String(o.image).length > 0 ? String(o.image) : null,
    authorAvatar: av,
    authorLoginId: String(authorLoginId || o.authorLoginId || '').trim(),
    authorDisplayName: String(authorDisplayName || o.authorDisplayName || authorLoginId || '').trim(),
    ...(authorMemberNoRaw ? { authorMemberNo: authorMemberNoRaw } : {}),
    authorPhone: o.authorPhone != null ? String(o.authorPhone).trim() || undefined : undefined,
    likedByLoginIds,
    reportReporterLoginIds,
    reportCount,
    views: Number.isFinite(Number(o.views)) ? Math.max(0, Math.floor(Number(o.views))) : 0,
    likes,
    createdAt: String(o.createdAt || nowIso()),
    deletedByAuthorAt:
      o.deletedByAuthorAt != null && String(o.deletedByAuthorAt).trim()
        ? String(o.deletedByAuthorAt).trim()
        : null,
    comments: Array.isArray(o.comments) ? o.comments.map(normalizeCommunityComment) : [],
  };
}

/** 모바일·공개 응답 — 신고자 목록·좋아요 id 목록 제외, 로그인 시 좋아요 여부만 표시 */
export function publicCommunityPostJson(p, viewerLoginId) {
  const lid = viewerLoginId ? String(viewerLoginId).trim().toLowerCase() : '';
  const likedArr = Array.isArray(p.likedByLoginIds) ? p.likedByLoginIds : [];
  const viewerHasLiked = lid ? likedArr.some((x) => String(x || '').trim().toLowerCase() === lid) : false;
  const { likedByLoginIds, reportReporterLoginIds, authorMemberNo: _omitMemberNo, ...rest } = p;
  return { ...rest, viewerHasLiked };
}

/** 관리자 목록 — 좋아요 id 목록만 제외(용량), 신고자 목록은 검수용으로 유지 */
export function adminCommunityPostJson(p) {
  const { likedByLoginIds, ...rest } = p;
  return rest;
}

export async function notifyAdminsCommunityReportThreshold(deps, post, prevDisplayCount, nextDisplayCount) {
  const { notifyMemberInApp } = deps;
  const threshold = Math.floor(Number(process.env.ILKKUN_COMMUNITY_REPORT_NOTIFY_THRESHOLD || 0));
  if (!threshold || prevDisplayCount >= threshold || nextDisplayCount < threshold) return;
  const raw = String(process.env.ILKKUN_COMMUNITY_REPORT_NOTIFY_LOGIN_IDS || '').trim();
  const ids = [
    ...new Set(raw.split(/[,;\s]+/).map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)),
  ];
  const title = '🚀 일꾼 · 커뮤니티 신고';
  const t = String(post.title || '').trim();
  const snippet = t.slice(0, 48);
  const ellipsis = t.length > 48 ? '…' : '';
  const message = `글 신고 ${nextDisplayCount}건: «${snippet}${ellipsis}»`;
  for (const adminId of ids) {
    try {
      await notifyMemberInApp(adminId, { title, message });
    } catch (e) {
      console.warn('[community report notify]', adminId, e);
    }
  }
}

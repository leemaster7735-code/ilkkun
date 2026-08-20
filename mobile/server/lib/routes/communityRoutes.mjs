import express from 'express';
import { requireAdminApi } from '../auth.mjs';
import {
  readCommunityPostsStore,
  upsertCommunityPostToPostgres,
  deleteCommunityPostFromPostgres,
} from '../communityDbOps.mjs';
import {
  publicCommunityPostJson,
  normalizeCommunityPost,
  normalizeCommunityComment,
  normalizeCommunityStringIdArray,
  adminCommunityPostJson,
  notifyAdminsCommunityReportThreshold,
} from '../communityUtils.mjs';
import { assertCommunityPostOwnerDeleteAllowed } from '../auth.mjs';
import { nowIso } from '../commonUtils.mjs';
import { consumeCommunityReportRateSlot } from '../../communityReportRateLimit.mjs';

export function createCommunityRouter(deps) {
  const { registrationApi } = deps;
  const router = express.Router();

  router.get('/community/posts', async (req, res) => {
    try {
      const posts = await readCommunityPostsStore();
      const visible = posts.filter((p) => !p?.deletedByAuthorAt);
      const sorted = [...visible].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const viewerId = registrationApi.getBearerLoginId(req);
      res.json({ posts: sorted.map((p) => publicCommunityPostJson(p, viewerId)) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '커뮤니티 글을 불러오지 못했습니다.' });
    }
  });

  router.post('/community/posts', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const category = String(req.body?.category || '').trim();
      const title = String(req.body?.title || '').trim();
      const content = String(req.body?.content || '').trim();
      const image = req.body?.image != null && String(req.body.image).trim() ? String(req.body.image) : null;
      const authorAvatar =
        req.body?.authorAvatar != null && String(req.body.authorAvatar).trim()
          ? String(req.body.authorAvatar).trim()
          : null;
      const authorDisplayName = String(req.body?.authorDisplayName || loginId).trim() || loginId;
      const authorPhone = req.body?.authorPhone != null ? String(req.body.authorPhone).trim() : '';
      const authorMemberNo =
        req.body?.authorMemberNo != null && String(req.body.authorMemberNo).trim()
          ? String(req.body.authorMemberNo).trim()
          : '';
      if (!title || !content) {
        return res.status(400).json({ message: '제목과 내용을 입력해 주세요.' });
      }
      const post = normalizeCommunityPost(
        {
          category: category || '자유게시판',
          title,
          content,
          image,
          authorAvatar,
          ...(authorMemberNo ? { authorMemberNo } : {}),
        },
        loginId,
        authorDisplayName,
      );
      if (authorPhone) post.authorPhone = authorPhone;
      await upsertCommunityPostToPostgres(post);
      res.json(publicCommunityPostJson(post, loginId));
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '등록에 실패했습니다.' });
    }
  });

  router.post('/community/posts/:id/comments', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const postId = String(req.params.id || '').trim();
      const content = String(req.body?.content || '').trim();
      const image = req.body?.image != null && String(req.body.image).trim() ? String(req.body.image) : null;
      if (!content && !image) return res.status(400).json({ message: '댓글 내용 또는 이미지가 필요합니다.' });
      const authorDisplayName = String(req.body?.authorDisplayName || loginId).trim() || loginId;
      const authorAvatar =
        req.body?.authorAvatar != null && String(req.body.authorAvatar).trim()
          ? String(req.body.authorAvatar).trim()
          : null;
      const list = await readCommunityPostsStore();
      const idx = list.findIndex((p) => String(p?.id) === postId);
      if (idx < 0) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      if (list[idx]?.deletedByAuthorAt) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const parentId =
        req.body?.parentId != null && String(req.body.parentId).trim()
          ? String(req.body.parentId).trim()
          : null;
      const comment = normalizeCommunityComment({
        authorLoginId: loginId,
        authorDisplayName,
        authorAvatar,
        content,
        image,
        ...(parentId ? { parentId } : {}),
      });
      const post = { ...list[idx], comments: [...(Array.isArray(list[idx].comments) ? list[idx].comments : []), comment] };
      await upsertCommunityPostToPostgres(post);
      res.json({ ok: true, comment, post: publicCommunityPostJson(post, loginId) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '댓글 등록에 실패했습니다.' });
    }
  });

  router.post('/community/posts/:id/view', async (req, res) => {
    try {
      const viewerId = registrationApi.getBearerLoginId(req);
      const postId = String(req.params.id || '').trim();
      const list = await readCommunityPostsStore();
      const idx = list.findIndex((p) => String(p?.id) === postId);
      if (idx < 0) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const cur = list[idx];
      if (cur?.deletedByAuthorAt) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const nextViews = Math.max(0, Math.floor(Number(cur.views) || 0)) + 1;
      const merged = { ...cur, views: nextViews };
      const normalized = normalizeCommunityPost(merged, merged.authorLoginId, merged.authorDisplayName);
      await upsertCommunityPostToPostgres(normalized);
      res.json({ ok: true, post: publicCommunityPostJson(normalized, viewerId) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '조회 반영에 실패했습니다.' });
    }
  });

  router.post('/community/posts/:id/like', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      if (typeof req.body?.like !== 'boolean') {
        return res.status(400).json({ message: 'like(boolean) 값이 필요합니다.' });
      }
      const wantLike = req.body.like;
      const postId = String(req.params.id || '').trim();
      const lid = String(loginId || '').trim().toLowerCase();
      const list = await readCommunityPostsStore();
      const idx = list.findIndex((p) => String(p?.id) === postId);
      if (idx < 0) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const cur = list[idx];
      if (cur?.deletedByAuthorAt) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const set = new Set(normalizeCommunityStringIdArray(cur.likedByLoginIds, 50000));
      if (wantLike) set.add(lid);
      else set.delete(lid);
      const likedByLoginIds = [...set];
      const merged = { ...cur, likedByLoginIds, likes: likedByLoginIds.length };
      const normalized = normalizeCommunityPost(merged, merged.authorLoginId, merged.authorDisplayName);
      await upsertCommunityPostToPostgres(normalized);
      res.json({ ok: true, post: publicCommunityPostJson(normalized, loginId) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '좋아요 처리에 실패했습니다.' });
    }
  });

  router.post('/community/posts/:id/report', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const postId = String(req.params.id || '').trim();
      const list = await readCommunityPostsStore();
      const idx = list.findIndex((p) => String(p?.id) === postId);
      if (idx < 0) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const cur = list[idx];
      if (cur?.deletedByAuthorAt) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const lid = String(loginId || '').trim().toLowerCase();
      const aid = String(cur.authorLoginId || '').trim().toLowerCase();
      if (aid && lid === aid) {
        return res.status(400).json({ message: '본인 글은 신고할 수 없습니다.' });
      }
      const legacyCount = Math.max(0, Math.floor(Number(cur.reportCount) || 0));
      const reporters = new Set(normalizeCommunityStringIdArray(cur.reportReporterLoginIds, 5000));
      const prevDedupe = reporters.size;
      const prevDisplayCount = Math.max(legacyCount, prevDedupe);

      if (reporters.has(lid)) {
        const merged = { ...cur };
        const normalized = normalizeCommunityPost(merged, merged.authorLoginId, merged.authorDisplayName);
        return res.json({
          ok: true,
          alreadyReported: true,
          post: publicCommunityPostJson(normalized, loginId),
        });
      }

      const rl = await consumeCommunityReportRateSlot(loginId);
      if (!rl.ok) {
        return res.status(429).json({ message: rl.message });
      }

      reporters.add(lid);
      const nextDedupe = reporters.size;
      const nextDisplayCount = Math.max(legacyCount, nextDedupe);
      const merged = {
        ...cur,
        reportReporterLoginIds: [...reporters],
        reportCount: nextDisplayCount,
      };
      const normalized = normalizeCommunityPost(merged, merged.authorLoginId, merged.authorDisplayName);
      await upsertCommunityPostToPostgres(normalized);
      void notifyAdminsCommunityReportThreshold({ notifyMemberInApp: registrationApi.notifyMemberInApp }, normalized, prevDisplayCount, nextDisplayCount);
      res.json({ ok: true, post: publicCommunityPostJson(normalized, loginId) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '신고 처리에 실패했습니다.' });
    }
  });

  router.delete('/community/posts/:id', async (req, res) => {
    try {
      const loginId = registrationApi.getBearerLoginId(req);
      if (!loginId) return res.status(401).json({ message: '로그인이 필요합니다.' });
      const postId = String(req.params.id || '').trim();
      const list = await readCommunityPostsStore();
      const found = list.find((p) => String(p?.id) === postId);
      if (!found) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const cd = assertCommunityPostOwnerDeleteAllowed({
        loginId,
        authorLoginIdRaw: found.authorLoginId,
        req,
        routeLabel: 'DELETE /api/community/posts/:id',
      });
      if (!cd.allowed) {
        return res.status(403).json({ message: '본인 글만 삭제할 수 있습니다.' });
      }
      if (cd.mode === 'legacy_relax') {
        console.warn('[community DELETE] authorLoginId missing — relaxed', { postId, loginId });
      }
      const idx = list.findIndex((p) => String(p?.id) === postId);
      if (idx < 0) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const updated = {
        ...list[idx],
        deletedByAuthorAt: nowIso(),
      };
      const normalized = normalizeCommunityPost(updated, updated.authorLoginId, updated.authorDisplayName);
      await upsertCommunityPostToPostgres(normalized);
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '삭제에 실패했습니다.' });
    }
  });

  router.get('/admin/community/posts', requireAdminApi, async (_req, res) => {
    try {
      const posts = await readCommunityPostsStore();
      const sorted = [...posts].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const memberNoByLogin = await registrationApi.getApprovedMemberNoByLoginIdMap();
      res.json({
        items: sorted.map((p) => {
          const row = adminCommunityPostJson(p);
          const lid = String(p.authorLoginId || '').trim().toLowerCase();
          const fromStore = String(p.authorMemberNo || '').trim();
          const fromAccounts = lid ? memberNoByLogin[lid] : '';
          const authorMemberNo = fromStore || fromAccounts || undefined;
          return authorMemberNo ? { ...row, authorMemberNo } : row;
        }),
      });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '목록을 불러오지 못했습니다.' });
    }
  });

  router.delete('/admin/community/posts/:id', requireAdminApi, async (req, res) => {
    try {
      const postId = String(req.params.id || '').trim();
      const list = await readCommunityPostsStore();
      const found = list.some((p) => String(p?.id) === postId);
      if (!found) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      await deleteCommunityPostFromPostgres(postId);
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '삭제에 실패했습니다.' });
    }
  });

  router.post('/admin/community/posts/:postId/notify-author', requireAdminApi, async (req, res) => {
    try {
      const postId = String(req.params.postId || '').trim();
      const message = String(req.body?.message || '').trim();
      if (!message) return res.status(400).json({ message: '알림 내용을 입력해 주세요.' });
      const list = await readCommunityPostsStore();
      const post = list.find((p) => String(p?.id) === postId);
      if (!post) return res.status(404).json({ message: '글을 찾을 수 없습니다.' });
      const authorLoginId = String(post.authorLoginId || '').trim();
      if (!authorLoginId) return res.status(400).json({ message: '작성자 정보가 없습니다.' });
      await registrationApi.notifyMemberInApp(authorLoginId, {
        title: '🚀 일꾼 · 커뮤니티',
        message: `관리자 안내: ${message}`,
      });
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '알림 전송에 실패했습니다.' });
    }
  });

  return router;
}

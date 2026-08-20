import express from 'express';
import {
  isRemoteConfigPostgres,
  parseDocIdForRemoteDb,
} from '../dbUtils.mjs';
import {
  persistRemoteConfigDoc,
  deleteRemoteConfigDocFile,
} from '../remoteConfigDbOps.mjs';
import { migrateAdminSidebarConfigDocs, persistMigratedAdminSidebarDocs } from '../adminSidebarConfigMigrate.mjs';

export function createConfigRouter(deps) {
  const {
    ensureRemoteConfigMap,
    broadcastRemoteConfigChange,
    applyCorsOriginHeaders,
  } = deps;

  const router = express.Router();

  router.get('/config/prefix/:prefix', async (req, res) => {
    try {
      const map = await ensureRemoteConfigMap();
      const p = decodeURIComponent(String(req.params.prefix || '').trim());
      const docs = {};
      for (const [id, env] of map) {
        if (String(id).startsWith(p)) docs[id] = env;
      }
      let payload = docs;
      if (p === 'admin.sidebar') {
        try {
          const { payload: migrated, changed } = await persistMigratedAdminSidebarDocs(
            map,
            docs,
            (id, env) => persistRemoteConfigDoc(id, env),
            (id) => deleteRemoteConfigDocFile(id),
            broadcastRemoteConfigChange,
          );
          payload = migrated;
          if (changed) {
            console.info('[remote-config] admin.sidebar migrated and persisted');
          }
        } catch (migrateErr) {
          console.error('[remote-config] admin.sidebar migrate failed', migrateErr);
          payload = migrateAdminSidebarConfigDocs(docs);
        }
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ docs: payload });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '원격 설정을 불러오지 못했습니다.' });
    }
  });

  router.get('/config/docs/:docId', async (req, res) => {
    try {
      const map = await ensureRemoteConfigMap();
      const id = decodeURIComponent(String(req.params.docId || '').trim());
      let doc = map.get(id) ?? null;
      if (id.startsWith('admin.sidebar.')) {
        const migrated = migrateAdminSidebarConfigDocs(doc ? { [id]: doc } : {});
        doc = migrated[id] ?? doc;
      }
      res.json({ doc });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '원격 설정을 불러오지 못했습니다.' });
    }
  });

  router.put('/config/docs/:docId', async (req, res) => {
    try {
      const map = await ensureRemoteConfigMap();
      const id = decodeURIComponent(String(req.params.docId || '').trim());
      let env = req.body?.doc;
      if (!env || typeof env !== 'object' || env.id !== id) {
        return res.status(400).json({ message: 'invalid doc' });
      }
      if (id.startsWith('admin.sidebar.')) {
        const migrated = migrateAdminSidebarConfigDocs({ [id]: env });
        env = migrated[id] ?? env;
      }
      if (isRemoteConfigPostgres() && !parseDocIdForRemoteDb(id)) {
        return res.status(400).json({
          message: 'docId must be admin.<title> or mobile.<title> (optional .<sub>), lowercase title per DB rules',
        });
      }
      const normalized = await persistRemoteConfigDoc(id, env);
      map.set(id, normalized);
      broadcastRemoteConfigChange({ docId: id, action: 'upsert' });
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      const msg = e && typeof e.message === 'string' ? e.message : '원격 설정 저장에 실패했습니다.';
      res.status(500).json({ message: msg });
    }
  });

  router.delete('/config/docs/:docId', async (req, res) => {
    try {
      const map = await ensureRemoteConfigMap();
      const id = decodeURIComponent(String(req.params.docId || '').trim());
      if (isRemoteConfigPostgres() && !parseDocIdForRemoteDb(id)) {
        return res.status(400).json({ message: 'invalid docId for PostgreSQL' });
      }
      map.delete(id);
      await deleteRemoteConfigDocFile(id);
      broadcastRemoteConfigChange({ docId: id, action: 'delete' });
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '원격 설정 삭제에 실패했습니다.' });
    }
  });

  router.get('/config/all', async (_req, res) => {
    try {
      const map = await ensureRemoteConfigMap();
      res.json({ docs: Object.fromEntries(map) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '원격 설정을 불러오지 못했습니다.' });
    }
  });

  router.post('/config/import', async (req, res) => {
    try {
      const map = await ensureRemoteConfigMap();
      const incoming = req.body?.docs;
      if (!incoming || typeof incoming !== 'object') {
        return res.status(400).json({ message: 'invalid docs' });
      }
      const sidebarSubset = {};
      const other = {};
      for (const [k, v] of Object.entries(incoming)) {
        if (k.startsWith('admin.sidebar.')) sidebarSubset[k] = v;
        else other[k] = v;
      }
      const migratedSidebar = migrateAdminSidebarConfigDocs(sidebarSubset);
      const merged = { ...other, ...migratedSidebar };
      for (const [k, v] of Object.entries(merged)) {
        if (v && typeof v === 'object' && typeof v.id === 'string') {
          const normalized = await persistRemoteConfigDoc(k, v);
          map.set(k, normalized);
        }
      }
      for (const k of Object.keys(incoming)) {
        if (!(k in merged)) {
          map.delete(k);
          await deleteRemoteConfigDocFile(k);
        }
      }
      for (const k of Object.keys(merged)) {
        broadcastRemoteConfigChange({ docId: k, action: 'upsert' });
      }
      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: '원격 설정 가져오기에 실패했습니다.' });
    }
  });

  router.get('/config/stream', async (req, res) => {
    const configSseClients = deps.configSseClients;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    applyCorsOriginHeaders(req, res);
    res.flushHeaders?.();
    try {
      res.write(`: connected ${Date.now()}\n\n`);
    } catch {
      /* ignore */
    }
    configSseClients.add(res);
    const ping = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch (_) {
        clearInterval(ping);
        configSseClients.delete(res);
      }
    }, 5000);
    req.on('close', () => {
      clearInterval(ping);
      configSseClients.delete(res);
    });
  });

  return router;
}

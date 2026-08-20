import express from 'express';
import { wrapAsyncRoute } from '../wrapAsyncRoute.mjs';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { bindErrandOriginCrud } from '../errand/errandOriginCrud.mjs';
import { bindErrandMatchCreate } from '../errand/errandMatchCreate.mjs';
import { bindErrandMatchPatch, tryErrandApplicantOriginPatch } from '../errand/errandMatchPatch.mjs';
import { handleErrandMatchListGet } from '../errand/handleErrandMatchListGet.mjs';
import { bindErrandMatchCancel } from '../errand/errandMatchCancelHttp.mjs';
import { getErrandJobById, getErrandMatchById } from '../errand/errandOriginDbOps.mjs';

export function createErrandRouter(deps) {
  const { handleErrandPublicListGet, registrationApi } = deps;
  const router = express.Router();
  const originCrud = bindErrandOriginCrud(registrationApi);
  const handleMatchCreate = bindErrandMatchCreate(registrationApi);
  const handleMatchPatch = bindErrandMatchPatch(registrationApi);

  router.use(createMenuBannerRouter('errand'));

  router.get('/', (req, res) => handleErrandPublicListGet(req, res));
  router.get('/matches', (req, res) => handleErrandMatchListGet(req, res, registrationApi));
  router.post('/matches/cancel', bindErrandMatchCancel(registrationApi));
  router.post('/', (req, res, next) => {
    if (req.body?.isMatchHistory === true) {
      return handleMatchCreate(req, res, next);
    }
    return originCrud.handleCreate(req, res, next);
  });
  router.get(
    '/:id',
    wrapAsyncRoute(async (req, res) => {
      const origin = await getErrandJobById(req.params.id);
      if (origin) return res.json(origin);
      const mh = await getErrandMatchById(req.params.id);
      if (mh) return res.json(mh);
      return res.status(404).json({ message: 'Not found' });
    }),
  );
  router.patch('/:id', async (req, res, next) => {
    try {
      const origin = await getErrandJobById(req.params.id);
      if (origin) {
        const handled = await tryErrandApplicantOriginPatch(req, res, origin, registrationApi);
        if (handled) return;
        return originCrud.handlePatch(req, res, next);
      }
      return handleMatchPatch(req, res, next);
    } catch (e) {
      next(e);
    }
  });
  router.delete('/:id', originCrud.handleDelete);

  return router;
}

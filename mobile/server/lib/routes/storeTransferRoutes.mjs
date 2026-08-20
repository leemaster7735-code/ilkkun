import express from 'express';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { bindStoreOriginCrud } from '../store/storeOriginCrud.mjs';
import { handleStoreMatchListGet } from '../store/handleStoreMatchListGet.mjs';
import { createStoreMatchActionRouter } from '../store/storeMatchActions.mjs';

export function createStoreTransferRouter(crudHandlers) {
  const { handleStorePublicListGet, registrationApi } = crudHandlers;
  const router = express.Router();
  const originCrud = bindStoreOriginCrud(registrationApi);
  const matchActions = createStoreMatchActionRouter(registrationApi);

  router.use(createMenuBannerRouter('store-transfer'));

  router.get('/', (req, res) => handleStorePublicListGet(req, res));
  router.use('/matches', matchActions);
  router.get('/matches', (req, res) => handleStoreMatchListGet(req, res, registrationApi));
  router.post('/', originCrud.handleCreate);
  router.get('/:id', originCrud.handleGetById);
  router.patch('/:id', originCrud.handlePatch);
  router.delete('/:id', originCrud.handleDelete);

  return router;
}

export const createStoreRouter = createStoreTransferRouter;

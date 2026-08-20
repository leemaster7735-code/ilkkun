import express from 'express';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { bindAlbaOriginCrud } from '../alba/albaOriginCrud.mjs';

export function createAlbaRouter(crudHandlers) {
  const {
    handleAlbaPublicListGet,
    recruitMenuMatchRouters,
    registrationApi,
  } = crudHandlers;
  const router = express.Router();
  const originCrud = bindAlbaOriginCrud(registrationApi);

  router.use(createMenuBannerRouter('alba'));

  router.get('/', (req, res) => handleAlbaPublicListGet(req, res));
  router.post('/', originCrud.handleCreate);
  if (recruitMenuMatchRouters?.alba) {
    router.use('/matches', recruitMenuMatchRouters.alba);
  }
  router.get('/:id', originCrud.handleGetById);
  router.patch('/:id', originCrud.handlePatch);
  router.delete('/:id', originCrud.handleDelete);

  return router;
}

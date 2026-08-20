import express from 'express';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { bindGujikOriginCrud } from '../gujik/gujikOriginCrud.mjs';

export function createGujikRouter(crudHandlers) {
  const {
    handleGujikPublicListGet,
    patchJobUserHandler,
    recruitMenuMatchRouters,
    registrationApi,
  } = crudHandlers;
  const router = express.Router();
  const originCrud = bindGujikOriginCrud(registrationApi);

  router.use(createMenuBannerRouter('gujik'));

  router.get('/', (req, res) => handleGujikPublicListGet(req, res));
  router.post('/', originCrud.handleCreate);
  if (recruitMenuMatchRouters?.gujik) {
    router.use('/matches', recruitMenuMatchRouters.gujik);
  }
  router.get('/:id', originCrud.handleGetById);
  router.patch('/:id/user', (req, res) => patchJobUserHandler(req, res, { menuKey: 'gujik' }));
  router.patch('/:id', originCrud.handlePatch);
  router.delete('/:id', originCrud.handleDelete);

  return router;
}

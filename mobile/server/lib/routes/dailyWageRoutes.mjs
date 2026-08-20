import express from 'express';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { bindDailyOriginCrud } from '../daily/dailyOriginCrud.mjs';

export function createDailyWageRouter(crudHandlers) {
  const {
    handleDailyPublicListGet,
    recruitMenuMatchRouters,
    registrationApi,
  } = crudHandlers;
  const router = express.Router();
  const originCrud = bindDailyOriginCrud(registrationApi);

  router.use(createMenuBannerRouter('daily-wage'));

  router.get('/', (req, res) => handleDailyPublicListGet(req, res));
  router.post('/', originCrud.handleCreate);
  if (recruitMenuMatchRouters?.daily) {
    router.use('/matches', recruitMenuMatchRouters.daily);
  }
  router.get('/:id', originCrud.handleGetById);
  router.patch('/:id', originCrud.handlePatch);
  router.delete('/:id', originCrud.handleDelete);

  return router;
}

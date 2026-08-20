import express from 'express';
import { createMenuBannerRouter } from './menuBannerRoutes.mjs';
import { bindAuctionOriginCrud } from '../auction/auctionOriginCrud.mjs';
import { handleAuctionMatchListGet } from '../auction/handleAuctionMatchListGet.mjs';

export function createAuctionRouter(crudHandlers) {
  const { handleAuctionPublicListGet, registrationApi } = crudHandlers;
  const router = express.Router();
  const originCrud = bindAuctionOriginCrud(registrationApi);

  router.use(createMenuBannerRouter('auction'));

  router.get('/', (req, res) => handleAuctionPublicListGet(req, res));
  router.get('/matches', (req, res) => handleAuctionMatchListGet(req, res, registrationApi));
  router.post('/', originCrud.handleCreate);
  router.get('/:id', originCrud.handleGetById);
  router.patch('/:id', originCrud.handlePatch);
  router.delete('/:id', originCrud.handleDelete);

  return router;
}

/** 부동산 전용 — 매칭 POST */
import { createMenuMatchHttp } from '../menuIsolation/createMenuMatchHttp';

const api = createMenuMatchHttp('storeTransfer');

export const postMatch = api.postMatch;

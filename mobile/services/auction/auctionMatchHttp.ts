/** 상품판매 전용 — 매칭 POST */
import { createMenuMatchHttp } from '../menuIsolation/createMenuMatchHttp';

const api = createMenuMatchHttp('auction');

export const postMatch = api.postMatch;

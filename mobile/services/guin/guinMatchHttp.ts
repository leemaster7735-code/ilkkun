/** 구인 전용 — 매칭 POST */
import { createMenuMatchHttp } from '../menuIsolation/createMenuMatchHttp';

const api = createMenuMatchHttp('guin');

export const postMatch = api.postMatch;

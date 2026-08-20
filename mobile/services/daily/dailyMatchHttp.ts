/** 일당 전용 — 매칭 POST */
import { createMenuMatchHttp } from '../menuIsolation/createMenuMatchHttp';

const api = createMenuMatchHttp('daily');

export const postMatch = api.postMatch;

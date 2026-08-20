/** 아르바이트 전용 — 매칭 POST */
import { createMenuMatchHttp } from '../menuIsolation/createMenuMatchHttp';

const api = createMenuMatchHttp('alba');

export const postMatch = api.postMatch;

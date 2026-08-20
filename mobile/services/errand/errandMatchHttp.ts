/** 심부름 전용 — 매칭 POST */
import { createMenuMatchHttp } from '../menuIsolation/createMenuMatchHttp';

const api = createMenuMatchHttp('errand');

export const postMatch = api.postMatch;

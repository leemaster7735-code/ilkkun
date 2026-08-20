/**
 * 메뉴별 매칭 POST — 해당 메뉴 경로만 (httpClient 공용).
 */
import { httpClient } from '../api/httpClient';

export type MenuMatchHttpApi = {
  postMatch: (path: string, payload: unknown) => Promise<unknown>;
};

export function createMenuMatchHttp(_menuId: string): MenuMatchHttpApi {
  async function postMatch(path: string, payload: unknown): Promise<unknown> {
    return httpClient(path, {
      method: 'POST',
      body: JSON.stringify(payload),
      timeout: 28_000,
    });
  }
  return { postMatch };
}

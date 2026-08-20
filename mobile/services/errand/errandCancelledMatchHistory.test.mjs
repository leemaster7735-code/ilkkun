/**
 * 취소 merge-key 가 재신청 MH 를 진행 탭에서 숨기지 않는지.
 */
import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import {
  markErrandMatchHistoryCancelled,
  isErrandMatchHistoryCancelled,
  filterOutCancelledErrandMatchHistory,
  unmarkErrandMatchHistoryCancelledKey,
} from './errandCancelledMatchHistory.ts';
import { prepareErrandMatchTabRows } from './errandMatchTabPrep.ts';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
} from '@ilkkun/errand-rules';

function ensureSessionStorage() {
  if (typeof globalThis.sessionStorage !== 'undefined' && globalThis.sessionStorage?.removeItem) {
    try {
      globalThis.sessionStorage.removeItem('ilkkun_cancelled_errand_mh_keys_v1');
    } catch {
      /* ignore */
    }
    return;
  }
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(k, String(v));
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

describe('errandCancelledMatchHistory re-apply', () => {
  beforeEach(() => {
    ensureSessionStorage();
  });

  it('unmark allows same origin|requester after cancel in match tab prep', () => {
    const row = {
      isMatchHistory: true,
      category: ERRAND_CATEGORY_CANONICAL,
      page: ERRAND_SUBPAGE_OR_LIST_CONTEXT,
      matchOriginId: 'origin_1',
      matchRequesterUserId: 'user_a',
      status: '확정대기',
      matchedAt: Date.now(),
    };
    markErrandMatchHistoryCancelled(row);
    assert.equal(isErrandMatchHistoryCancelled(row), true);
    assert.equal(filterOutCancelledErrandMatchHistory([row]).length, 0);
    assert.equal(prepareErrandMatchTabRows([row]).length, 0);

    unmarkErrandMatchHistoryCancelledKey('origin_1|u:user_a');
    assert.equal(isErrandMatchHistoryCancelled(row), false);
    assert.equal(prepareErrandMatchTabRows([row]).length, 1);
  });
});

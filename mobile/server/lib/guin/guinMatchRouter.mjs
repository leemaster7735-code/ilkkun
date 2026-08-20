import { createGuinMatchHttp } from './guinMatchHttp.mjs';
import { isGuinPostingOrigin } from '../guinListingLifecycle.mjs';
import { applyGuinLifecycleAfterOriginUpsert } from '../jobUtils.mjs';
import {
  ensureGuinMatchTradeChatRoom,
  closeGuinMatchTradeChatRoom,
} from './guinMatchTradeChat.mjs';

export function createGuinMatchRouter(deps) {
  return createGuinMatchHttp({
    ...deps,
    isGuinPostingOrigin,
    applyGuinLifecycleAfterOriginUpsert,
    ensureMatchTradeChat: ensureGuinMatchTradeChatRoom,
    closeMatchTradeChat: closeGuinMatchTradeChatRoom,
    assertMatchFinalizeOwner: async ({ isOriginOwner }) => isOriginOwner,
  });
}

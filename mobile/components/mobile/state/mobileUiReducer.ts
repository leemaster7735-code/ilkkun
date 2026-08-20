import { AppView } from '../../../types';
import { isLegacyIntegratedMatchHistoryRoute } from '../constants/matchHistoryPageTitle';

/**
 * 구 페이지명 → 캐노니컬 페이지명.
 */
const LEGACY_PAGE_TITLE_REWRITES: Record<string, string> = {
  '매장 양도양수': '부동산',
  '매장양도양수': '부동산',
  '폐업제품': '상품판매',
  '실시간 제품 경매': '상품판매',
  '상품경매': '상품판매',
  '상점임대': '부동산',
  '상가임대': '부동산',
  '점포임대': '부동산',
  /** AI Host·MH 컨텍스트 표기 → 메뉴 표준 제목 (키 변경 리마운트·깜박임 방지) */
  '심부룸': '심부름',
};

const normalizeMobileSubPageTitle = (raw: string): string => {
  const t = String(raw ?? '').trim();
  if (!t) return '';
  return LEGACY_PAGE_TITLE_REWRITES[t] ?? t;
};

export interface MobileUiState {
  currentView: AppView;
  subPageTitle: string;
  showNotice: boolean;
  showMenu: boolean;
  isAiLoading: boolean;
  modals: {
    addressSearch: boolean;
    signupSuccess: boolean;
    validationError: boolean;
    findAccount: boolean;
  };
}

export type MobileUiAction =
  | { type: 'SET_VIEW'; view: AppView }
  | { type: 'SET_SUBPAGE'; title: string; view?: AppView }
  | { type: 'TOGGLE_NOTICE'; open: boolean }
  | { type: 'TOGGLE_MENU'; open: boolean }
  | { type: 'SET_AI_LOADING'; loading: boolean }
  | { type: 'OPEN_MODAL'; modal: keyof MobileUiState['modals'] }
  | { type: 'CLOSE_MODAL'; modal: keyof MobileUiState['modals'] };

export const initialMobileUiState: MobileUiState = {
  currentView: AppView.MOBILE_LOGIN,
  subPageTitle: '',
  showNotice: false,
  showMenu: false,
  isAiLoading: false,
  modals: {
    addressSearch: false,
    signupSuccess: false,
    validationError: false,
    findAccount: false,
  }
};

export function mobileUiReducer(state: MobileUiState, action: MobileUiAction): MobileUiState {
  switch (action.type) {
    case 'SET_VIEW':
      return { ...state, currentView: action.view, showNotice: false, showMenu: false };
    case 'SET_SUBPAGE': {
      const title = normalizeMobileSubPageTitle(action.title);
      if (isLegacyIntegratedMatchHistoryRoute(title)) {
        return {
          ...state,
          subPageTitle: '',
          currentView: AppView.MOBILE_DASHBOARD,
          showMenu: false,
        };
      }
      /** 동일 페이지 재진입 시 state 교체·자식 key 리마운트 스킵(등록 직후·AI 배차 시 깜박임 방지) */
      if (
        title === state.subPageTitle &&
        (action.view == null || action.view === state.currentView)
      ) {
        return state;
      }
      return { ...state, subPageTitle: title, currentView: action.view || state.currentView };
    }
    case 'TOGGLE_NOTICE':
      return { ...state, showNotice: action.open };
    case 'TOGGLE_MENU':
      return { ...state, showMenu: action.open };
    case 'SET_AI_LOADING':
      return { ...state, isAiLoading: action.loading };
    case 'OPEN_MODAL':
      return { ...state, modals: { ...state.modals, [action.modal]: true } };
    case 'CLOSE_MODAL':
      return { ...state, modals: { ...state.modals, [action.modal]: false } };
    default:
      return state;
  }
}

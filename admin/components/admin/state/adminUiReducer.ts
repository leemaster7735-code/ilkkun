
import { MockUser } from '../types';

export interface AdminUiState {
  activeTab: string;
  isUserMenuOpen: boolean;
  isAdminMenuOpen: boolean; // Added
  showTerminal: boolean;
  selectedUser: MockUser | null;
  matchFilters: {
    searchText: string;
    startDate: string;
    endDate: string;
    /** 전체: '' */
    employmentType: '' | '구인' | '구직' | '일당' | '아르바이트';
  };
  /** 실시간완료 — 완료(미출근) 패널 전용 필터 */
  matchFiltersNoShow: {
    searchText: string;
    startDate: string;
    endDate: string;
    employmentType: '' | '구인' | '구직' | '일당' | '아르바이트';
  };
}

export type AdminUiAction =
  | { type: 'SET_TAB'; tab: string }
  | { type: 'TOGGLE_USER_MENU'; open?: boolean }
  | { type: 'TOGGLE_ADMIN_MENU'; open?: boolean } // Added
  | { type: 'TOGGLE_TERMINAL'; open?: boolean }
  | { type: 'SELECT_USER'; user: MockUser | null }
  | { type: 'SET_MATCH_FILTERS'; filters: Partial<AdminUiState['matchFilters']> }
  | { type: 'SET_MATCH_FILTERS_NO_SHOW'; filters: Partial<AdminUiState['matchFiltersNoShow']> }
  | { type: 'RESET_MATCH_FILTERS_COMPLETED' }
  | { type: 'RESET_MATCH_FILTERS_NO_SHOW' };

function todayYmdLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const initialAdminUiState: AdminUiState = {
  activeTab: 'dashboard',
  isUserMenuOpen: false,
  isAdminMenuOpen: false, // Added
  showTerminal: false,
  selectedUser: null,
  matchFilters: {
    searchText: '',
    startDate: '',
    endDate: '',
    employmentType: '',
  },
  matchFiltersNoShow: {
    searchText: '',
    startDate: '',
    endDate: '',
    employmentType: '',
  },
};

export function adminUiReducer(state: AdminUiState, action: AdminUiAction): AdminUiState {
  switch (action.type) {
    case 'SET_TAB':
      return { ...state, activeTab: action.tab };
    case 'TOGGLE_USER_MENU':
      return { ...state, isUserMenuOpen: action.open !== undefined ? action.open : !state.isUserMenuOpen };
    case 'TOGGLE_ADMIN_MENU':
      return { ...state, isAdminMenuOpen: action.open !== undefined ? action.open : !state.isAdminMenuOpen };
    case 'TOGGLE_TERMINAL':
      return { ...state, showTerminal: action.open !== undefined ? action.open : !state.showTerminal };
    case 'SELECT_USER':
      return { ...state, selectedUser: action.user };
    case 'SET_MATCH_FILTERS':
      return { ...state, matchFilters: { ...state.matchFilters, ...action.filters } };
    case 'SET_MATCH_FILTERS_NO_SHOW':
      return { ...state, matchFiltersNoShow: { ...state.matchFiltersNoShow, ...action.filters } };
    case 'RESET_MATCH_FILTERS_COMPLETED': {
      const today = todayYmdLocal();
      return {
        ...state,
        matchFilters: {
          searchText: '',
          startDate: today,
          endDate: today,
          employmentType: '',
        },
      };
    }
    case 'RESET_MATCH_FILTERS_NO_SHOW': {
      const today = todayYmdLocal();
      return {
        ...state,
        matchFiltersNoShow: {
          searchText: '',
          startDate: today,
          endDate: today,
          employmentType: '',
        },
      };
    }
    default:
      return state;
  }
}

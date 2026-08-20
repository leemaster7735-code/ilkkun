import {
  UserPlus,
  Search,
  Banknote,
  Clock,
  Building2,
  Archive,
  MessageCircle,
  CheckSquare,
} from 'lucide-react';
import { OPERATOR_CHAT_PAGE_TITLE, OPERATOR_CHAT_PAGE_TITLE_LEGACY } from '@ilkkun/api';
import { AppView } from '../../../types';
import {
  ERRAND_CATEGORY_CANONICAL,
  ERRAND_SUBPAGE_OR_LIST_CONTEXT,
  ERRAND_COMPLETED_PAGE_TITLE,
} from '@ilkkun/errand-rules';
import { MATCH_HISTORY_PAGE_TITLE } from '../constants/matchHistoryPageTitle';

export type MobileMenuItem = {
  /** 페이지 확장 시 내부 키로 사용 (문자열 변경해도 기능 영향 최소화) */
  id: string;
  /** 사용자에게 보이는 제목(기존 디자인 유지) */
  label: string;
  /** 기본 이동 뷰 (현재는 SubPageView 컨테이너로 통일) */
  view: AppView;
  /** 아이콘/스타일은 디자인 그대로 유지 */
  icon: any;
  color: string;
  border: string;
  bg: string;
  rotate?: boolean;
  disabled?: boolean;
};

/** 페이지별 등록 가능 회원: 기업만 / 개인만 / 둘 다 / 등록 없음 */
export type RegisterRole = 'employer' | 'worker' | 'both' | 'none';

/** 페이지 제목(label)별 등록 버튼 표시·허용 역할 */
export const PAGE_REGISTER_ROLE: Record<string, RegisterRole> = {
  '구인': 'employer',                // 기업만 등록 가능
  '구직': 'worker',                  // 개인회원만 등록 가능
  '일당': 'both',                    // 개인·기업 등록 가능
  '아르바이트': 'both',              // 개인·기업 등록 가능
  [MATCH_HISTORY_PAGE_TITLE]: 'none', // 등록 버튼 없음
  '진행내역': 'none',                 // 구 제목 호환
  '부동산': 'both',                // 개인·기업 등록 가능 (대시보드 라벨)
  '매장 양도양수': 'both',           // 개인·기업 등록 가능 (내부 페이지 타이틀)
  '상품판매': 'both',
  '상품경매': 'both',                // 구 제목 호환
  '실시간 제품 경매': 'both',        // 구 제목 호환
  '폐업제품': 'both',                // 구버전 제목 호환(내부 category)
  '커뮤니티': 'both',                // 개인·기업 등록 가능
  [ERRAND_SUBPAGE_OR_LIST_CONTEXT]: 'both',
  [ERRAND_CATEGORY_CANONICAL]: 'both',
  /** 심부름 매칭완료 후 조회 전용 — 신규 등록 불가 */
  [ERRAND_COMPLETED_PAGE_TITLE]: 'none',
  [OPERATOR_CHAT_PAGE_TITLE]: 'none',
  [OPERATOR_CHAT_PAGE_TITLE_LEGACY]: 'none',
  '준비중': 'none',
};

/**
 * 모바일 대시보드(4x3 아이콘 그리드) 메뉴 정의
 * ✅ 페이지 추가/수정은 여기만 바꾸면 되도록 분리
 * ✅ UI(디자인)에는 영향 없음
 */
export const MOBILE_MENU_ITEMS: MobileMenuItem[] = [
  { id: 'recruit', label: '구인', icon: UserPlus, color: 'text-blue-400', border: 'border-blue-500/30', bg: 'bg-blue-500/10', view: AppView.MOBILE_JOB_POSTING },
  { id: 'jobsearch', label: '구직', icon: Search, color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/10', view: AppView.MOBILE_JOB_POSTING },
  { id: 'daily_wage', label: '일당', icon: Banknote, color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10', view: AppView.MOBILE_JOB_POSTING },
  { id: 'alba', label: '아르바이트', icon: Clock, color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/10', view: AppView.MOBILE_JOB_POSTING },
  { id: 'store_transfer', label: '부동산', icon: Building2, color: 'text-purple-400', border: 'border-purple-500/30', bg: 'bg-purple-500/10', view: AppView.MOBILE_JOB_POSTING },
  { id: 'closing_sale', label: '상품판매', icon: Archive, color: 'text-rose-400', border: 'border-rose-500/30', bg: 'bg-rose-500/10', view: AppView.MOBILE_JOB_POSTING },
  { id: 'community', label: '커뮤니티', icon: MessageCircle, color: 'text-indigo-400', border: 'border-indigo-500/30', bg: 'bg-indigo-500/10', view: AppView.MOBILE_JOB_POSTING },
  /** 심부름 매칭완료 전용 — 등록자·신청자가 매칭 완료된 심부름의 상세를 좌우 분할 뷰로 확인 */
  { id: 'errand_complete', label: ERRAND_COMPLETED_PAGE_TITLE, icon: CheckSquare, color: 'text-teal-400', border: 'border-teal-500/30', bg: 'bg-teal-500/10', view: AppView.MOBILE_JOB_POSTING },
];

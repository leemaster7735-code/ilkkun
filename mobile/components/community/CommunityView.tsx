
import React, { useState, useRef, useEffect, useCallback, useContext } from 'react';
import { createPortal } from 'react-dom';
import { AppView, UserRole } from '../../types';
import {
  addCommunityCommentRemote,
  createCommunityPostRemote,
  deleteCommunityPostRemote,
  deleteCommunityCommentRemote,
  fetchCommunityPostsPublic,
  fetchCommunityPostRemote,
  updateCommunityCommentRemote,
  updateCommunityPostRemote,
  recordCommunityPostViewRemote,
  reportCommunityPostRemote,
  setCommunityPostLikeRemote,
  type ServerCommunityComment,
  type ServerCommunityPost,
} from '../../services/community/communityApi';
import {
  readCommunityPostsCache,
  writeCommunityPostsCache,
} from '../../services/community/communityPostsCache';
import { loadMemberProfile } from '../../services/community/communityProfileAccess';
import { getApiBaseUrl } from '../../services/api/apiConfig';
import { getStoredAccessToken } from '../../services/api/authToken';
import { useAuth } from '../../context/AuthContext';
import { subscribeEventDrivenGate } from '../../services/realtime/eventDrivenPollPolicy';
import CalmLuxuryLayout from '../mobile/layout/CalmLuxuryLayout';
import MobileAppTopBar from '../mobile/common/MobileAppTopBar';
import PageNoticeBanner from '../mobile/common/PageNoticeBanner';
import PageUnderNoticeAdStrip from '../mobile/common/PageUnderNoticeAdStrip';
import { COMMUNITY_HEADER_THEME } from './theme/communityPageTheme';
import CommunitySingleTitleBar from './ui/CommunitySingleTitleBar';
import CommunityDetailTitleBar from './ui/CommunityDetailTitleBar';
import { COMMUNITY_TITLE_BAR_ACCENT } from './theme/communityPageTheme';
import { MOBILE_MENU_TOPBAR_PROPS } from '../mobile/constants/mobileTopBarLayout';
import { MOBILE_CONTENT_HORIZONTAL_PAD } from '../mobile/constants/mobileContentLayout';
import { Users } from 'lucide-react';
import HorizontalDragScroll, {
  HorizontalScrollGestureContext,
} from '../mobile/common/HorizontalDragScroll';
import { resolveBackendMediaUrl } from '../../services/api/mediaUrl';
import { compressImage } from '../mobile/utils/imageCompressor';
import { showAppConfirm } from '../../services/ui/appAlertStore';
import {
  Send, X, Heart, MessageCircle,
  Trash2, Eye, Pencil, Smile, Search, Flag, Rocket, ImagePlus,
} from 'lucide-react';

interface CommunityViewProps {
  setCurrentView: (v: AppView) => void;
  onMenuClick: (title: string) => void;
  userName: string;
  /** 로그인 아이디(파일 로그인 등) — 서버 글·댓글 작성·삭제 시 사용 */
  userLoginId?: string;
  userRole: UserRole | null;
  showMenu: boolean;
  toggleMenu: (open: boolean) => void;
}

interface CommunityPost {
  id: string | number;
  author: string;
  authorLoginId?: string;
  /** 회원 증명사진 등 — 서버·로컬 프로필에서 채움 */
  authorAvatar?: string | null;
  category: string;
  title: string;
  content: string;
  image: string | null;
  createdAt: Date;
  likes: number;
  liked: boolean;
  views: number;
  reportCount: number;
  comments: CommunityComment[];
}

interface CommunityComment {
  id: string | number;
  author: string;
  authorLoginId?: string;
  authorAvatar?: string | null;
  content: string;
  image: string | null;
  parentId?: string | null;
  createdAt: Date;
}

type ViewMode = 'list' | 'write' | 'detail';

const COMMUNITY_CATEGORIES = [
  '전체', '건설·현장', '운송·배달', '요식업', '유통·판매',
  '사무·회계', '교육·강사', 'IT·디자인', '자유게시판', '기타'
];

/** 분야 칩 — 가로 스크롤 중 오클릭 방지 (구인 전체분야와 동일 패턴) */
function CommunityCategoryChip({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: (cat: string) => void;
}) {
  const gesture = useContext(HorizontalScrollGestureContext);
  return (
    <button
      type="button"
      onClick={() => {
        if (gesture?.wasRecentScroll()) return;
        onSelect(label);
      }}
      className={`shrink-0 rounded-full px-3.5 py-2 text-[11px] font-semibold tracking-wide transition-all ${
        active
          ? 'border border-indigo-500 bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
          : 'border border-slate-700 bg-slate-900/60 text-slate-300 hover:border-indigo-500/50 hover:text-indigo-300 hover:shadow-sm'
      }`}
    >
      {label}
    </button>
  );
}

function canUseCommunityApi(): boolean {
  const token = getStoredAccessToken();
  return !!getApiBaseUrl() && !!token && token.startsWith('ilkkun-');
}

function isCommunityPostAuthor(
  post: CommunityPost,
  loginId: string,
  userName: string,
  displayName: string,
): boolean {
  const login = loginId.trim().toLowerCase();
  const postLogin = String(post.authorLoginId || '').trim().toLowerCase();
  if (login && postLogin && login === postLogin) return true;
  const author = String(post.author || '').trim();
  if (!author) return false;
  return author === userName.trim() || author === displayName.trim();
}

/** 커뮤니티 삭제 확인 — 다크 테마 */
function CommunityDeleteConfirmModal({
  open,
  onConfirm,
  onCancel,
  submitting = false,
}: {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  submitting?: boolean;
}) {
  if (!open) return null;
  const el =
    typeof document !== 'undefined'
      ? document.getElementById('ilkkun-portal-root') ?? document.body
      : null;
  if (!el) return null;
  const cover = el === document.body ? 'fixed' : 'absolute';

  return createPortal(
    <div
      className={`${cover} inset-0 z-[250] flex items-center justify-center bg-black/55 px-6 backdrop-blur-[6px] animate-[fadeIn_0.22s_ease-out]`}
      onClick={onCancel}
      role="presentation"
    >
      <div
        className="relative w-full max-w-[min(20rem,calc(100vw-2.5rem))] overflow-hidden rounded-3xl border border-slate-700/60 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 p-6 text-center shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-delete-title"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-indigo-500/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-8 -left-8 h-24 w-24 rounded-full bg-rose-500/15 blur-2xl" />
        <div className="relative mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/15 to-slate-900 shadow-inner">
          <Trash2 size={26} className="text-rose-400" strokeWidth={1.5} />
        </div>
        <h3 id="community-delete-title" className="relative text-[17px] font-bold tracking-tight text-slate-100">
          삭제 하시겠습니까?
        </h3>
        <p className="relative mt-2 text-[12px] leading-relaxed text-slate-400">
          삭제한 글은 목록에서 숨겨지며 복구할 수 없습니다.
        </p>
        <div className="relative mt-6 flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="flex-1 rounded-2xl border border-slate-700 bg-slate-800 py-3.5 text-[14px] font-bold text-slate-300 shadow-sm transition-all hover:bg-slate-700 active:scale-[0.98] disabled:opacity-50"
          >
            아니오
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="flex-1 rounded-2xl border border-rose-500/40 bg-gradient-to-br from-rose-500 to-rose-600 py-3.5 text-[14px] font-bold text-white shadow-md shadow-rose-500/20 transition-all hover:from-rose-600 hover:to-rose-700 active:scale-[0.98] disabled:opacity-70"
          >
            {submitting ? '삭제 중…' : '네'}
          </button>
        </div>
      </div>
    </div>,
    el,
  );
}

/** 미래형 다크 네온 테마 */
const COMM = {
  page: '!bg-[#020617]',
  surface: 'bg-slate-900/60 border-slate-500/80',
  surfaceAlt: 'bg-slate-800/40',
  strip: 'bg-slate-900/80',
  stripBorder: 'border-slate-500/80',
  border: 'border-slate-500/80',
  textMain: 'text-slate-100',
  textSub: 'text-slate-400',
  accent: 'text-cyan-400',
  badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
} as const;

const EMOJI_LIST = [
  '😀','😂','🤣','😊','😍','🥰','😎','🤩','😭','😢',
  '😤','🤔','👍','👏','🙏','💪','🔥','❤️','💯','🎉',
  '👋','✅','⭐','🏆','💼','🔨','🚚','🍳','🏪','💻',
];

const SAMPLE_AUTHORS = ['김일꾼','최사장','한기술','박기사','이사장','정매니저','조기사','박현장','강반장','윤실장','서기사','나사원','오대표','류기능','임현장','송매니저','문기술','장반장','권사장','배대리'];
const SAMPLE_TITLES: [string, string, string][] = [
  ['오늘 현장 분위기가 좋았습니다','건설·현장','오늘 작업한 현장이 정말 깨끗하고 사장님도 친절하셨어요.\n다들 좋은 현장 만나시길 바랍니다!'],
  ['인력 구할 때 팁 공유합니다','자유게시판','일꾼 앱으로 인력 구할 때 카테고리별로 검색하면 훨씬 빠르게 찾을 수 있어요.\n지역 설정도 꼭 해두세요.'],
  ['용접 자격증 취득 후기','건설·현장','드디어 용접 기능사 자격증을 땄습니다! 약 3개월 준비했고 실기가 까다롭지만 하면 됩니다. 🔥'],
  ['이번 주 일정 공유드려요','운송·배달','월~수: 강남 인테리어 현장\n목~금: 송파 리모델링\n같은 현장 계신 분 반갑습니다!'],
  ['배달 오토바이 추천해주세요','운송·배달','125cc급으로 배달용 바이크 알아보고 있는데 추천 부탁드립니다.'],
  ['요식업 알바 후기','요식업','주말 파트타임으로 카페에서 일했는데 생각보다 보람 있었어요 ☕'],
  ['마트 재고관리 꿀팁','유통·판매','재고관리 할 때 바코드 스캐너 앱 쓰면 편합니다. 공유드려요.'],
  ['엑셀 단축키 모음','사무·회계','Ctrl+Shift+L 필터, Alt+= 자동합계 등 자주 쓰는 단축키 정리합니다.'],
  ['과외 학생 구합니다','교육·강사','수학 과외 경력 5년입니다. 중·고등학생 문의 주세요.'],
  ['프론트엔드 개발 트렌드 2026','IT·디자인','올해는 React 19 + Server Components가 대세인 것 같습니다.'],
  ['안전모 제대로 쓰는 법','건설·현장','턱끈 꽉 조이고, 내피 교체주기 6개월 권장합니다. 안전 최우선! 👷'],
  ['지게차 면허 취득 방법','건설·현장','필기 + 실기 총 2주 정도 소요됩니다. 학원비 30만원 내외.'],
  ['택배 분류작업 경험담','운송·배달','새벽 분류작업 해봤는데 체력이 중요합니다. 장갑 꼭 챙기세요.'],
  ['프랜차이즈 창업 후기','요식업','치킨집 창업 6개월차입니다. 궁금하신 점 댓글 주세요.'],
  ['편의점 야간근무 팁','유통·판매','새벽 2~4시가 제일 한가합니다. 그때 발주 정리하면 편해요.'],
  ['세무 신고 기간 안내','사무·회계','부가세 예정신고 4/25 마감입니다. 미리미리 준비하세요!'],
  ['코딩 부트캠프 수료 후기','IT·디자인','6개월 과정 마치고 바로 취업했습니다. 포트폴리오가 중요해요.'],
  ['영어 회화 스터디 모집','교육·강사','매주 토요일 오전 10시 강남역 근처에서 진행합니다.'],
  ['인테리어 시공 단가표 공유','건설·현장','2026년 기준 평당 시공 단가 정리해봤습니다.'],
  ['퀵서비스 수입 현실','운송·배달','하루 평균 15~20건 정도 뛰면 20만원 내외입니다.'],
  ['카페 바리스타 자격증 후기','요식업','2급은 독학 가능하고 1급은 학원 추천드립니다.'],
  ['대형마트 시식코너 후기','유통·판매','주말 시식 행사 알바 다녀왔는데 사람이 정말 많더라고요.'],
  ['원가 계산 엑셀 서식 공유','사무·회계','제조업 원가 계산용 엑셀 서식 만들어봤습니다.'],
  ['수능 국어 출제 경향 분석','교육·강사','2026 수능 국어는 비문학 난이도가 올라갈 것으로 보입니다.'],
  ['UI 디자인 포트폴리오 팁','IT·디자인','Figma 프로젝트 3~4개면 충분합니다. 퀄리티가 핵심!'],
  ['비오는 날 현장 안전수칙','건설·현장','우천 시 전기작업 금지, 미끄럼 방지 안전화 필수입니다.'],
  ['냉장 탑차 운전 주의사항','운송·배달','온도 체크 수시로 하고, 문 열 때 빠르게 하역하세요.'],
  ['주방 위생관리 체크리스트','요식업','HACCP 기준으로 주방 위생 관리 체크리스트 만들었습니다.'],
  ['재고 실사 효율적으로 하는 법','유통·판매','구역별로 나눠서 2인 1조로 하면 시간 절약됩니다.'],
  ['4대보험 계산 방법','사무·회계','급여 300만원 기준 4대보험 본인부담금 약 27만원입니다.'],
  ['온라인 수업 플랫폼 비교','교육·강사','줌 vs 구글미트 vs 팀즈, 각각 장단점 정리했습니다.'],
  ['Python 자동화 스크립트 공유','IT·디자인','엑셀 데이터 자동 정리하는 파이썬 코드 공유합니다.'],
  ['주말 현장 수당 계산법','건설·현장','주말근무 시 통상임금의 1.5배 적용됩니다. 참고하세요.'],
  ['오늘 점심 뭐 드셨나요?','자유게시판','현장 근처 맛집 추천 해주세요~ 매일 같은 메뉴 질려요 😂'],
  ['신입 일꾼 조언 부탁드립니다','자유게시판','처음 현장 나가는데 뭘 준비해야 할까요?'],
  ['출퇴근 교통비 절약 팁','자유게시판','정기권 + 환승 잘 활용하면 월 5만원은 절약 가능합니다.'],
  ['건강관리 어떻게 하세요?','자유게시판','육체노동 많으신 분들 허리 관리법 공유해주세요 🙏'],
  ['겨울철 방한용품 추천','기타','핫팩, 방한장갑, 넥워머 3종 세트면 현장에서 버틸 수 있습니다.'],
  ['중고 공구 거래 사이트 추천','기타','당근마켓이나 중고나라에서 상태 좋은 공구 많이 올라옵니다.'],
  ['일꾼 앱 업데이트 후기','기타','새 버전 UI가 훨씬 깔끔해졌네요. 개발팀 수고하셨습니다! 👏'],
];

const SAMPLE_POSTS: CommunityPost[] = SAMPLE_TITLES.map(([title, category, content], i) => ({
  id: i + 1,
  author: SAMPLE_AUTHORS[i % SAMPLE_AUTHORS.length],
  authorAvatar: null,
  category,
  title,
  content,
  image: null,
  createdAt: new Date(2026, 2, 5, 9, 0, 0, 0 - i * 3600000 * 3),
  likes: Math.floor(Math.random() * 40),
  liked: false,
  views: Math.floor(Math.random() * 120) + 5,
  reportCount: i % 11,
  comments: i % 3 === 0 ? [
    { id: i * 10 + 1, author: SAMPLE_AUTHORS[(i + 3) % SAMPLE_AUTHORS.length], authorAvatar: null, content: '좋은 글이네요! 참고하겠습니다. 👍', image: null, createdAt: new Date(2026, 2, 5, 10, 0, 0, 0 - i * 3600000 * 3) },
  ] : i % 5 === 0 ? [
    { id: i * 10 + 1, author: SAMPLE_AUTHORS[(i + 2) % SAMPLE_AUTHORS.length], authorAvatar: null, content: '공감합니다!', image: null, createdAt: new Date(2026, 2, 5, 10, 0, 0, 0 - i * 3600000 * 3) },
    { id: i * 10 + 2, author: SAMPLE_AUTHORS[(i + 5) % SAMPLE_AUTHORS.length], authorAvatar: null, content: '저도 비슷한 경험 있어요~ 🙏', image: null, createdAt: new Date(2026, 2, 5, 11, 0, 0, 0 - i * 3600000 * 3) },
  ] : [],
}));

let nextPostId = 100;
let nextCommentId = 100;

function mapServerCommentToLocal(c: ServerCommunityComment): CommunityComment {
  const img =
    c.image != null && String(c.image).trim() ? resolveBackendMediaUrl(String(c.image)) : null;
  return {
    id: c.id,
    author: c.authorDisplayName || c.authorLoginId || '익명',
    authorLoginId: c.authorLoginId,
    authorAvatar: c.authorAvatar ?? null,
    content: c.content,
    image: img,
    parentId: c.parentId ?? null,
    createdAt: new Date(c.createdAt),
  };
}

function mapServerPostToLocal(p: ServerCommunityPost, _viewerLoginId?: string | null): CommunityPost {
  const liked = typeof p.viewerHasLiked === 'boolean' ? p.viewerHasLiked : false;
  return {
    id: p.id,
    author: p.authorDisplayName || p.authorLoginId || '익명',
    authorLoginId: p.authorLoginId,
    authorAvatar: p.authorAvatar ?? null,
    category: p.category,
    title: p.title,
    content: p.content,
    image:
      p.image != null && String(p.image).trim()
        ? resolveBackendMediaUrl(String(p.image))
        : null,
    createdAt: new Date(p.createdAt),
    likes: p.likes ?? 0,
    liked,
    views: p.views ?? 0,
    reportCount: p.reportCount ?? 0,
    comments: (p.comments || []).map(mapServerCommentToLocal),
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const formatDate = (d: Date) => `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
/** 등록일·댓글 시각 — 초 단위까지 */
const formatDateTime = (d: Date) =>
  `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
/** 카테고리별 액센트 — 다크 네온 칩·라벨 */
function getCategoryAccent(category: string): { label: string; bar: string; chip: string; dot: string } {
  if (category.includes('건설'))
    return { label: 'text-amber-300', bar: 'border-l-amber-400', chip: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30', dot: 'bg-amber-400' };
  if (category.includes('운송'))
    return { label: 'text-sky-300', bar: 'border-l-sky-400', chip: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30', dot: 'bg-sky-400' };
  if (category.includes('요식'))
    return { label: 'text-rose-300', bar: 'border-l-rose-400', chip: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30', dot: 'bg-rose-400' };
  if (category.includes('유통'))
    return { label: 'text-emerald-300', bar: 'border-l-emerald-400', chip: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30', dot: 'bg-emerald-400' };
  if (category.includes('사무'))
    return { label: 'text-violet-300', bar: 'border-l-violet-400', chip: 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30', dot: 'bg-violet-400' };
  if (category.includes('교육'))
    return { label: 'text-cyan-300', bar: 'border-l-cyan-500', chip: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30', dot: 'bg-cyan-500' };
  if (category.includes('IT'))
    return { label: 'text-indigo-300', bar: 'border-l-indigo-400', chip: 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30', dot: 'bg-indigo-400' };
  if (category.includes('자유'))
    return { label: 'text-slate-300', bar: 'border-l-slate-400', chip: 'bg-slate-500/15 text-slate-300 ring-1 ring-slate-500/30', dot: 'bg-slate-400' };
  return { label: 'text-slate-300', bar: 'border-l-slate-400', chip: 'bg-slate-500/15 text-slate-300 ring-1 ring-slate-500/30', dot: 'bg-slate-400' };
}

/** 작성자 아바타가 있으면 표시, 없으면 로켓 아이콘 폴백 */
function CommunityRocketPhotoSlot({
  variant = 'list',
  src,
  alt = '',
}: {
  variant?: 'list' | 'compact';
  src?: string | null;
  alt?: string;
}) {
  const avatarSrc = resolveBackendMediaUrl(String(src || '').trim());
  const rocket = (
    <Rocket size={variant === 'compact' ? 16 : 18} strokeWidth={2} className="text-white drop-shadow-[0_0_4px_rgba(255,255,255,0.8)]" aria-hidden />
  );
  const sizeClass = variant === 'compact' ? 'h-9 w-9 rounded-full' : 'h-11 w-11 rounded-full';
  return (
    <div
      className={`relative flex ${sizeClass} shrink-0 items-center justify-center overflow-hidden border-2 border-fuchsia-400/80 bg-gradient-to-br from-fuchsia-500 via-purple-500 to-indigo-500 shadow-[0_0_10px_rgba(217,70,239,0.4)]`}
      aria-hidden
    >
      {avatarSrc ? (
        <img src={avatarSrc} alt={alt} className="ilk-sharp-media h-full w-full object-cover" loading="lazy" decoding="async" />
      ) : (
        rocket
      )}
    </div>
  );
}

/** 글쓰기 FAB — 메시지 FAB(좌하단 left:16/bottom:72, 56px)와 나란히 두고 자유 드래그 */
const WRITE_FAB_SIZE = 56;
const WRITE_FAB_DRAG_THRESHOLD_PX = 8;
const WRITE_FAB_LS_LEFT = 'ilkkun_community_write_fab_left';
const WRITE_FAB_LS_BOTTOM = 'ilkkun_community_write_fab_bottom';

function clampWriteFabPosition(left: number, bottom: number): { left: number; bottom: number } {
  const m = 6;
  const w = typeof window !== 'undefined' ? window.innerWidth : 400;
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  return {
    left: Math.min(Math.max(m, left), Math.max(m, w - WRITE_FAB_SIZE - m)),
    bottom: Math.min(Math.max(m, bottom), Math.max(m, h - WRITE_FAB_SIZE - m)),
  };
}

function loadWriteFabPosition(): { left: number; bottom: number } {
  // 기본값: 메시지 FAB(left:16) 바로 오른쪽에 나란히
  const fallback = clampWriteFabPosition(16 + WRITE_FAB_SIZE + 12, 72);
  if (typeof window === 'undefined') return fallback;
  try {
    const l = parseInt(localStorage.getItem(WRITE_FAB_LS_LEFT) || '', 10);
    const b = parseInt(localStorage.getItem(WRITE_FAB_LS_BOTTOM) || '', 10);
    if (Number.isFinite(l) && Number.isFinite(b)) return clampWriteFabPosition(l, b);
  } catch {
    /* ignore */
  }
  return fallback;
}

type WriteFabDragRef = {
  pointerId: number;
  startX: number;
  startY: number;
  origLeft: number;
  origBottom: number;
  dragged: boolean;
};

const CommunityView: React.FC<CommunityViewProps> = ({
  setCurrentView,
  onMenuClick: _onMenuClick,
  userName,
  userLoginId = '',
  userRole,
  showMenu,
  toggleMenu,
}) => {
  const auth = useAuth();
  const normalizeDisplayName = (raw: string) => {
    const cleaned = String(raw || '')
      .replace(/\(테스트\)/g, '')
      .replace(/개인회원|기업회원/g, '')
      .trim();
    return cleaned || (userRole === UserRole.EMPLOYER ? '상호명' : '성명');
  };
  const displayLoginName = normalizeDisplayName(userName);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [posts, setPosts] = useState<CommunityPost[]>(() => readCommunityPostsCache() ?? []);
  const [listLoading, setListLoading] = useState(() => (readCommunityPostsCache()?.length ?? 0) === 0);
  const [useRemoteApi, setUseRemoteApi] = useState(false);
  const [apiLoadError, setApiLoadError] = useState<string | null>(null);
  const [deleteConfirmPostId, setDeleteConfirmPostId] = useState<string | number | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const effectiveLoginId = String(
    userLoginId || (auth.user as { loginId?: string; id?: string } | null)?.loginId || auth.user?.id || '',
  ).trim();
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [filterCategory, setFilterCategory] = useState('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const POSTS_PER_PAGE = 20;

  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('자유게시판');
  const [newImage, setNewImage] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | number | null>(null);
  const [showWriteEmoji, setShowWriteEmoji] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentImage, setCommentImage] = useState<string | null>(null);
  const [showCommentEmoji, setShowCommentEmoji] = useState(false);
  const [replyToCommentId, setReplyToCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | number | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [editCommentImage, setEditCommentImage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const commentFileRef = useRef<HTMLInputElement>(null);
  const commentInputRef = useRef<HTMLInputElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const writeScrollRef = useRef<HTMLDivElement>(null);
  const writeTitleRef = useRef<HTMLInputElement>(null);
  const writeContentRef = useRef<HTMLTextAreaElement>(null);
  const writeFooterRef = useRef<HTMLDivElement>(null);
  const writeBaselineInnerHeightRef = useRef(0);
  const [writeKeyboardInset, setWriteKeyboardInset] = useState(0);
  const lastDetailScrollPostIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (viewMode !== 'write') {
      writeBaselineInnerHeightRef.current = 0;
      setWriteKeyboardInset(0);
      return;
    }

    writeBaselineInnerHeightRef.current = window.innerHeight;

    const syncKeyboardInset = () => {
      const active = document.activeElement;
      const fieldFocused =
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement;
      if (!fieldFocused) {
        setWriteKeyboardInset(0);
        return;
      }

      let inset = 0;
      const vv = window.visualViewport;
      if (vv) {
        inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      }
      setWriteKeyboardInset(Math.min(inset, 320));
    };

    syncKeyboardInset();
    window.addEventListener('resize', syncKeyboardInset);
    window.addEventListener('focusin', syncKeyboardInset);
    window.addEventListener('focusout', syncKeyboardInset);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncKeyboardInset);
    vv?.addEventListener('scroll', syncKeyboardInset);

    return () => {
      window.removeEventListener('resize', syncKeyboardInset);
      window.removeEventListener('focusin', syncKeyboardInset);
      window.removeEventListener('focusout', syncKeyboardInset);
      vv?.removeEventListener('resize', syncKeyboardInset);
      vv?.removeEventListener('scroll', syncKeyboardInset);
      setWriteKeyboardInset(0);
    };
  }, [viewMode]);

  const scrollWriteFieldIntoView = useCallback((field: HTMLElement) => {
    const scrollRoot = writeScrollRef.current;
    const run = () => {
      const vv = window.visualViewport;
      const visibleTop = vv?.offsetTop ?? 0;
      const visibleBottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
      const footerH = writeFooterRef.current?.offsetHeight ?? 76;
      const topBarReserve = 56;
      const margin = 14;
      const targetBottom = visibleBottom - footerH - margin;
      const targetTop = visibleTop + topBarReserve + margin;

      if (scrollRoot) {
        const fieldRect = field.getBoundingClientRect();
        if (fieldRect.bottom > targetBottom) {
          scrollRoot.scrollTop += fieldRect.bottom - targetBottom;
        }
        if (fieldRect.top < targetTop) {
          scrollRoot.scrollTop -= targetTop - fieldRect.top;
        }
        return;
      }

      try {
        field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {
        /* no-op */
      }
    };

    [0, 80, 180, 360, 520].forEach((ms) => window.setTimeout(run, ms));
  }, []);

  const keepWriteFieldVisible = useCallback(
    (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      scrollWriteFieldIntoView(e.currentTarget);
    },
    [scrollWriteFieldIntoView],
  );

  useEffect(() => {
    if (viewMode !== 'write' || writeKeyboardInset <= 0) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement
    ) {
      scrollWriteFieldIntoView(active);
    }
  }, [viewMode, writeKeyboardInset, scrollWriteFieldIntoView]);

  // 글쓰기 FAB — 자유 드래그(이동) + 클릭 시 글 작성. 위치는 localStorage에 저장.
  const writeFabPosRef = useRef(loadWriteFabPosition());
  const [writeFabPos, setWriteFabPosState] = useState(() => ({ ...writeFabPosRef.current }));
  const writeFabDragRef = useRef<WriteFabDragRef | null>(null);

  const setWriteFabPos = useCallback((next: { left: number; bottom: number }) => {
    const c = clampWriteFabPosition(next.left, next.bottom);
    writeFabPosRef.current = c;
    setWriteFabPosState(c);
  }, []);

  useEffect(() => {
    const onResize = () => setWriteFabPos({ ...writeFabPosRef.current });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setWriteFabPos]);

  const persistWriteFabPos = useCallback(() => {
    const { left, bottom } = writeFabPosRef.current;
    try {
      localStorage.setItem(WRITE_FAB_LS_LEFT, String(Math.round(left)));
      localStorage.setItem(WRITE_FAB_LS_BOTTOM, String(Math.round(bottom)));
    } catch {
      /* ignore */
    }
  }, []);

  const onWriteFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    writeFabDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: writeFabPosRef.current.left,
      origBottom: writeFabPosRef.current.bottom,
      dragged: false,
    };
  };

  const onWriteFabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = writeFabDragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.dragged && Math.hypot(dx, dy) < WRITE_FAB_DRAG_THRESHOLD_PX) return;
    d.dragged = true;
    setWriteFabPos({ left: d.origLeft + dx, bottom: d.origBottom - dy });
  };

  const onWriteFabPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = writeFabDragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    writeFabDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (d.dragged) {
      persistWriteFabPos();
    } else {
      setViewMode('write');
    }
  };

  const scrollListToTop = () => listScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

  useEffect(() => {
    if (viewMode === 'list') {
      scrollListToTop();
      lastDetailScrollPostIdRef.current = null;
    } else if (viewMode === 'write') {
      writeScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'detail' || !selectedPost) return;
    const pid = String(selectedPost.id);
    if (lastDetailScrollPostIdRef.current === pid) return;
    lastDetailScrollPostIdRef.current = pid;
    detailScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [viewMode, selectedPost?.id]);

  const preserveDetailScroll = () => {
    const el = detailScrollRef.current;
    const top = el?.scrollTop ?? 0;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (detailScrollRef.current) detailScrollRef.current.scrollTop = top;
      });
    });
  };

  const focusCommentInput = () => {
    commentInputRef.current?.focus({ preventScroll: true });
  };

  const reloadPostsFromApi = useCallback(async (): Promise<boolean> => {
    if (!getApiBaseUrl()) {
      setApiLoadError('API 주소가 설정되지 않았습니다.');
      setUseRemoteApi(false);
      return false;
    }
    try {
      const rows = await fetchCommunityPostsPublic();
      const mapped = rows.map((row) => mapServerPostToLocal(row, effectiveLoginId));
      setPosts(mapped);
      writeCommunityPostsCache(mapped);
      setUseRemoteApi(true);
      setApiLoadError(null);
      setSelectedPost((prev) => {
        if (!prev) return prev;
        const hit = mapped.find((p) => String(p.id) === String(prev.id));
        return hit ?? prev;
      });
      return true;
    } catch (e) {
      setApiLoadError(e instanceof Error ? e.message : '서버에서 글 목록을 불러오지 못했습니다.');
      setUseRemoteApi(false);
      return false;
    }
  }, [effectiveLoginId]);

  /** 목록·상세 — SSE·가시성·로컬 작성 이벤트만 (주기 폴링 없음) */
  useEffect(() => {
    if (!useRemoteApi) return;
    const refreshVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void reloadPostsFromApi();
    };
    refreshVisible();
    const onVis = () => refreshVisible();
    document.addEventListener('visibilitychange', onVis);
    const unsubGate = subscribeEventDrivenGate((live) => {
      if (live) refreshVisible();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      unsubGate();
    };
  }, [useRemoteApi, reloadPostsFromApi]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const hadCache = posts.length > 0;
      if (!hadCache) setListLoading(true);
      const ok = await reloadPostsFromApi();
      if (cancelled) return;
      if (!ok && !hadCache) {
        setPosts(SAMPLE_POSTS);
      }
      setListLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [effectiveLoginId, auth.isAuthenticated, reloadPostsFromApi]);

  useEffect(() => {
    const onHwBack = (e: Event) => {
      if (showMenu) {
        toggleMenu(false);
        e.preventDefault();
        return;
      }
      if (viewMode === 'write') {
        setViewMode('list');
        e.preventDefault();
        return;
      }
      if (viewMode === 'detail') {
        setViewMode('list');
        setSelectedPost(null);
        e.preventDefault();
      }
    };
    window.addEventListener('ilkkun-android-back', onHwBack);
    return () => window.removeEventListener('ilkkun-android-back', onHwBack);
  }, [showMenu, viewMode, toggleMenu]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterCategory, searchQuery]);

  const categoryFiltered =
    filterCategory === '전체' ? posts : posts.filter((p) => p.category === filterCategory);

  const q = searchQuery.trim().toLowerCase();
  const filteredPosts =
    q === ''
      ? categoryFiltered
      : categoryFiltered.filter(
          (p) =>
            p.title.toLowerCase().includes(q) || p.author.toLowerCase().includes(q),
        );

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedPosts = filteredPosts.slice((safePage - 1) * POSTS_PER_PAGE, safePage * POSTS_PER_PAGE);

  const openPost = (post: CommunityPost) => {
    const updated = posts.map((p) =>
      String(p.id) === String(post.id) ? { ...p, views: p.views + 1 } : p,
    );
    setPosts(updated);
    setSelectedPost(updated.find((p) => String(p.id) === String(post.id))!);
    setViewMode('detail');
    if (canUseCommunityApi()) {
      void recordCommunityPostViewRemote(String(post.id))
        .then((serverPost) => {
          const mapped = mapServerPostToLocal(serverPost, effectiveLoginId);
          setPosts((prev) => prev.map((p) => (String(p.id) === String(mapped.id) ? mapped : p)));
          setSelectedPost((sel) => (sel && String(sel.id) === String(mapped.id) ? mapped : sel));
        })
        .catch(() => {});
    }
  };

  const handleWriteSubmit = async () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    setIsSubmitting(true);
    try {
      if (editingPostId != null) {
        if (canUseCommunityApi()) {
          await updateCommunityPostRemote(String(editingPostId), {
            category: newCategory,
            title: newTitle.trim(),
            content: newContent.trim(),
            image: newImage,
          });
          await reloadPostsFromApi();
        } else {
          setPosts((prev) =>
            prev.map((p) =>
              String(p.id) === String(editingPostId)
                ? { ...p, category: newCategory, title: newTitle.trim(), content: newContent.trim(), image: newImage }
                : p,
            ),
          );
        }
        setEditingPostId(null);
      } else {
        if (canUseCommunityApi()) {
          const prof = effectiveLoginId ? loadMemberProfile(effectiveLoginId) : null;
          const authorAvatar = prof?.images?.profile ?? null;
          const authorMemberNo =
            prof?.memberNo != null && String(prof.memberNo).trim() ? String(prof.memberNo).trim() : undefined;
          await createCommunityPostRemote({
            category: newCategory,
            title: newTitle.trim(),
            content: newContent.trim(),
            image: newImage,
            authorAvatar,
            authorDisplayName: displayLoginName,
            ...(authorMemberNo ? { authorMemberNo } : {}),
          });
          await reloadPostsFromApi();
        } else {
          const prof = userLoginId ? loadMemberProfile(userLoginId) : null;
          const post: CommunityPost = {
            id: nextPostId++,
            author: userName,
            authorAvatar: prof?.images?.profile ?? null,
            category: newCategory,
            title: newTitle.trim(),
            content: newContent.trim(),
            image: newImage,
            createdAt: new Date(),
            likes: 0,
            liked: false,
            views: 0,
            reportCount: 0,
            comments: [],
          };
          setPosts((prev) => [post, ...prev]);
        }
      }
      setNewTitle('');
      setNewContent('');
      setNewImage(null);
      setNewCategory('자유게시판');
      setShowWriteEmoji(false);
      setViewMode('list');
    } catch (e) {
      window.alert(e instanceof Error ? e.message : '등록에 실패했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    writeContentRef.current?.blur();
    writeTitleRef.current?.blur();
    setWriteKeyboardInset(0);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      window.alert('이미지 파일만 첨부할 수 있습니다.');
      return;
    }
    setImageUploading(true);
    try {
      const url = await compressImage(file, {
        maxWidth: 1280,
        maxHeight: 1280,
        quality: 0.82,
        aspect16x9: false,
      });
      setNewImage(url);
      requestAnimationFrame(() => {
        writeScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      });
    } catch {
      window.alert('사진을 불러오지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setImageUploading(false);
    }
  };

  const handleCommentImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) setCommentImage(ev.target.result as string);
    };
    reader.readAsDataURL(file);
    if (commentFileRef.current) commentFileRef.current.value = '';
  };

  const handleToggleLike = (postId: string | number) => {
    if (!canUseCommunityApi()) {
      setPosts((prev) =>
        prev.map((p) =>
          String(p.id) === String(postId)
            ? { ...p, liked: !p.liked, likes: p.liked ? p.likes - 1 : p.likes + 1 }
            : p,
        ),
      );
      if (selectedPost && String(selectedPost.id) === String(postId)) {
        setSelectedPost((prev) =>
          prev
            ? {
                ...prev,
                liked: !prev.liked,
                likes: prev.liked ? prev.likes - 1 : prev.likes + 1,
              }
            : prev,
        );
      }
      return;
    }

    const token = getStoredAccessToken();
    if (!token) {
      window.alert(
        auth.isAuthenticated
          ? '인증 토큰이 없습니다. 다시 로그인한 뒤 좋아요를 눌러 주세요.'
          : '좋아요는 로그인 후 이용할 수 있습니다.',
      );
      return;
    }

    const cur = posts.find((p) => String(p.id) === String(postId));
    if (!cur) return;
    const wasLiked = cur.liked;
    const prevLikes = cur.likes;
    const nextLiked = !wasLiked;
    const nextLikes = nextLiked ? prevLikes + 1 : Math.max(0, prevLikes - 1);
    const optimistic = (p: CommunityPost) =>
      String(p.id) === String(postId) ? { ...p, liked: nextLiked, likes: nextLikes } : p;
    setPosts((prev) => prev.map(optimistic));
    setSelectedPost((sel) => (sel && String(sel.id) === String(postId) ? optimistic(sel) : sel));

    void setCommunityPostLikeRemote(String(postId), nextLiked)
      .then((serverPost) => {
        const mapped = mapServerPostToLocal(serverPost, effectiveLoginId);
        setPosts((prev) => prev.map((p) => (String(p.id) === String(mapped.id) ? mapped : p)));
        setSelectedPost((sel) => (sel && String(sel.id) === String(mapped.id) ? mapped : sel));
      })
      .catch((e) => {
        const revert = (p: CommunityPost) =>
          String(p.id) === String(postId) ? { ...p, liked: wasLiked, likes: prevLikes } : p;
        setPosts((prev) => prev.map(revert));
        setSelectedPost((sel) => (sel && String(sel.id) === String(postId) ? revert(sel) : sel));
        window.alert(e instanceof Error ? e.message : '좋아요 반영에 실패했습니다.');
      });
  };

  const handleReportPost = () => {
    if (!selectedPost) return;
    showAppConfirm('부적절한 게시물로 신고하시겠습니까?\n접수된 내용은 관리자가 검토합니다.', {
      onYes: () => {
        void (async () => {
          try {
            if (canUseCommunityApi()) {
              const { post: updated, alreadyReported } = await reportCommunityPostRemote(
                String(selectedPost.id),
              );
              const mapped = mapServerPostToLocal(updated, effectiveLoginId);
              setPosts((prev) => prev.map((p) => (String(p.id) === String(mapped.id) ? mapped : p)));
              setSelectedPost(mapped);
              if (alreadyReported) {
                window.alert('이미 신고한 글입니다.');
                return;
              }
            } else {
              const pid = selectedPost.id;
              setPosts((prev) =>
                prev.map((p) =>
                  String(p.id) === String(pid) ? { ...p, reportCount: (p.reportCount ?? 0) + 1 } : p,
                ),
              );
              setSelectedPost((prev) =>
                prev && String(prev.id) === String(pid)
                  ? { ...prev, reportCount: (prev.reportCount ?? 0) + 1 }
                  : prev,
              );
            }
            window.alert('신고가 접수되었습니다.');
          } catch (e) {
            window.alert(e instanceof Error ? e.message : '신고 처리에 실패했습니다.');
          }
        })();
      },
    });
  };

  const handleAddComment = async () => {
    if ((!commentText.trim() && !commentImage) || !selectedPost) return;
    preserveDetailScroll();
    try {
      if (canUseCommunityApi()) {
        const prof = effectiveLoginId ? loadMemberProfile(effectiveLoginId) : null;
        const updatedServer = await addCommunityCommentRemote(String(selectedPost.id), {
          content: commentText.trim(),
          image: commentImage,
          authorAvatar: prof?.images?.profile ?? null,
          authorDisplayName: displayLoginName,
          ...(replyToCommentId ? { parentId: replyToCommentId } : {}),
        });
        const mapped = mapServerPostToLocal(updatedServer, effectiveLoginId);
        setPosts((prev) => prev.map((p) => (String(p.id) === String(mapped.id) ? mapped : p)));
        setSelectedPost(mapped);
        setUseRemoteApi(true);
      } else if (!getApiBaseUrl()) {
        const prof = userLoginId ? loadMemberProfile(userLoginId) : null;
        const comment: CommunityComment = {
          id: nextCommentId++,
          author: userName,
          authorAvatar: prof?.images?.profile ?? null,
          content: commentText.trim(),
          image: commentImage,
          ...(replyToCommentId ? { parentId: replyToCommentId } : {}),
          createdAt: new Date(),
        };
        const updatedPosts = posts.map((p) =>
          String(p.id) === String(selectedPost.id) ? { ...p, comments: [...p.comments, comment] } : p,
        );
        setPosts(updatedPosts);
        setSelectedPost(updatedPosts.find((p) => String(p.id) === String(selectedPost.id))!);
      } else {
        window.alert('로그인 후 댓글을 등록할 수 있습니다.');
        return;
      }
      setCommentText('');
      setCommentImage(null);
      setShowCommentEmoji(false);
      setReplyToCommentId(null);
      preserveDetailScroll();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : '댓글 등록에 실패했습니다.');
    }
  };

  const handleDeletePost = async (postId: string | number) => {
    try {
      if (!canUseCommunityApi()) {
        window.alert('로그인 후 서버(API)에 연결되어야 삭제할 수 있습니다.');
        return;
      }
      setDeleteSubmitting(true);
      await deleteCommunityPostRemote(String(postId));
      const refreshed = await reloadPostsFromApi();
      if (!refreshed) {
        setPosts((prev) => prev.filter((p) => String(p.id) !== String(postId)));
      }
      setViewMode('list');
      setSelectedPost(null);
      setDeleteConfirmPostId(null);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : '삭제에 실패했습니다.');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleDeleteComment = (commentId: string | number) => {
    if (!selectedPost || useRemoteApi) return;
    const updatedPosts = posts.map((p) =>
      String(p.id) === String(selectedPost.id)
        ? { ...p, comments: p.comments.filter((c) => String(c.id) !== String(commentId)) }
        : p,
    );
    setPosts(updatedPosts);
    setSelectedPost(updatedPosts.find((p) => String(p.id) === String(selectedPost.id))!);
  };

  const insertEmoji = (emoji: string, target: 'write' | 'comment') => {
    if (target === 'write') setNewContent(prev => prev + emoji);
    else setCommentText(prev => prev + emoji);
  };

  // ─── EMOJI PICKER ───
  const EmojiPicker = ({ onSelect, onClose }: { onSelect: (e: string) => void; onClose: () => void }) => (
    <div className="rounded-2xl border border-slate-700 bg-slate-900 p-2.5 shadow-2xl shadow-black/40">
      <div className="grid grid-cols-10 gap-1">
        {EMOJI_LIST.map(emoji => (
          <button key={emoji} onClick={() => { onSelect(emoji); onClose(); }}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition-colors hover:bg-indigo-500/15 hover:text-indigo-300 active:scale-90"
          >{emoji}</button>
        ))}
      </div>
    </div>
  );

  const renderHeaderList = () => (
    <div className="shrink-0">
      <MobileAppTopBar
        pageTitle="커뮤니티"
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={() => toggleMenu(true)}
        stickyHeader={false}
        titleClassName={COMMUNITY_HEADER_THEME.title}
        {...MOBILE_MENU_TOPBAR_PROPS}
      />
      <CommunitySingleTitleBar
        title="커뮤니티"
        icon={Users}
        accent={COMMUNITY_TITLE_BAR_ACCENT}
        className={`community-title-bar-rounded ${MOBILE_CONTENT_HORIZONTAL_PAD} pb-1`}
      />
    </div>
  );

  const handleCommunitySubBack = () => {
    setViewMode('list');
    setSelectedPost(null);
    setShowWriteEmoji(false);
    setShowCommentEmoji(false);
    setEditingPostId(null);
    setNewTitle('');
    setNewContent('');
    setNewImage(null);
    setNewCategory('자유게시판');
  };

  const renderHeaderSubpage = (title: string) => (
    <div className="shrink-0">
      <MobileAppTopBar
        pageTitle="커뮤니티"
        displayLoginName={displayLoginName}
        setCurrentView={setCurrentView}
        onOpenMenu={() => toggleMenu(true)}
        stickyHeader={false}
        titleClassName={COMMUNITY_HEADER_THEME.title}
        {...MOBILE_MENU_TOPBAR_PROPS}
      />
      <CommunityDetailTitleBar
        title={title}
        onBack={handleCommunitySubBack}
        backAriaLabel="목록으로 돌아가기"
        accent={COMMUNITY_TITLE_BAR_ACCENT}
        className={`community-title-bar-rounded ${MOBILE_CONTENT_HORIZONTAL_PAD} pb-1`}
      />
    </div>
  );

  const renderHeader = () => {
    if (viewMode === 'write') {
      return renderHeaderSubpage(editingPostId != null ? '글 수정' : '글 작성');
    }
    return renderHeaderSubpage('게시글');
  };

  const paginationBtn =
    'flex h-9 min-w-[2.25rem] items-center justify-center rounded-full text-[11px] font-semibold transition-all';
  const paginationBtnOn = 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30';
  const paginationBtnOff = `border ${COMM.border} ${COMM.surface} text-slate-400 hover:bg-slate-800 hover:text-white`;
  const paginationBtnDisabled = 'cursor-default text-slate-300';

  const renderCategoryFilterBar = () => (
    <div
      className={`z-[55] w-full min-w-0 shrink-0 overflow-hidden border-b ${COMM.stripBorder} ${COMM.strip} px-2 pb-2.5 pt-2.5 backdrop-blur-md`}
    >
      <HorizontalDragScroll
        ariaLabel="커뮤니티 분야"
        className="gap-1.5"
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
      >
        {COMMUNITY_CATEGORIES.map((cat) => (
          <CommunityCategoryChip
            key={cat}
            label={cat}
            active={filterCategory === cat}
            onSelect={setFilterCategory}
          />
        ))}
      </HorizontalDragScroll>
    </div>
  );

  const renderListView = () => (
    <div className="flex w-full min-w-0 flex-col">
      <div className="w-full min-w-0 pb-28">
        <PageUnderNoticeAdStrip pageAdSlotKey="community" fallbackToMainWhenEmpty />
        <div className={`community-list-strip ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
          <PageNoticeBanner
            pageTitle="커뮤니티"
            variant="community"
            className="community-notice-shell"
          />
        </div>

        {!useRemoteApi && apiLoadError ? (
          <div className="mx-2 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
            <span>서버(DB) 연결 실패 — 샘플 글만 표시 중입니다. 등록·삭제는 API 연결이 필요합니다.</span>
            <button
              type="button"
              onClick={() => void reloadPostsFromApi()}
              className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-slate-950"
            >
              다시 연결
            </button>
          </div>
        ) : null}

        <div className={`community-list-strip pb-1 pt-3 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
          <label className="sr-only" htmlFor="community-search">제목 또는 작성자 검색</label>
          <div className="community-search-shell relative w-full">
            <Search
              size={16}
              strokeWidth={1.75}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
              aria-hidden
            />
            <input
              id="community-search"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="제목 · 작성자 검색"
              className="h-11 w-full rounded-2xl border border-slate-500/80 bg-slate-900/60 pl-10 pr-10 text-[13px] text-white shadow-sm outline-none transition-all placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            {searchQuery.trim() !== '' && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-300"
                aria-label="검색어 지우기"
              >
                <X size={14} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        {listLoading ? (
          <div className="flex flex-col items-center justify-center px-4 py-24 text-center">
            <div className="mb-4 h-10 w-10 animate-spin rounded-full border-2 border-slate-700 border-t-indigo-500" />
            <p className="text-sm font-medium text-slate-400">커뮤니티 글을 불러오는 중입니다…</p>
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
            <div className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border ${COMM.border} ${COMM.surface} shadow-sm`}>
              {q !== '' ? (
                <Search size={26} className="text-slate-300" strokeWidth={1.25} />
              ) : (
                <MessageCircle size={26} className="text-slate-300" strokeWidth={1.25} />
              )}
            </div>
            {q !== '' && categoryFiltered.length > 0 ? (
              <>
                <p className="text-[15px] font-semibold tracking-tight text-slate-200">검색 결과가 없어요</p>
                <p className="mt-2 max-w-[min(88vw,260px)] text-[12px] leading-relaxed text-slate-400">
                  제목이나 작성자에 맞는 글이 없습니다. 다른 단어로 검색해 보세요.
                </p>
              </>
            ) : categoryFiltered.length === 0 && posts.length > 0 ? (
              <>
                <p className="text-[15px] font-semibold tracking-tight text-slate-200">이 분야에 글이 없어요</p>
                <p className="mt-2 max-w-[min(88vw,260px)] text-[12px] leading-relaxed text-slate-400">
                  다른 분야를 선택하거나 글을 작성해 보세요.
                </p>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold tracking-tight text-slate-200">아직 글이 없어요</p>
                <p className="mt-2 max-w-[min(88vw,240px)] text-[12px] leading-relaxed text-slate-400">
                  첫 이야기를 남겨보세요. 동료 일꾼들과 가볍게 소통할 수 있어요.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className={`community-list-stack w-full pt-3 pb-4 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
            {pagedPosts.map((post) => {
              const accent = getCategoryAccent(post.category);
              const contentPreview = String(post.content || '').trim().replace(/\s+/g, ' ');
              const commentCount = Array.isArray(post.comments) ? post.comments.length : 0;
              return (
                <article
                  key={post.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openPost(post)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openPost(post);
                    }
                  }}
                  className="community-list-card group w-full max-w-full cursor-pointer overflow-hidden rounded-xl border border-slate-500/55 bg-slate-900/70 shadow-md ring-1 ring-white/5 transition-all hover:border-slate-400/70 hover:shadow-lg hover:shadow-slate-900/40 active:scale-[0.99]"
                >
                  <div className="community-list-card-head w-full max-w-full">
                    <div className="community-list-title-block">
                      <h3 className="community-list-title">
                        <span className="community-list-title-text">{post.title || '제목 없음'}</span>
                      </h3>
                      {contentPreview || post.image ? (
                        <div className="community-list-preview-row">
                          {post.image ? (
                            <img
                              src={post.image}
                              alt=""
                              className="community-list-preview-thumb"
                              loading="lazy"
                            />
                          ) : null}
                          {contentPreview ? (
                            <p className="community-list-preview">{contentPreview}</p>
                          ) : post.image ? (
                            <p className="community-list-preview">사진 첨부됨</p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="community-list-card-meta mt-3 flex items-center justify-between gap-2 px-3 pb-3.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <CommunityRocketPhotoSlot variant="compact" src={post.authorAvatar} alt={post.author} />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${accent.chip}`}>
                              {post.category}
                            </span>
                            <span className="truncate text-[12px] font-semibold text-slate-200">{post.author}</span>
                          </div>
                          <span className="text-[10px] tabular-nums text-slate-400">
                            {formatDateTime(post.createdAt)}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-[11px] font-medium text-slate-300">
                        <span className="flex items-center gap-1 rounded-full bg-slate-800/80 px-2 py-1 border border-slate-600/50">
                          <Eye size={12} strokeWidth={2} className="text-slate-400" />
                          {post.views}
                        </span>
                        <span className="flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-1 border border-rose-500/40 text-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.2)]">
                          <Heart size={12} strokeWidth={2} className="fill-rose-500/50" />
                          {post.likes}
                        </span>
                        <span className="flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-1 border border-sky-500/40 text-sky-300 shadow-[0_0_8px_rgba(14,165,233,0.2)]">
                          <MessageCircle size={12} strokeWidth={2} className="fill-sky-500/30" />
                          {commentCount}
                        </span>
                      </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex w-full items-center justify-center gap-1.5 px-2 py-6">
            <button type="button" onClick={() => { setCurrentPage(1); scrollListToTop(); }} disabled={safePage === 1}
              className={`${paginationBtn} ${safePage === 1 ? paginationBtnDisabled : paginationBtnOff}`}>«</button>
            <button type="button" onClick={() => { setCurrentPage((p) => Math.max(1, p - 1)); scrollListToTop(); }} disabled={safePage === 1}
              className={`${paginationBtn} ${safePage === 1 ? paginationBtnDisabled : paginationBtnOff}`}>‹</button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => {
                if (totalPages <= 5) return true;
                if (p === 1 || p === totalPages) return true;
                return Math.abs(p - safePage) <= 1;
              })
              .reduce<(number | 'dots')[]>((acc, p, i, arr) => {
                if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push('dots');
                acc.push(p);
                return acc;
              }, [])
              .map((item, i) =>
                item === 'dots' ? (
                  <span key={`dots-${i}`} className="w-7 text-center text-[11px] text-slate-400">…</span>
                ) : (
                  <button type="button" key={item} onClick={() => { setCurrentPage(item as number); scrollListToTop(); }}
                    className={`${paginationBtn} ${safePage === item ? paginationBtnOn : paginationBtnOff}`}>{item}</button>
                ),
              )}
            <button type="button" onClick={() => { setCurrentPage((p) => Math.min(totalPages, p + 1)); scrollListToTop(); }} disabled={safePage === totalPages}
              className={`${paginationBtn} ${safePage === totalPages ? paginationBtnDisabled : paginationBtnOff}`}>›</button>
            <button type="button" onClick={() => { setCurrentPage(totalPages); scrollListToTop(); }} disabled={safePage === totalPages}
              className={`${paginationBtn} ${safePage === totalPages ? paginationBtnDisabled : paginationBtnOff}`}>»</button>
          </div>
        )}

        <button
          type="button"
          onPointerDown={onWriteFabPointerDown}
          onPointerMove={onWriteFabPointerMove}
          onPointerUp={onWriteFabPointerUp}
          onPointerCancel={onWriteFabPointerUp}
          style={{
            left: writeFabPos.left,
            bottom: writeFabPos.bottom,
            width: WRITE_FAB_SIZE,
            height: WRITE_FAB_SIZE,
            touchAction: 'none',
          }}
          className="group fixed z-50 flex items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-indigo-500 via-indigo-600 to-cyan-500 text-white shadow-[0_10px_28px_-8px_rgba(79,70,229,0.7)] ring-1 ring-white/10 transition-transform active:scale-95 hover:shadow-[0_12px_32px_-6px_rgba(79,70,229,0.85)]"
          aria-label="글 작성 (드래그하여 위치 이동)"
          title="글쓰기"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-br from-white/25 to-transparent opacity-60"
          />
          <Pencil size={22} strokeWidth={2} className="relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]" />
        </button>
      </div>
    </div>
  );

  const renderWriteView = () => {
    const canSubmit = Boolean(newTitle.trim() && newContent.trim() && !isSubmitting && !imageUploading);

    return (
      <>
        <div
          ref={writeScrollRef}
          className={`community-write-page min-h-0 w-full min-w-0 max-w-full flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain [-webkit-overflow-scrolling:touch] [touch-action:pan-y] ${COMM.page}`}
        >
          <div className={`community-write-body w-full max-w-full space-y-4 py-3 ${MOBILE_CONTENT_HORIZONTAL_PAD}`}>
            <section className="community-write-section">
              <p className="community-write-label">분야</p>
              <div className="flex w-full flex-wrap gap-2">
                {COMMUNITY_CATEGORIES.filter((c) => c !== '전체').map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setNewCategory(cat)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-all ${
                      newCategory === cat
                        ? 'border-violet-500/70 bg-violet-600/90 text-white shadow-md shadow-violet-500/25'
                        : 'border-slate-600/80 bg-slate-900/70 text-slate-300 hover:border-violet-500/40'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </section>

            <section className="community-write-section">
              <label className="community-write-label" htmlFor="community-write-title">
                제목
              </label>
              <input
                id="community-write-title"
                ref={writeTitleRef}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onFocus={keepWriteFieldVisible}
                placeholder="한 줄로 요약해 주세요"
                enterKeyHint="next"
                inputMode="text"
                className="community-write-title-field"
                maxLength={100}
              />
            </section>

            <section className="community-write-section">
              <label className="community-write-label" htmlFor="community-write-content">
                내용 · 첨부
              </label>
              <div
                className={`community-write-compose${newImage || imageUploading ? ' community-write-compose--has-attach' : ''}`}
              >
                {imageUploading ? (
                  <div className="community-write-compose-attach community-write-compose-attach--loading" aria-live="polite">
                    <div className="flex items-center gap-2 text-[12px] font-medium text-slate-400">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-violet-400" />
                      사진 불러오는 중…
                    </div>
                  </div>
                ) : null}
                {newImage && !imageUploading ? (
                  <div className="community-write-compose-attach">
                    <div className="community-write-attach-frame">
                      <img
                        src={newImage}
                        alt="첨부 미리보기"
                        className="community-write-attach-preview"
                      />
                      <button
                        type="button"
                        onClick={() => setNewImage(null)}
                        className="community-write-attach-remove"
                        aria-label="첨부 이미지 제거"
                      >
                        <X size={13} strokeWidth={2.25} />
                      </button>
                    </div>
                  </div>
                ) : null}
                <textarea
                  id="community-write-content"
                  ref={writeContentRef}
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  onFocus={keepWriteFieldVisible}
                  placeholder={
                    newImage
                      ? '사진과 함께 남길 내용을 입력해 주세요.'
                      : '경험·팁·질문을 편하게 남겨 주세요. (하단 📷 버튼으로 이미지 첨부)'
                  }
                  rows={4}
                  enterKeyHint="done"
                  inputMode="text"
                  className="community-write-compose-field"
                />
              </div>
            </section>
            <div
              className="community-write-scroll-spacer"
              aria-hidden
              style={writeKeyboardInset > 0 ? { height: writeKeyboardInset + 72 } : undefined}
            />
          </div>
        </div>

        <div
          ref={writeFooterRef}
          className={`community-write-footer ${MOBILE_CONTENT_HORIZONTAL_PAD}`}
        >
          {showWriteEmoji ? (
            <div className="community-write-footer-emoji">
              <EmojiPicker onSelect={(e) => insertEmoji(e, 'write')} onClose={() => setShowWriteEmoji(false)} />
            </div>
          ) : null}
          <div className="community-write-footer-row">
            <button
              type="button"
              onClick={() => setShowWriteEmoji(!showWriteEmoji)}
              className={`community-write-toolbar-btn ${showWriteEmoji ? 'community-write-toolbar-btn--active' : ''}`}
              title="이모티콘"
              aria-label="이모티콘"
            >
              <Smile size={18} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={imageUploading}
              className={`community-write-toolbar-btn ${newImage ? 'community-write-toolbar-btn--active' : ''}`}
              aria-label="사진 첨부"
              title="사진 첨부"
            >
              <ImagePlus size={18} strokeWidth={1.75} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePostImageUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => void handleWriteSubmit()}
              disabled={!canSubmit}
              className={`community-write-submit-btn ${
                canSubmit
                  ? 'bg-violet-600 text-white shadow-md shadow-violet-500/30'
                  : 'cursor-not-allowed border border-slate-700 bg-slate-900 text-slate-600'
              }`}
              aria-label={editingPostId != null ? '글 수정' : '글 등록'}
            >
              {isSubmitting ? (
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
              ) : (
                <>
                  <Send size={16} strokeWidth={1.75} />
                  {editingPostId != null ? '수정' : '등록'}
                </>
              )}
            </button>
          </div>
        </div>
      </>
    );
  };

  // ─── DETAIL VIEW ───
  const renderDetailView = () => {
    if (!selectedPost) return null;
    const isAuthor = isCommunityPostAuthor(selectedPost, effectiveLoginId, userName, displayLoginName);

    const dAccent = getCategoryAccent(selectedPost.category);
    const rootComments = selectedPost.comments.filter(
      (c) => !c.parentId || !selectedPost.comments.some((p) => String(p.id) === String(c.parentId)),
    );
    const repliesOf = (parentId: string | number) =>
      selectedPost.comments.filter((c) => String(c.parentId || '') === String(parentId));

    const handleDeleteComment = async (commentId: string | number) => {
      if (!window.confirm('댓글을 삭제하시겠습니까?')) return;
      if (!canUseCommunityApi()) {
        window.alert('로그인 후 서버(API)에 연결되어야 삭제할 수 있습니다.');
        return;
      }
      try {
        setIsSubmitting(true);
        await deleteCommunityCommentRemote(String(selectedPost.id), String(commentId));
        const updatedServer = await fetchCommunityPostRemote(String(selectedPost.id));
        const mapped = mapServerPostToLocal(updatedServer, effectiveLoginId);
        setSelectedPost(mapped);
        setUseRemoteApi(true);
      } catch (e) {
        window.alert(e instanceof Error ? e.message : '댓글 삭제에 실패했습니다.');
      } finally {
        setIsSubmitting(false);
      }
    };

    const handleUpdateComment = async (commentId: string | number) => {
      if (!editCommentText.trim() && !editCommentImage) {
        window.alert('내용을 입력하세요.');
        return;
      }
      if (!canUseCommunityApi()) {
        window.alert('로그인 후 서버(API)에 연결되어야 수정할 수 있습니다.');
        return;
      }
      try {
        setIsSubmitting(true);
        await updateCommunityCommentRemote(String(selectedPost.id), String(commentId), {
          content: editCommentText.trim(),
          image: editCommentImage,
        });
        const updatedServer = await fetchCommunityPostRemote(String(selectedPost.id));
        const mapped = mapServerPostToLocal(updatedServer, effectiveLoginId);
        setSelectedPost(mapped);
        setUseRemoteApi(true);
        setEditingCommentId(null);
        setEditCommentText('');
        setEditCommentImage(null);
      } catch (e) {
        window.alert(e instanceof Error ? e.message : '댓글 수정에 실패했습니다.');
      } finally {
        setIsSubmitting(false);
      }
    };

    const renderCommentBlock = (comment: CommunityComment, depth: number) => {
      const isReply = depth > 0;
      const commentIsAuthor =
        String(comment.authorLoginId || '').trim().toLowerCase() === effectiveLoginId.toLowerCase() ||
        String(comment.author || '').trim() === userName.trim() ||
        String(comment.author || '').trim() === displayLoginName.trim();
      const isEditing = editingCommentId != null && String(editingCommentId) === String(comment.id);
      return (
        <div
          key={comment.id}
          className={`flex w-full gap-3 rounded-2xl border px-3 py-3 shadow-sm ${
            isReply
              ? 'border-indigo-500/30 bg-indigo-500/10'
              : `${COMM.border} ${COMM.surface}`
          }`}
          style={isReply ? { marginLeft: `${Math.min(depth, 4) * 12}px` } : undefined}
        >
          {isReply ? (
            <div className="mt-1 w-0.5 shrink-0 self-stretch rounded-full bg-indigo-500/40" aria-hidden />
          ) : null}
          <CommunityRocketPhotoSlot variant="compact" src={comment.authorAvatar} alt={comment.author} />
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-bold text-slate-200">{comment.author}</span>
              {isReply ? (
                <span className="rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-300">
                  답글
                </span>
              ) : null}
              <span className="text-[10px] tabular-nums text-slate-500">{formatDateTime(comment.createdAt)}</span>
            </div>
            {isEditing ? (
              <div className="space-y-2">
                <textarea
                  value={editCommentText}
                  onChange={(e) => setEditCommentText(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-[13px] leading-relaxed outline-none transition-all focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 ${COMM.border} ${COMM.surface} text-slate-200`}
                  rows={3}
                />
                {editCommentImage && (
                  <div className="relative w-full overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
                    <img src={editCommentImage} alt="" className="max-h-40 w-full object-contain" />
                    <button
                      type="button"
                      onClick={() => setEditCommentImage(null)}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/70 text-white hover:bg-rose-600"
                      aria-label="수정 이미지 제거"
                    >
                      <X size={12} strokeWidth={2} />
                    </button>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpdateComment(comment.id)}
                    disabled={isSubmitting}
                    className="rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
                  >
                    저장
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCommentId(null);
                      setEditCommentText('');
                      setEditCommentImage(null);
                    }}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition-colors hover:bg-slate-800"
                  >
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <>
                {comment.content ? (
                  <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-300">{comment.content}</p>
                ) : null}
                {comment.image ? (
                  <img
                    src={comment.image}
                    alt=""
                    className="mt-2 max-h-52 w-full rounded-xl border border-slate-700 object-contain bg-slate-900"
                  />
                ) : null}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReplyToCommentId(String(comment.id));
                      focusCommentInput();
                    }}
                    className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300"
                  >
                    답글 달기
                  </button>
                  {commentIsAuthor && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCommentId(comment.id);
                          setEditCommentText(comment.content || '');
                          setEditCommentImage(comment.image || null);
                        }}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-300"
                      >
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(comment.id)}
                        className="text-[11px] font-bold text-slate-500 hover:text-rose-400"
                      >
                        삭제
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      );
    };

    const renderCommentTree = (comment: CommunityComment, depth: number): React.ReactNode => (
      <div key={`tree-${comment.id}`} className="w-full space-y-2.5">
        {renderCommentBlock(comment, depth)}
        {repliesOf(comment.id).length > 0 ? (
          <div className="w-full space-y-2.5 border-l-2 border-indigo-200/80 pl-1">
            {repliesOf(comment.id).map((child) => renderCommentTree(child, depth + 1))}
          </div>
        ) : null}
      </div>
    );

    return (
      <div className={`community-detail-shell flex min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden ${COMM.page}`}>
        <div ref={detailScrollRef} className="community-detail-scroll min-h-0 w-full flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain [-webkit-overflow-scrolling:touch] [touch-action:pan-y]">
          <article className="community-detail-card mx-2 mt-3 overflow-hidden">
            <header className="community-detail-card-head">
              <span className={`inline-flex rounded-lg px-2.5 py-1 text-[10px] font-bold ${dAccent.chip}`}>
                {selectedPost.category}
              </span>
              <h1 className="community-detail-heading">{selectedPost.title || '제목 없음'}</h1>
              <time
                dateTime={selectedPost.createdAt.toISOString()}
                className="mt-2 block text-[11px] font-medium tabular-nums text-slate-500"
              >
                {formatDateTime(selectedPost.createdAt)}
              </time>
            </header>

            <div className="community-detail-author-row">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <CommunityRocketPhotoSlot src={selectedPost.authorAvatar} alt={selectedPost.author} />
                <div className="min-w-0">
                  <span className="block truncate text-[14px] font-bold text-white">{selectedPost.author}</span>
                  <span className="flex items-center gap-1 text-[10px] font-semibold tabular-nums text-cyan-400/90">
                    <Eye size={10} strokeWidth={1.6} />
                    조회 {selectedPost.views}
                  </span>
                </div>
              </div>
              {isAuthor && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNewTitle(selectedPost.title);
                      setNewContent(selectedPost.content);
                      setNewCategory(selectedPost.category);
                      setNewImage(selectedPost.image || null);
                      setEditingPostId(selectedPost.id);
                      setViewMode('write');
                    }}
                    className="community-detail-icon-btn"
                    aria-label="수정"
                  >
                    <Pencil size={16} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmPostId(selectedPost.id)}
                    className="community-detail-icon-btn community-detail-icon-btn--danger"
                    aria-label="삭제"
                  >
                    <Trash2 size={16} strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>

            <div className="community-detail-body px-4 py-5 text-[15px] leading-[1.85] text-slate-200">
              {selectedPost.image ? (
                <figure className="community-detail-figure community-detail-figure--in-body">
                  <img
                    src={selectedPost.image}
                    alt="첨부 이미지"
                    className="community-detail-image"
                  />
                </figure>
              ) : null}
              {selectedPost.content}
            </div>

            <div className="community-detail-actions">
              <button
                type="button"
                onClick={() => handleToggleLike(selectedPost.id)}
                className={`community-detail-action-btn ${
                  selectedPost.liked ? 'community-detail-action-btn--liked' : ''
                }`}
              >
                <Heart size={15} strokeWidth={1.75} className={selectedPost.liked ? 'fill-rose-500' : ''} />
                좋아요{selectedPost.likes > 0 ? ` ${selectedPost.likes}` : ''}
              </button>
              <button
                type="button"
                onClick={focusCommentInput}
                className="community-detail-action-btn community-detail-action-btn--comment"
              >
                <MessageCircle size={15} strokeWidth={1.75} />
                댓글{selectedPost.comments.length > 0 ? ` ${selectedPost.comments.length}` : ''}
              </button>
              {isAuthor ? (
                <span className="community-detail-action-btn community-detail-action-btn--muted">
                  <Flag size={15} strokeWidth={1.75} className="text-amber-400" />
                  신고 {selectedPost.reportCount}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleReportPost()}
                  className="community-detail-action-btn community-detail-action-btn--muted"
                >
                  <Flag size={15} strokeWidth={1.75} className="text-amber-400" />
                  신고 ({selectedPost.reportCount})
                </button>
              )}
            </div>
          </article>

          <section className="community-detail-comments mx-2 mt-4 pb-10">
            <div className="mb-3 flex w-full items-center justify-between px-1">
              <h3 className="text-[14px] font-bold text-slate-200">
                댓글{' '}
                <span className="tabular-nums text-violet-300">{selectedPost.comments.length}</span>
              </h3>
            </div>
            {selectedPost.comments.length === 0 ? (
              <div className="community-detail-comments-empty">
                첫 댓글을 남겨 보세요
              </div>
            ) : (
              <div className="w-full space-y-3">
                {rootComments.map((c) => renderCommentTree(c, 0))}
              </div>
            )}
          </section>
        </div>

        <div className={`w-full min-w-0 max-w-full shrink-0 border-t ${COMM.stripBorder} ${COMM.strip} shadow-[0_-8px_24px_-8px_rgba(15,23,42,0.14)]`}>
          {replyToCommentId ? (
            <div className="flex w-full items-center justify-between gap-2 border-b border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[11px] font-semibold text-indigo-300">
              <span>답글 작성 중</span>
              <button
                type="button"
                onClick={() => setReplyToCommentId(null)}
                className="rounded-lg px-2 py-0.5 font-bold text-indigo-300 hover:bg-indigo-500/15"
              >
                취소
              </button>
            </div>
          ) : null}
          {showCommentEmoji && (
            <div className="w-full px-2 pt-2">
              <EmojiPicker onSelect={(e) => insertEmoji(e, 'comment')} onClose={() => setShowCommentEmoji(false)} />
            </div>
          )}
          {commentImage && (
            <div className="w-full px-2 pt-2">
              <div className="relative w-full overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
                <img src={commentImage} alt="" className="max-h-40 w-full object-contain" />
                <button
                  type="button"
                  onClick={() => setCommentImage(null)}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/70 text-white hover:bg-rose-600"
                  aria-label="댓글 첨부 이미지 제거"
                >
                  <X size={12} strokeWidth={2} />
                </button>
              </div>
            </div>
          )}
          <div className="box-border flex w-full min-w-0 items-center gap-2 overflow-hidden px-2 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setShowCommentEmoji(!showCommentEmoji)}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                showCommentEmoji
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
              }`}
            >
              <Smile size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => commentFileRef.current?.click()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-400 transition-all hover:border-indigo-500/40 hover:text-indigo-300"
              aria-label="댓글 사진 첨부"
              title="사진 첨부"
            >
              <ImagePlus size={16} strokeWidth={1.75} />
            </button>
            <input ref={commentFileRef} type="file" accept="image/*" onChange={handleCommentImageUpload} className="hidden" />
            <input
              ref={commentInputRef}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleAddComment();
                }
              }}
              placeholder={replyToCommentId ? '답글을 입력하세요' : '댓글을 입력하세요'}
              className="box-border min-h-[44px] min-w-0 max-w-full flex-1 rounded-2xl border border-slate-700 bg-slate-900 px-4 text-[14px] text-white outline-none placeholder:text-slate-500 focus:border-indigo-500 focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="button"
              onClick={() => void handleAddComment()}
              disabled={!commentText.trim() && !commentImage}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all ${
                commentText.trim() || commentImage
                  ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/30'
                  : 'border border-slate-700 bg-slate-900 text-slate-600'
              }`}
            >
              <Send size={15} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <CalmLuxuryLayout
      className={`flex h-full min-h-0 flex-1 flex-col ${COMM.page} !text-slate-100 mil-community-page`}
    >
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">

      {viewMode === 'list' ? (
        <>
          {renderHeaderList()}
          {renderCategoryFilterBar()}
          <div
            ref={listScrollRef}
            className={`min-h-0 flex-1 w-full max-w-full overflow-y-auto overflow-x-hidden scrollbar-hide [-webkit-overflow-scrolling:touch] [touch-action:pan-y] ${COMM.page}`}
          >
            {renderListView()}
          </div>
        </>
      ) : (
        <div className={`community-detail-shell flex min-h-0 flex-1 flex-col overflow-hidden ${viewMode === 'write' ? 'community-write-shell' : viewMode === 'detail' ? 'community-detail-page' : ''}`}>
          {renderHeader()}
          {viewMode === 'write' && renderWriteView()}
          {viewMode === 'detail' && renderDetailView()}
        </div>
      )}

      <CommunityDeleteConfirmModal
        open={deleteConfirmPostId != null}
        submitting={deleteSubmitting}
        onCancel={() => {
          if (!deleteSubmitting) setDeleteConfirmPostId(null);
        }}
        onConfirm={() => {
          if (deleteConfirmPostId == null || deleteSubmitting) return;
          void handleDeletePost(deleteConfirmPostId);
        }}
      />
      </div>

    </CalmLuxuryLayout>
  );
};

export default CommunityView;

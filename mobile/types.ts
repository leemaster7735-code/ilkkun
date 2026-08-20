
export enum UserRole {
  WORKER = 'WORKER',
  EMPLOYER = 'EMPLOYER',
  ADMIN = 'ADMIN'
}

/** 최고관리자(leemaster4879): 모든 기능 제한 없이 사용 가능 */
export function isSuperAdmin(userRole: UserRole | null, userName: string): boolean {
  return userRole === UserRole.ADMIN && userName === '최고관리자님';
}

export enum AdminGrade {
  A = 'A', // Super Admin (All Permissions)
  B = 'B', // Manager (Limited Edit, No Delete)
  C = 'C'  // Viewer (Read Only)
}

export enum AppView {
  MOBILE_SPLASH = 'MOBILE_SPLASH',
  MOBILE_LOGIN = 'MOBILE_LOGIN',
  MOBILE_ROLE_SELECT = 'MOBILE_ROLE_SELECT',
  MOBILE_SIGNUP = 'MOBILE_SIGNUP',
  /** APK 설치·로그인 직후 1회 — 알림·위치·마이크·카메라 권한 안내 */
  MOBILE_PERMISSION_SETUP = 'MOBILE_PERMISSION_SETUP',
  MOBILE_DASHBOARD = 'MOBILE_DASHBOARD',
  MOBILE_JOB_POSTING = 'MOBILE_JOB_POSTING',
  MOBILE_NOTICE = 'MOBILE_NOTICE',
  MOBILE_MY_INFO = 'MOBILE_MY_INFO',
  MOBILE_EDIT_PROFILE = 'MOBILE_EDIT_PROFILE',
  MOBILE_PAYMENT = 'MOBILE_PAYMENT',
  MOBILE_SETTINGS = 'MOBILE_SETTINGS', // Added Settings View
  MOBILE_JOB_HISTORY = 'MOBILE_JOB_HISTORY',
  MOBILE_COMMUNITY = 'MOBILE_COMMUNITY',
  /** 부동산·폐업제품·상점임대 1:1 채팅 */
  MOBILE_TRADE_CHAT = 'MOBILE_TRADE_CHAT',
  /** 맛대맛 배달주문(샘플 UI — 추후 외부 서버 연동 시 제거·교체 가능) */
  MOBILE_MATDAEMAT = 'MOBILE_MATDAEMAT',
  ADMIN_DASHBOARD = 'ADMIN_DASHBOARD',
  ADMIN_MONITOR = 'ADMIN_MONITOR' // 실시간관제 (상점/개인회원 위치 지도)
}

export interface UserProfile {
  name: string;
  phone: string;
  role: UserRole;
  category?: string;
  introduction?: string;
}

export interface MatchStats {
  totalUsers: number;
  activeJobs: number;
  matchesToday: number;
  pendingReviews: number;
}

// Data structure for users signed up via Mobile App
export interface UserRegistrationData {
  id: string; // Login ID
  memberNo?: string; // 회원번호 (라이더 번호 / 기업 번호)
  name: string;
  /** 기업회원 상호 */
  tradeName?: string;
  phone: string;
  /** 가입 시 선택 통신사(SKT/KT/…) */
  phoneCarrier?: string;
  /** 휴대폰 OTP 검증 완료 여부(서버 저장·검수 참고) */
  phoneVerified?: boolean;
  role: string; // 'Worker' or 'Employer'
  address: string;
  date: string;
  status: 'Active' | 'Pending' | 'Hold' | 'Rejected' | 'Withdrawn';
  color: string; // for UI badge color
  introduction?: string; // Self introduction
  rejectReason?: string; // Reason for holding/rejecting
  emailLocal?: string;
  emailDomain?: string;
  registrationNumberFront?: string;
  registrationNumberBack?: string;
  age?: string;
  jobCategory?: string;
  isForeigner?: boolean;
  addressMain?: string;
  detailAddress?: string;
  /** 가입 시 주소검색(다음 우편번호) 시·도·시군구 — 지역별 가입자 통계용 */
  signupSido?: string;
  signupSigungu?: string;
  /** 기업 회원 사업장 주소 기준 */
  signupBusinessSido?: string;
  signupBusinessSigungu?: string;
  certificate1?: string;
  certificate2?: string;
  /**
   * Optional geocoded coordinates for the user's address.
   * Filled automatically when an address is selected (geocoder).
   */
  geo?: {
    lat: number;
    lng: number;
    source?: 'naver' | 'manual';
  };
  images?: {
    profile?: string;      // 증명사진
    license?: string;      // 운전면허증
    alien?: string;        // 외국인등록증
    certificate?: string;  // 자격증
    businessReg?: string;  // 사업자등록증
    storePhoto?: string;   // 매장 사진
  };
  /** 기업회원 사업자 정보 (가입 시) */
  business?: {
    number: string;
    name: string;
    address: string;
    phone: string;
  };
  /** 가입 신청 시 모바일 결제 포인트 잔액(원) — PC 신규회원관리 연동 */
  pointBalanceWon?: number;
}

// Banner Interface for Ads
export type BannerImageObjectPosition = 'center' | 'top' | 'bottom' | 'bottom-right';

export interface Banner {
    id: number;
    image: string;
    title: string;
    subtitle: string;
    linkUrl: string;
    startDate: string;
    endDate: string;
    cost: string;
    position: 'top' | 'bottom';
    order?: number; // Display order
    /** 배너별 광고 기간(일) — 관리자 입력·표시용, 노출은 startDate~endDate 기준 */
    adPeriodDays?: number;
    /** object-cover 시 초점(하단 문구 보존 등). 미설정이면 center */
    imageObjectPosition?: BannerImageObjectPosition;
    /** 체크 시 배너 클릭 시 외부링크 대신 광고문의 팝업을 연다. */
    enableInquiryForm?: boolean;
}

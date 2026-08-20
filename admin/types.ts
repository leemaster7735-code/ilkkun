
export enum UserRole {
  WORKER = 'WORKER',
  EMPLOYER = 'EMPLOYER',
  ADMIN = 'ADMIN'
}

export enum AdminGrade {
  /** 전 기능·전 메뉴 (조회·등록·수정·삭제 포함) */
  A = 'A',
  /** 조회·등록·수정 가능. 모든 화면에서 삭제 불가 */
  B = 'B',
  /** 조회만 가능. 관리자 등록·삭제 등 쓰기 불가 */
  C = 'C',
}

export enum AppView {
  MOBILE_SPLASH = 'MOBILE_SPLASH',
  MOBILE_LOGIN = 'MOBILE_LOGIN',
  MOBILE_ROLE_SELECT = 'MOBILE_ROLE_SELECT',
  MOBILE_SIGNUP = 'MOBILE_SIGNUP',
  MOBILE_DASHBOARD = 'MOBILE_DASHBOARD',
  MOBILE_JOB_POSTING = 'MOBILE_JOB_POSTING',
  MOBILE_NOTICE = 'MOBILE_NOTICE',
  MOBILE_MY_INFO = 'MOBILE_MY_INFO',
  MOBILE_EDIT_PROFILE = 'MOBILE_EDIT_PROFILE',
  MOBILE_PAYMENT = 'MOBILE_PAYMENT',
  MOBILE_SETTINGS = 'MOBILE_SETTINGS', // Added Settings View
  MOBILE_JOB_HISTORY = 'MOBILE_JOB_HISTORY',
  ADMIN_DASHBOARD = 'ADMIN_DASHBOARD'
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
  /** 모바일 Node `registration-pending` 건의 UUID — 승인/반려 API에 사용 */
  signupRequestId?: string;
  memberNo?: string; // 회원번호 (라이더 번호 / 기업 번호)
  name: string;
  /** 기업회원 상호명 (없으면 검색·표시는 name 사용) */
  tradeName?: string;
  phone: string;
  role: string; // 'Worker' or 'Employer'
  address: string;
  date: string;
  /** 관리자 승인 시각(ISO). 상단바 「금일 승인」 집계에 사용 — 서버가 내려주면 우선 */
  activatedAt?: string;
  status: 'Active' | 'Pending' | 'Hold' | 'Withdrawn';
  color: string; // for UI badge color
  introduction?: string; // Self introduction
  rejectReason?: string; // Reason for holding/rejecting
  /** 관리자 정지 시작일 (ISO 날짜 문자열) */
  suspendFrom?: string;
  /** 관리자 정지 종료 예정일 (ISO 날짜 문자열) */
  suspendUntil?: string;
  /** 관리자 강제 탈퇴 — 사유 */
  withdrawReason?: string;
  /** 관리자 강제 탈퇴 — 처리/예정 일자 (ISO 날짜 문자열) */
  withdrawnAt?: string;
  /**
   * Optional geocoded coordinates for the user's address.
   * Filled automatically when an address is selected (Kakao geocoder).
   */
  geo?: {
    lat: number;
    lng: number;
    source?: 'kakao' | 'manual' | 'naver';
  };
  images?: {
    profile?: string;      // 증명사진
    license?: string;      // 운전면허증
    alien?: string;        // 외국인등록증
    certificate?: string;  // 보건증·자격증 이미지(모바일 healthCert → certificate)
    businessReg?: string;  // 사업자등록증
    storePhoto?: string;   // 매장 사진
  };
  /** 모바일 가입 폼과 동일한 확장 필드 (서버/로컬에 있으면 표시·수정) */
  emailLocal?: string;
  emailDomain?: string;
  registrationNumberFront?: string;
  registrationNumberBack?: string;
  age?: string;
  jobCategory?: string;
  isForeigner?: boolean;
  /** 개인회원: 기본 주소(검색으로 선택한 도로명·지번) */
  addressMain?: string;
  detailAddress?: string;
  signupSido?: string;
  signupSigungu?: string;
  signupBusinessSido?: string;
  signupBusinessSigungu?: string;
  /** 자격증 명칭(텍스트) — 모바일 가입 폼 자격증 01/02 */
  certificate1?: string;
  certificate2?: string;
  business?: {
    number: string;
    name: string;
    address: string;
    phone: string;
  };
  businessAddressMain?: string;
  businessDetailAddress?: string;
  /** 앱 내 거래/이용 후기 평균 (0~5) */
  averageRating?: number;
  /** 후기 건수 */
  reviewCount?: number;
  /** 서버·가입신청 시점 포인트 잔액(원). 신규회원관리·전체회원 목록 표시용 */
  pointBalanceWon?: number;
}

// Banner Interface for Ads
export interface Banner {
    id: number;
    /** 관리자 전용 — YYYYMMDD-XXXXXXX (7자리 영문·숫자), 앱 노출 없음 */
    managementNo?: string;
    image: string;
    title: string;
    subtitle: string;
    linkUrl: string;
    startDate: string;
    endDate: string;
    cost: string;
    position: 'top' | 'bottom';
    order?: number; // Display order
    /** 배너별 광고 기간(일) — 관리자 표시·동기화 */
    adPeriodDays?: number;
    imageObjectPosition?: 'center' | 'top' | 'bottom' | 'bottom-right';
    /** 광고 담당자 성명 */
    adManagerName?: string;
    /** 유선 지역번호 (예: 02, 031) */
    adLandlineAreaCode?: string;
    /** 유선 나머지 번호(숫자만) */
    adLandlineNumber?: string;
    /** 휴대폰 — 저장은 숫자만, 표시 시 하이픈 */
    adManagerMobile?: string;
    /** 담당자 주소(수기) */
    adManagerAddress?: string;
    /** 담당자 이메일 */
    adManagerEmail?: string;
    /** 체크 시 배너 클릭 시 외부 링크 대신 광고문의 팝업을 노출 */
    enableInquiryForm?: boolean;
}

import { UserRegistrationData } from '../../types';

export interface MockUser extends Omit<Partial<UserRegistrationData>, 'status'> {
    status: string;
    category: string;
    loc: string;
    image: string;
    /** 평점 0~5 (실시간매칭 상세 등) */
    rating?: number;
    matchRole?: 'registrant' | 'applicant';
    initiatedBy?: 'self' | 'target';
    images?: {
        profile?: string;
        license?: string;
        alien?: string;
        certificate?: string;
        businessReg?: string;
        storePhoto?: string;
    };
    target?: MockUser;
    /** 완료 매칭 고용형태(데모 필터용) */
    employmentType?: '구인' | '구직' | '일당' | '아르바이트';
    /** 완료(미출근) 구분 — true면 미출근 전용 목록 */
    noShow?: boolean;
    /** API 실시간매칭 30분 창 만료 시각(ISO) */
    matchWindowExpiresAt?: string | null;
    /** 매칭내역(MH) 행 — 실시간매칭 HUD 동기 */
    isMatchHistory?: boolean;
    /** 구인 원글 실시간완료 이관 — `GET /api/admin/jobs/realtime-complete` */
    guinArchiveOrigin?: boolean;
    guinRealtimeCompleteOriginId?: string;
    matchHistoryId?: string;
    /** 평점 API 조회용 로그인 id */
    authorLoginId?: string;
    applicantLoginId?: string;
}

export interface ChartDataItem {
    name: string;
    users: number;
    matches: number;
}

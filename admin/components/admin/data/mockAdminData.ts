
import { MockUser, ChartDataItem } from '../types';
import { timeAgo } from '../utils/adminFormatters';

export const CHART_DATA: ChartDataItem[] = [
  { name: '09:00', users: 400, matches: 240 },
  { name: '11:00', users: 300, matches: 139 },
  { name: '13:00', users: 900, matches: 800 },
  { name: '15:00', users: 600, matches: 500 },
  { name: '17:00', users: 800, matches: 650 },
  { name: '19:00', users: 500, matches: 400 },
];

/**
 * 대시보드 월별 차트용 데모 (1월=인덱스 0 … 12월=11).
 * newMembers = 해당 월 순증(신규), sameDay = 그중 당일 강조 스택용(≤ newMembers).
 * 연초 누적은 YEAR_START_MEMBER_COUNT — 예: 4월 말 누적 ≈ YEAR_START + 1~4월 new 합.
 */
export const DASHBOARD_MEMBER_YEAR = new Date().getFullYear();
/** 1월 1일 0시 기준 가입자 수(데모). 443 + (125+134+156+142) = 1000 = 4월 말 누적 */
export const YEAR_START_MEMBER_COUNT = 443;

export const MONTHLY_NEW_MEMBER_DEMO: { newMembers: number; sameDay: number }[] = [
  { newMembers: 125, sameDay: 18 }, // 1월
  { newMembers: 134, sameDay: 14 },
  { newMembers: 156, sameDay: 22 },
  { newMembers: 142, sameDay: 19 },
  { newMembers: 118, sameDay: 16 }, // 5월 … (오늘이 5월 이후일 때만 표시)
  { newMembers: 131, sameDay: 20 },
  { newMembers: 127, sameDay: 17 },
  { newMembers: 139, sameDay: 21 },
  { newMembers: 122, sameDay: 15 },
  { newMembers: 148, sameDay: 24 },
  { newMembers: 136, sameDay: 18 },
  { newMembers: 112, sameDay: 14 }, // 12월
];

/** 시간대별 동시 접속자(데모, 오늘 기준) */
export const DASHBOARD_HOURLY_CONCURRENT: { name: string; concurrent: number }[] = [
  { name: '06', concurrent: 38 },
  { name: '08', concurrent: 124 },
  { name: '10', concurrent: 286 },
  { name: '12', concurrent: 412 },
  { name: '14', concurrent: 368 },
  { name: '16', concurrent: 298 },
  { name: '18', concurrent: 356 },
  { name: '20', concurrent: 244 },
  { name: '22', concurrent: 156 },
];

/** 저장소 사용 분할 GB (도넛 차트) */
export const DASHBOARD_STORAGE_SLICES: { name: string; value: number; fill: string }[] = [
  { name: '앱·정적', value: 86, fill: '#2dd4bf' },
  { name: 'DB·캐시', value: 52, fill: '#818cf8' },
  { name: '백업·로그', value: 34, fill: '#f472b6' },
  { name: '여유', value: 104, fill: '#3f4f5c' },
];

// Helper to generate random date within last 20 minutes
const randomTimeAgo = () => timeAgo(Math.floor(Math.random() * 20));

const MATCH_WINDOW_MS = 30 * 60 * 1000;
/** 매칭 샘플: 시작 시점부터 30분 카운트다운이 보이도록(2~23분 전에 매칭 시작) */
function liveMatchWindowForDemo(seed: number) {
  const offsetMin = 2 + (seed % 22);
  const start = Date.now() - offsetMin * 60 * 1000;
  return {
    date: new Date(start).toISOString(),
    matchWindowExpiresAt: new Date(start + MATCH_WINDOW_MS).toISOString(),
  };
}

function demoRating(seed: number): number {
  const v = 3.6 + (seed % 14) * 0.1;
  return Math.min(5, Math.round(v * 10) / 10);
}

// Valid image URLs for Mock Data
const SEEKER_IMAGES = [
    'https://randomuser.me/api/portraits/men/32.jpg',
    'https://randomuser.me/api/portraits/women/44.jpg',
    'https://randomuser.me/api/portraits/men/86.jpg',
    'https://randomuser.me/api/portraits/women/65.jpg',
    'https://randomuser.me/api/portraits/men/41.jpg'
];

const EMPLOYER_IMAGES = [
    'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&q=80&w=200', // Construction
    'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&q=80&w=200', // Building
    'https://images.unsplash.com/photo-1581578731117-104f8a3d46a8?auto=format&fit=crop&q=80&w=200', // Cleaning
    'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?auto=format&fit=crop&q=80&w=200', // Delivery
    'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?auto=format&fit=crop&q=80&w=200'  // Store
];

// Generate 20 Mock Seekers
export const MOCK_SEEKERS: MockUser[] = Array.from({ length: 20 }).map((_, i) => {
    const isMatching = i % 3 === 0; // Every 3rd user is in matching state
    const tw = isMatching ? liveMatchWindowForDemo(i) : { date: randomTimeAgo(), matchWindowExpiresAt: undefined as string | undefined };
    return {
        id: `w_${100 + i}`,
        name: `개인회원${i + 1}`,
        role: 'Worker',
        category: i % 4 === 0 ? '청소/가사' : (i % 3 === 0 ? '운송/배달' : '건설/현장'),
        loc: i % 2 === 0 ? '서울 강남구' : '경기 성남시',
        date: tw.date,
        matchWindowExpiresAt: tw.matchWindowExpiresAt,
        employmentType: '구직' as const,
        rating: demoRating(i),
        status: isMatching ? '매칭중' : '구직중',
        phone: `010-1234-${1000 + i}`,
        address: `서울시 강남구 역삼동 ${100 + i}`,
        introduction: `성실한 개인회원 ${i + 1}입니다.`,
        image: `https://i.pravatar.cc/300?img=${(i % 70) + 1}`, // Reliable Avatar
        target: isMatching ? {
            id: `e_matched_${i}`,
            name: `매칭기업${i}`,
            role: 'Employer',
            loc: '서울 강남구',
            category: '건설/현장',
            status: '매칭중',
            image: EMPLOYER_IMAGES[i % EMPLOYER_IMAGES.length],
            phone: '02-123-4567',
            address: '서울시 강남구 삼성동',
            introduction: '매칭된 기업입니다.',
            rating: demoRating(i + 11),
            images: { businessReg: 'https://via.placeholder.com/300x400?text=BizReg' }
        } : undefined
    };
});

// Generate 20 Mock Employers
export const MOCK_EMPLOYERS: MockUser[] = Array.from({ length: 20 }).map((_, i) => {
    const isMatching = i % 4 === 0; // Every 4th user is in matching state
    const tw = isMatching ? liveMatchWindowForDemo(i + 5) : { date: randomTimeAgo(), matchWindowExpiresAt: undefined as string | undefined };
    return {
        id: `e_${100 + i}`,
        name: `기업회원${i + 1}`,
        role: 'Employer',
        category: i % 3 === 0 ? '이사/화물' : (i % 2 === 0 ? '요식업' : '건설/현장'),
        loc: i % 2 === 0 ? '서울 마포구' : '서울 영등포구',
        date: tw.date,
        matchWindowExpiresAt: tw.matchWindowExpiresAt,
        employmentType: '구인' as const,
        rating: demoRating(i + 3),
        status: isMatching ? '매칭중' : '구인중',
        phone: `02-555-${1000 + i}`,
        address: `서울시 마포구 합정동 ${200 + i}`,
        introduction: `기업회원 ${i + 1}입니다. 성실한 분 구합니다.`,
        image: EMPLOYER_IMAGES[i % EMPLOYER_IMAGES.length],
        images: { businessReg: 'https://via.placeholder.com/300x400?text=BizReg' },
        target: isMatching ? {
            id: `w_matched_${i}`,
            name: `매칭일꾼${i}`,
            role: 'Worker',
            loc: '서울 마포구',
            category: '건설/현장',
            status: '매칭중',
            image: `https://i.pravatar.cc/300?img=${(i % 70) + 10}`,
            phone: '010-9876-5432',
            address: '서울시 마포구 망원동',
            introduction: '매칭된 일꾼입니다.',
            rating: demoRating(i + 19),
            images: { profile: 'https://via.placeholder.com/200' }
        } : undefined
    };
});

export const MOCK_MATCHES: MockUser[] = [
    {
        id: 'm_101', name: '삼성물산 협력사', role: 'Employer', category: '건설/현장', date: timeAgo(15), loc: '서울 강남구', status: '매칭완료', employmentType: '구인',
        phone: '02-555-1234', address: '서울 강남구 역삼동', introduction: '대기업 현장, 안전관리 철저.',
        image: EMPLOYER_IMAGES[0],
        matchRole: 'registrant',
        target: {
            id: 'w_101', name: '홍길동', role: 'Worker', category: '건설/현장', status: '매칭완료',
            image: SEEKER_IMAGES[0], phone: '010-1234-5678', address: '서울 관악구', introduction: '현장 경력 10년차.',
            loc: '서울 관악구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_102', name: '청담자이 입주청소', role: 'Employer', category: '청소', date: timeAgo(30), loc: '서울 강남구', status: '매칭완료', employmentType: '구직',
        phone: '010-9999-8888', address: '서울 강남구 청담동', introduction: '입주청소 2인 1조, 즉시 시작.',
        image: EMPLOYER_IMAGES[2],
        matchRole: 'registrant',
        target: {
            id: 'w_102', name: '김미영', role: 'Worker', category: '청소', status: '매칭완료',
            image: SEEKER_IMAGES[1], phone: '010-2222-3333', address: '서울 송파구', introduction: '청소 경력 3년, 꼼꼼합니다.',
            loc: '서울 송파구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_103', name: '쿠팡플렉스 파트너', role: 'Employer', category: '운송/배달', date: timeAgo(45), loc: '경기 성남시', status: '매칭완료', employmentType: '일당',
        phone: '031-777-1010', address: '경기 성남시 분당구', introduction: '오전/오후 선택, 건당 정산.',
        image: EMPLOYER_IMAGES[3],
        matchRole: 'registrant',
        target: {
            id: 'w_103', name: '최민수', role: 'Worker', category: '운송/배달', status: '매칭완료',
            image: SEEKER_IMAGES[2], phone: '010-4444-5555', address: '경기 성남시', introduction: '오토바이 보유, 즉시 투입 가능.',
            loc: '경기 성남시', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_104', name: '신축 오피스 준공 청소', role: 'Employer', category: '청소/가사', date: timeAgo(60), loc: '서울 영등포구', status: '매칭완료', employmentType: '아르바이트',
        phone: '02-234-9999', address: '서울 영등포구 문래동', introduction: '준공청소 경험자 우대.',
        image: EMPLOYER_IMAGES[2],
        matchRole: 'registrant',
        target: {
            id: 'w_104', name: '이영희', role: 'Worker', category: '청소/가사', status: '매칭완료',
            image: SEEKER_IMAGES[3], phone: '010-7777-1212', address: '서울 마포구', introduction: '준공청소 다수 경험.',
            loc: '서울 마포구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_105', name: '마포구 카페 주방보조', role: 'Employer', category: '요식업', date: timeAgo(75), loc: '서울 마포구', status: '매칭완료', employmentType: '구인',
        phone: '02-111-2222', address: '서울 마포구 서교동', introduction: '주말 포함, 주 5일 협의.',
        image: EMPLOYER_IMAGES[4],
        matchRole: 'registrant',
        target: {
            id: 'w_105', name: '한지민', role: 'Worker', category: '요식업', status: '매칭완료',
            image: SEEKER_IMAGES[4], phone: '010-8080-3030', address: '서울 강서구', introduction: '주방보조 경력 1년.',
            loc: '서울 강서구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_106', name: '여의도 사무실 이사', role: 'Employer', category: '이사/화물', date: timeAgo(95), loc: '서울 영등포구', status: '매칭완료', employmentType: '구직',
        phone: '02-700-7000', address: '서울 영등포구 여의도동', introduction: '야간 이사 가능자 우대.',
        image: EMPLOYER_IMAGES[1],
        matchRole: 'registrant',
        target: {
            id: 'w_106', name: '박철수', role: 'Worker', category: '이사/화물', status: '매칭완료',
            image: SEEKER_IMAGES[0], phone: '010-5555-6666', address: '경기 성남시', introduction: '1톤 탑차 운행.',
            loc: '경기 성남시', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_107', name: '아파트 시설관리', role: 'Employer', category: '건물관리', date: timeAgo(120), loc: '인천 부평구', status: '매칭완료', employmentType: '일당',
        phone: '032-333-7777', address: '인천 부평구 부평동', introduction: '시설/전기 기본, 교대근무.',
        image: EMPLOYER_IMAGES[0],
        matchRole: 'registrant',
        target: {
            id: 'w_107', name: '김태훈', role: 'Worker', category: '건물관리', status: '매칭완료',
            image: SEEKER_IMAGES[2], phone: '010-9090-1212', address: '인천 부평구', introduction: '시설관리 경력 5년.',
            loc: '인천 부평구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_108', name: '편의점 야간 근무', role: 'Employer', category: '매장/서비스', date: timeAgo(150), loc: '부산 해운대구', status: '매칭완료', employmentType: '아르바이트', noShow: true,
        phone: '051-222-3333', address: '부산 해운대구 우동', introduction: '야간 22~06, 주 4~5일.',
        image: EMPLOYER_IMAGES[4],
        matchRole: 'registrant',
        target: {
            id: 'w_108', name: '오세훈', role: 'Worker', category: '매장/서비스', status: '매칭완료',
            image: SEEKER_IMAGES[1], phone: '010-6767-7878', address: '부산 해운대구', introduction: '편의점 근무 경험 있음.',
            loc: '부산 해운대구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_109', name: '대구 물류센터 상하차', role: 'Employer', category: '물류/창고', date: timeAgo(180), loc: '대구 달서구', status: '매칭완료', employmentType: '구인', noShow: true,
        phone: '053-111-9090', address: '대구 달서구 성서동', introduction: '단기 가능, 일급 지급.',
        image: EMPLOYER_IMAGES[3],
        matchRole: 'registrant',
        target: {
            id: 'w_109', name: '정수빈', role: 'Worker', category: '물류/창고', status: '매칭완료',
            image: SEEKER_IMAGES[3], phone: '010-1212-3434', address: '대구 수성구', introduction: '체력 자신 있습니다.',
            loc: '대구 수성구', matchRole: 'applicant', initiatedBy: 'self'
        }
    },
    {
        id: 'm_110', name: '제주 관광지 단기 스태프', role: 'Employer', category: '행사/스태프', date: timeAgo(240), loc: '제주 제주시', status: '매칭완료', employmentType: '구직', noShow: true,
        phone: '064-777-8888', address: '제주 제주시 연동', introduction: '주말 포함 3일, 숙소 협의.',
        image: EMPLOYER_IMAGES[1],
        matchRole: 'registrant',
        target: {
            id: 'w_110', name: '이수정', role: 'Worker', category: '행사/스태프', status: '매칭완료',
            image: SEEKER_IMAGES[4], phone: '010-3333-4444', address: '제주 제주시', introduction: '행사 운영/안내 경험.',
            loc: '제주 제주시', matchRole: 'applicant', initiatedBy: 'self'
        }
    }
];


import { ERRAND_CATEGORY_CANONICAL } from '@ilkkun/errand-rules';
import { Hammer, Truck, Utensils, Store, Calculator, GraduationCap, Laptop, Briefcase } from 'lucide-react';

export const CARRIERS = [
  { value: 'SKT', label: 'SKT' },
  { value: 'KT', label: 'KT' },
  { value: 'LGU+', label: 'LG U+' },
  { value: 'SKT_MVNO', label: 'SKT 알뜰폰' },
  { value: 'KT_MVNO', label: 'KT 알뜰폰' },
  { value: 'LGU_MVNO', label: 'LG U+ 알뜰폰' },
];

export const EMAIL_DOMAINS = [
  { value: 'naver.com', label: 'naver.com' },
  { value: 'gmail.com', label: 'gmail.com' },
  { value: 'daum.net', label: 'daum.net' },
  { value: 'kakao.com', label: 'kakao.com' },
  { value: 'nate.com', label: 'nate.com' },
];

export const JOB_CATEGORIES = [
  { value: 'construction', label: '건설·현장', icon: Hammer },
  { value: 'delivery', label: '운송·배달', icon: Truck },
  { value: 'food', label: '요식업', icon: Utensils },
  { value: 'retail', label: '유통·판매', icon: Store },
  { value: 'office_acc', label: '사무·회계', icon: Calculator },
  { value: 'education', label: '교육·강사', icon: GraduationCap },
  { value: 'it_design', label: 'IT·디자인', icon: Laptop },
  { value: 'other', label: '기타', icon: Briefcase },
];

function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function localIsoAddDays(iso: string, days: number): string {
  const [y, mo, da] = iso.split('-').map(Number);
  const x = new Date(y, mo - 1, da);
  x.setDate(x.getDate() + days);
  const yy = x.getFullYear();
  const mm = String(x.getMonth() + 1).padStart(2, '0');
  const dd = String(x.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}
const _mockCommuteStart = localTodayIso();
const _mockCommuteEnd = localIsoAddDays(_mockCommuteStart, 14);
/** 등록폼 근무기간: ISO 하루 / 이틀 / 사흘 / 약 2개월(날짜 범위) — 임의 문구(하루·1개월~3개월 등) 대신 사용 */
const _mockWorkSameDay = `${_mockCommuteStart} ~ ${_mockCommuteStart}`;
const _mockWork2Days = `${_mockCommuteStart} ~ ${localIsoAddDays(_mockCommuteStart, 1)}`;
const _mockWork3Days = `${_mockCommuteStart} ~ ${localIsoAddDays(_mockCommuteStart, 2)}`;
const _mockWork2Months = `${_mockCommuteStart} ~ ${localIsoAddDays(_mockCommuteStart, 62)}`;

/**
 * [구인 공고 데이터]
 * High Resolution Images applied (w=800 -> w=1200, q=80)
 */
export const MOCK_JOB_POSTINGS = [
  { 
    id: 1, type: 'posting', category: '요식업', name: '스타벅스 강남R점', employmentType: '계약직', insurance: true, severance: true, 
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=85', 
    period: '6개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '07:00 ~ 13:00', holiday: '주 2회 휴무', address: '서울 강남구 역삼동 강남대로 123 1층', 
    payType: '월급', payAmount: '2,300,000', recruitCurrent: 1, recruitTotal: 3, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '활기찬 분위기에서 함께할 바리스타 모집합니다.'
  },
  { 
    id: 2, type: 'posting', category: '운송·배달', name: '쿠팡이츠 송파캠프', employmentType: '계약직', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?w=1200&auto=format&fit=crop&q=85',
    period: '상시모집', commuteNegotiable: true, workTime: '자율 근무', holiday: '협의', address: '서울 송파구 장지동 456-1 배달캠프 2층',
    payType: '건별', payAmount: '협의', recruitCurrent: 5, recruitTotal: 10, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: false, message: '오토바이 소지자 환영, 건당 수수료 업계 최고 대우.'
  },
  { 
    id: 3, type: 'posting', category: '건설·현장', name: '현대건설 힐스테이트', employmentType: '일당', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=1200&auto=format&fit=crop&q=85',
    period: '3개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '08:00 ~ 17:00', holiday: '일요일 휴무', address: '경기 성남시 분당구 서현동 789 현장사무실',
    payType: '일당', payAmount: '180,000', recruitCurrent: 2, recruitTotal: 5, nationality: '국적무',
    isMatching: true, status: '매칭중', isUrgent: true, message: '내장 목수 조공 구합니다. 초보 가능, 식사 제공.'
  },
  { 
    id: 4, type: 'posting', category: '유통·판매', name: 'GS25 홍대입구점', employmentType: '아르바이트', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=1200&auto=format&fit=crop&q=85',
    period: '3개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '22:00 ~ 06:00', holiday: '협의', address: '서울 마포구 서교동 369-12 지하1층',
    payType: '시급', payAmount: '11,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '야간 스태프 구합니다. 정리에 자신있는 분.'
  },
  { 
    id: 5, type: 'posting', category: '교육·강사', name: '대치동 수학학원', employmentType: '정규직', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=1200&auto=format&fit=crop&q=85',
    period: '6개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '14:00 ~ 22:00', holiday: '주말 근무', address: '서울 강남구 대치동 987-6 3층 학원',
    payType: '월급', payAmount: '4,000,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '중등부 전임 강사님 모십니다. 경력 필수.'
  },
  { 
    id: 6, type: 'posting', category: '사무·회계', name: '(주)미래컴퍼니', employmentType: '정규직', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&auto=format&fit=crop&q=85',
    period: '상시모집', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '09:00 ~ 18:00', holiday: '공휴일 휴무', address: '서울 영등포구 여의도동 36-3 10층',
    payType: '연봉', payAmount: '35,000,000', recruitCurrent: 1, recruitTotal: 2, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '총무팀 신입 사원 채용합니다. 엑셀 능숙자 우대.'
  },
  { 
    id: 7, type: 'posting', category: '기타', name: '쿠팡 풀필먼트', employmentType: '계약직', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=1200&auto=format&fit=crop&q=85',
    period: '3개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '09:00 ~ 18:00', holiday: '주 5일 근무', address: '경기 이천시 마장면 덕평리 123 물류센터',
    payType: '월급', payAmount: '2,800,000', recruitCurrent: 10, recruitTotal: 50, nationality: '국적무',
    isMatching: true, status: '매칭중', isUrgent: true, message: '물류센터 입출고 사원 대모집. 통근버스 운행.'
  },
  { 
    id: 8, type: 'posting', category: '요식업', name: '맛있는 파스타', employmentType: '임시직', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1556910103-1c02745a30bf?w=1200&auto=format&fit=crop&q=85',
    period: '6개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '10:00 ~ 21:00', holiday: '주 1회 휴무', address: '부산 해운대구 우동 1234-5 1층',
    payType: '월급', payAmount: '2,600,000', recruitCurrent: 0, recruitTotal: 2, nationality: '외국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '양식 조리 배우실 분 환영합니다. 설거지 및 재료손질.'
  },
  { 
    id: 9, type: 'posting', category: '기타', name: '청소박사', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1581578731117-104f8a3d46a8?w=1200&auto=format&fit=crop&q=85',
    period: _mockWorkSameDay, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '09:00 ~ 13:00', holiday: '해당없음', address: '서울 서초구 방배동 456-78 101호',
    payType: '일당', payAmount: '70,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '이사청소 입주청소 인원 급구합니다. 꼼꼼하신 분.'
  },
  { 
    id: 10, type: 'posting', category: 'IT·디자인', name: '넥스트레벨 게임즈', employmentType: '계약직', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=1200&auto=format&fit=crop&q=85',
    period: _mockWork2Months, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '유연 근무', holiday: '자율', address: '경기 성남시 분당구 판교역로 235 B동 5층',
    payType: '프로젝트', payAmount: '5,000,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '게임 UI/UX 디자인 외주 맡기실 분 찾습니다.'
  },
  
  // --- [추가] 일당 페이지용 샘플 데이터 (매칭중) ---
  { 
    id: 11, type: 'posting', category: '운송·배달', name: '스피드 용달', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1605218427368-35b86121c270?w=1200&auto=format&fit=crop&q=85',
    period: _mockWorkSameDay, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '08:00 ~ 12:00', holiday: '무관', address: '서울 강동구 천호동 456-12 201호',
    payType: '일당', payAmount: '120,000', recruitCurrent: 1, recruitTotal: 2, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '원룸 이사 보조 구합니다. 짐 같이 날라주실 분.'
  },
  { 
    id: 12, type: 'posting', category: '기타', name: 'K-POP 콘서트', employmentType: '일당', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&auto=format&fit=crop&q=85',
    period: _mockWork2Days, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '09:00 ~ 18:00', holiday: '없음', address: '서울 송파구 올림픽로 424 올림픽공원 내 콘서트장',
    payType: '일당', payAmount: '110,000', recruitCurrent: 5, recruitTotal: 20, nationality: '국적무',
    isMatching: true, status: '매칭중', isUrgent: false, message: '콘서트장 의자 설치·철거 현장 보조. 식사 제공.'
  },
  { 
    id: 13, type: 'posting', category: '기타', name: '행복한 농장', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1592323606003-7da962770267?w=1200&auto=format&fit=crop&q=85',
    period: _mockWork3Days, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '07:00 ~ 16:00', holiday: '없음', address: '경기 여주시 능서면 왕대리 123 농장',
    payType: '일당', payAmount: '130,000', recruitCurrent: 2, recruitTotal: 5, nationality: '외국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '고구마 수확 일손 구합니다. 참, 점심 제공. 외국인 환영.'
  },

  // --- [추가] 일당 페이지용 샘플 데이터 (대기중) ---
  { 
    id: 14, type: 'posting', category: '기타', name: 'CJ대한통운', employmentType: '일당', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?w=1200&auto=format&fit=crop&q=85',
    period: _mockWorkSameDay, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '20:00 ~ 06:00', holiday: '무관', address: '경기 군포시 부곡동 1234-1 물류센터 1층',
    payType: '일당', payAmount: '160,000', recruitCurrent: 0, recruitTotal: 10, nationality: '국적무',
    isMatching: false, status: '대기중', isUrgent: true, message: '야간 택배 상하차 분류 작업. 셔틀버스 운행.'
  },
  { 
    id: 15, type: 'posting', category: '건설·현장', name: '삼성반도체 현장', employmentType: '일당', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=1200&auto=format&fit=crop&q=85',
    period: '3개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '08:00 ~ 17:00', holiday: '일요일', address: '경기 평택시 고덕면 둔전리 456 현장사무실',
    payType: '일당', payAmount: '150,000', recruitCurrent: 0, recruitTotal: 5, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '현장 자재 정리 및 신호수. 건설업 기초안전교육 이수자 필수.'
  },
  { 
    id: 16, type: 'posting', category: '요식업', name: '강남웨딩홀', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200&auto=format&fit=crop&q=85',
    period: '협의', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '10:00 ~ 20:00', holiday: '평일', address: '서울 강남구 논현동 123-45 웨딩홀 2층',
    payType: '일당', payAmount: '100,000', recruitCurrent: 0, recruitTotal: 3, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '주말 예식장 뷔페 접시 치우기 및 설거지. 초보 가능.'
  },
  { 
    id: 17, type: 'posting', category: '기타', name: '홍보세상', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1555447405-4d721f2668e4?w=1200&auto=format&fit=crop&q=85',
    period: _mockWorkSameDay, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '13:00 ~ 17:00', holiday: '무관', address: '서울 마포구 동교동 123-45 상가 1층',
    payType: '일당', payAmount: '50,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '길거리 전단지 배포 일당. 밝으신 분 환영.'
  },

  // --- [추가] 아르바이트 페이지용 구인 샘플 ---
  {
    id: 19, type: 'posting', category: '요식업', name: '브런치카페 연남', employmentType: '아르바이트', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=1200&auto=format&fit=crop&q=85',
    period: '3개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '10:00 ~ 15:00', holiday: '협의', address: '서울 마포구 연남동 241-8 1층',
    payType: '시급', payAmount: '12,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '주말 홀·주방 보조. 경력 무관, 성실하신 분.'
  },
  {
    id: 20, type: 'posting', category: '유통·판매', name: '이마트24 강남점', employmentType: '아르바이트', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?w=1200&auto=format&fit=crop&q=85',
    period: '상시모집', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '시간 협의', holiday: '주 3일 이상', address: '서울 강남구 역삼동 테헤란로 152',
    payType: '시급', payAmount: '10,500', recruitCurrent: 1, recruitTotal: 4, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '야간·주말 편의점 카운터. 계산·진열 업무.'
  },
  {
    id: 21, type: 'posting', category: '교육·강사', name: '키즈영어 센터', employmentType: '아르바이트', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1200&auto=format&fit=crop&q=85',
    period: '협의, 3개월이상', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '15:00 ~ 19:00', holiday: '공휴일 휴무', address: '경기 성남시 분당구 정자동 178-3',
    payType: '시급', payAmount: '13,000', recruitCurrent: 0, recruitTotal: 3, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '유치부 보조 강사. 영어 가능자 우대, 대학생 환영.'
  },
  { 
    id: 18, type: 'posting', category: '건설·현장', name: '인테리어 철거', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1581578017093-cd30fba4e9d5?w=1200&auto=format&fit=crop&q=85',
    period: _mockWork2Days, commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '08:00 ~ 17:00', holiday: '없음', address: '서울 용산구 한남동 123-4 302호',
    payType: '일당', payAmount: '140,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '상가 내부 철거 보조. 폐기물 운반. 힘쓰는 일.'
  },

  // --- [심부룸] 샘플 (category: 심부름) — 목록·등록폼 필드(errandTask*, 출발/도착·우편번호·예약·좌표) 기준 ---
  {
    id: 801,
    type: 'posting',
    category: ERRAND_CATEGORY_CANONICAL,
    name: '김도윤',
    title: '등기우편 대리 접수',
    errandTitle: '등기우편 대리 접수',
    employmentType: ERRAND_CATEGORY_CANONICAL,
    image: 'https://images.unsplash.com/photo-1568667256549-094345857637?w=1200&auto=format&fit=crop&q=85',
    errandTaskStartDate: _mockCommuteStart,
    errandTaskEndDate: _mockCommuteStart,
    errandTaskTimeAmPm: '오전',
    errandTaskTimeHour: '10',
    errandTaskTimeMinute: '30',
    errandDepartureRoad: '서울 종로구 종로 55',
    errandDepartureDetail: '광화문 우체국 1층 창구 앞',
    errandDepartureZonecode: '03161',
    errandDestinationRoad: '서울 종로구 삼봉로 81',
    errandDestinationDetail: '타워빌딩 로비 데스크(수령인: 김도윤)',
    errandDestinationZonecode: '03185',
    errandDepartureLat: 37.5759,
    errandDepartureLng: 126.9771,
    errandDestinationLat: 37.5704,
    errandDestinationLng: 126.9827,
    errandReservation: true,
    address: '출발 서울 종로구 종로 55 광화문 우체국 → 도착 서울 종로구 삼봉로 81 타워빌딩 로비',
    payType: '제시',
    payAmount: '22000',
    errandPriceDigits: '22000',
    errandCurrentOfferDigits: '22000',
    comment: '등기소포 1건 접수 후 동일날 오전 11시 30분까지 로비 데스크에 전달 부탁드립니다. 송장 번호는 매칭 후 보내 드립니다.',
    message: '등기소포 1건 접수 후 동일날 오전 11시 30분까지 로비 데스크에 전달 부탁드립니다. 송장 번호는 매칭 후 보내 드립니다.',
    recruitTotal: 1,
    recruitCurrent: 1,
    errandApplyCount: 1,
    nationality: '내국인',
    isMatching: false,
    status: '대기중',
    isUrgent: false,
    errandStatus: 'open',
    errandDeadlineAt: 0,
    errandMatchRequestedAt: 0,
    errandPosterOfferCount: 0,
    errandRunnerOfferCount: 0,
    period: '',
    adStartDate: _mockCommuteStart,
    adEndDate: localIsoAddDays(_mockCommuteStart, 2),
    authorUserId: 'sample_errand_user_801',
  },
  {
    id: 802,
    type: 'posting',
    category: ERRAND_CATEGORY_CANONICAL,
    name: '한예린',
    title: '마트 장보기 대신',
    errandTitle: '마트 장보기 대신',
    employmentType: ERRAND_CATEGORY_CANONICAL,
    image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1200&auto=format&fit=crop&q=85',
    errandTaskStartDate: _mockCommuteStart,
    errandTaskEndDate: localIsoAddDays(_mockCommuteStart, 1),
    errandTaskTimeAmPm: '오후',
    errandTaskTimeHour: '06',
    errandTaskTimeMinute: '00',
    errandDepartureRoad: '서울 송파구 올림픽로 300',
    errandDepartureDetail: '롯데마트 잠실점 주차장 입구',
    errandDepartureZonecode: '05551',
    errandDestinationRoad: '서울 송파구 올림픽로 35길',
    errandDestinationDetail: '리센츠 아파트 120동 정문 경비실(보관)',
    errandDestinationZonecode: '05510',
    errandDepartureLat: 37.5116,
    errandDepartureLng: 127.0982,
    errandDestinationLat: 37.5141,
    errandDestinationLng: 127.1055,
    errandReservation: false,
    address: '출발 서울 송파구 올림픽로 300 롯데마트 잠실점 → 도착 서울 송파구 올림픽로 35길 리센츠 정문',
    payType: '제시',
    payAmount: '35000',
    errandPriceDigits: '35000',
    errandCurrentOfferDigits: '35000',
    comment: '장바구니 목록(매칭 후 전송)대로 구매 후 경비실에 맡겨 주세요. 냉장·냉동 포함입니다. 영수증 사진 필수.',
    message: '장바구니 목록(매칭 후 전송)대로 구매 후 경비실에 맡겨 주세요. 냉장·냉동 포함입니다. 영수증 사진 필수.',
    recruitTotal: 1,
    recruitCurrent: 0,
    nationality: '내국인',
    isMatching: false,
    status: '대기중',
    isUrgent: true,
    errandStatus: 'open',
    errandDeadlineAt: 0,
    errandMatchRequestedAt: 0,
    errandPosterOfferCount: 0,
    errandRunnerOfferCount: 0,
    period: '',
    adStartDate: _mockCommuteStart,
    adEndDate: localIsoAddDays(_mockCommuteStart, 3),
    authorUserId: 'sample_errand_user_802',
  },
  {
    id: 803,
    type: 'posting',
    category: ERRAND_CATEGORY_CANONICAL,
    name: '오민재',
    title: '병원 대기 줄 서기',
    errandTitle: '병원 대기 줄 서기',
    employmentType: ERRAND_CATEGORY_CANONICAL,
    image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=1200&auto=format&fit=crop&q=85',
    errandTaskStartDate: localIsoAddDays(_mockCommuteStart, 1),
    errandTaskEndDate: localIsoAddDays(_mockCommuteStart, 1),
    errandTaskTimeAmPm: '오전',
    errandTaskTimeHour: '08',
    errandTaskTimeMinute: '45',
    errandDepartureRoad: '서울 강남구 도산대로 120',
    errandDepartureDetail: '○○내과 1층 원무과 앞',
    errandDepartureZonecode: '06027',
    errandDestinationRoad: '서울 강남구 도산대로 120',
    errandDestinationDetail: '동일 건물(대기 후 진료실 안내 문자)',
    errandDestinationZonecode: '06027',
    errandDepartureLat: 37.5238,
    errandDepartureLng: 127.0374,
    errandDestinationLat: 37.5238,
    errandDestinationLng: 127.0374,
    errandReservation: true,
    address: '서울 강남구 도산대로 120 ○○내과(출발·도착 동일)',
    payType: '제시',
    payAmount: '40000',
    errandPriceDigits: '40000',
    errandCurrentOfferDigits: '40000',
    comment: '당일 오전 첫 진료 대기 줄에 서 계시다가 제 차례가 되면 제 이름으로 안내 문자 드릴게요. 신분증 사본은 매칭 후 전달.',
    message: '당일 오전 첫 진료 대기 줄에 서 계시다가 제 차례가 되면 제 이름으로 안내 문자 드릴게요. 신분증 사본은 매칭 후 전달.',
    recruitTotal: 1,
    recruitCurrent: 0,
    nationality: '내국인',
    isMatching: false,
    status: '대기중',
    isUrgent: false,
    errandStatus: 'open',
    errandDeadlineAt: 0,
    errandMatchRequestedAt: 0,
    errandPosterOfferCount: 0,
    errandRunnerOfferCount: 0,
    period: '',
    adStartDate: _mockCommuteStart,
    adEndDate: localIsoAddDays(_mockCommuteStart, 5),
    authorUserId: 'sample_errand_user_803',
  },

  // --- [추가] 부동산 페이지용 샘플 데이터 ---
  {
    id: 201, type: 'posting', category: '부동산', name: '스타벅스 강남R점', image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=85',
    address: '서울 강남구 역삼동 강남대로 123 1층', status: '대기중',
    storeContractType: '월세', storeAreaM2: '85', storeAreaPyeong: '25.7', storeGasType: '도시가스',
    storeKeyMoney: '280000000', storeJeonseDeposit: '', storeDeposit: '120000000', storeMonthlyRent: '4500000',
    recruitTotal: 1, recruitCurrent: 0, message: '강남역 인근 커피 전문점 양도. 풀세팅 완료.'
  },
  {
    id: 202, type: 'posting', category: '부동산', name: '쿠팡이츠 송파캠프', image: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?w=1200&auto=format&fit=crop&q=85',
    address: '서울 송파구 장지동 456-1 배달캠프 2층', status: '매칭중', isMatching: true,
    storeContractType: '전세', storeAreaM2: '120', storeAreaPyeong: '36.3', storeGasType: 'LPG',
    storeKeyMoney: '350000000', storeJeonseDeposit: '220000000', storeDeposit: '150000000', storeMonthlyRent: '7000000',
    recruitTotal: 1, recruitCurrent: 0, message: '배달캠프 창고형 매장 양도. 즉시 영업 가능.'
  },
  {
    id: 203, type: 'posting', category: '부동산', name: 'GS25 홍대입구점', image: 'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=1200&auto=format&fit=crop&q=85',
    address: '서울 마포구 서교동 369-12 지하1층', status: '대기중',
    storeContractType: '월세', storeAreaM2: '66', storeAreaPyeong: '20', storeGasType: '도시가스',
    storeKeyMoney: '150000000', storeJeonseDeposit: '', storeDeposit: '90000000', storeMonthlyRent: '3200000',
    recruitTotal: 1, recruitCurrent: 0, message: '홍대입구역 인근 편의점 양도. 24시간 영업.'
  },
  {
    id: 204, type: 'posting', category: '부동산', name: '맛있는 파스타', image: 'https://images.unsplash.com/photo-1556910103-1c02745a30bf?w=1200&auto=format&fit=crop&q=85',
    address: '부산 해운대구 우동 1234-5', status: '대기중',
    storeContractType: '월세', storeAreaM2: '99', storeAreaPyeong: '30', storeGasType: 'LPG',
    storeKeyMoney: '190000000', storeJeonseDeposit: '', storeDeposit: '100000000', storeMonthlyRent: '3800000',
    recruitTotal: 1, recruitCurrent: 0, message: '해운대 인근 양식당 양도. 주방설비 완비.'
  },
  {
    id: 205, type: 'posting', category: '부동산', name: '오늘도김밥 서면점', image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=85',
    address: '부산 부산진구 부전동 227-2', status: '대기중',
    storeContractType: '월세', storeAreaM2: '78', storeAreaPyeong: '23.6', storeGasType: '도시가스',
    storeKeyMoney: '120000000', storeJeonseDeposit: '', storeDeposit: '85000000', storeMonthlyRent: '2900000',
    recruitTotal: 1, recruitCurrent: 0, message: '유동인구 많은 먹자골목 위치. 즉시 운영 가능.'
  },
  {
    id: 206, type: 'posting', category: '부동산', name: '한강치킨 압구정점', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200&auto=format&fit=crop&q=85',
    address: '서울 강남구 신사동 612-4', status: '대기중',
    storeContractType: '매매', storeAreaM2: '132', storeAreaPyeong: '40', storeGasType: '도시가스',
    storeSaleAmount: '980000000', storeKeyMoney: '', storeJeonseDeposit: '', storeDeposit: '', storeMonthlyRent: '',
    recruitTotal: 1, recruitCurrent: 0, message: '대로변 코너 상권 매장 매매.'
  },
  {
    id: 207, type: 'posting', category: '부동산', name: '그린카페 잠실점', image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&auto=format&fit=crop&q=85',
    address: '서울 송파구 잠실동 45-7', status: '대기중',
    storeContractType: '매매', storeAreaM2: '96', storeAreaPyeong: '29', storeGasType: '도시가스',
    storeSaleAmount: '760000000', storeKeyMoney: '', storeJeonseDeposit: '', storeDeposit: '', storeMonthlyRent: '',
    recruitTotal: 1, recruitCurrent: 0, message: '역세권 카페 상권 매매.'
  },
  {
    id: 208, type: 'posting', category: '부동산', name: '서울분식 종로점', image: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=1200&auto=format&fit=crop&q=85',
    address: '서울 종로구 관철동 12-8', status: '대기중',
    storeContractType: '매매', storeAreaM2: '88', storeAreaPyeong: '26.6', storeGasType: 'LPG',
    storeSaleAmount: '540000000', storeKeyMoney: '', storeJeonseDeposit: '', storeDeposit: '', storeMonthlyRent: '',
    recruitTotal: 1, recruitCurrent: 0, message: '오피스 상권 분식점 매매.'
  },
  {
    id: 209, type: 'posting', category: '부동산', name: '왕갈비마을 수원점', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=1200&auto=format&fit=crop&q=85',
    address: '경기 수원시 팔달구 인계동 1002-1', status: '대기중',
    storeContractType: '매매', storeAreaM2: '165', storeAreaPyeong: '49.9', storeGasType: '도시가스',
    storeSaleAmount: '1230000000', storeKeyMoney: '', storeJeonseDeposit: '', storeDeposit: '', storeMonthlyRent: '',
    recruitTotal: 1, recruitCurrent: 0, message: '단골 많은 고깃집 매매.'
  },
  {
    id: 210, type: 'posting', category: '부동산', name: '북카페 성수점', image: 'https://images.unsplash.com/photo-1521017432531-fbd92d768814?w=1200&auto=format&fit=crop&q=85',
    address: '서울 성동구 성수동1가 656-22', status: '대기중',
    storeContractType: '매매', storeAreaM2: '110', storeAreaPyeong: '33.3', storeGasType: '도시가스',
    storeSaleAmount: '870000000', storeKeyMoney: '', storeJeonseDeposit: '', storeDeposit: '', storeMonthlyRent: '',
    recruitTotal: 1, recruitCurrent: 0, message: '복합문화형 카페 매매.'
  },
  // --- [추가] 상점임대 페이지용 샘플 데이터 ---
  {
    id: 231, type: 'posting', category: '상점임대', name: '센트럴카페 연남점', image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&auto=format&fit=crop&q=85',
    address: '서울 마포구 연남동 241-9', status: '대기중',
    storeContractType: '월세', storeAreaM2: '92', storeAreaPyeong: '27.8', storeGasType: '도시가스',
    storeKeyMoney: '180000000', storeJeonseDeposit: '', storeDeposit: '90000000', storeMonthlyRent: '3500000', storeManagementFee: '450000',
    recruitTotal: 1, recruitCurrent: 0, message: '연트럴파크 인근 임대 매물. 유동인구 안정적.'
  },
  {
    id: 232, type: 'posting', category: '상점임대', name: '스시온 서초점', image: 'https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=1200&auto=format&fit=crop&q=85',
    address: '서울 서초구 서초동 1321-7', status: '대기중',
    storeContractType: '전세', storeAreaM2: '106', storeAreaPyeong: '32.1', storeGasType: 'LPG',
    storeKeyMoney: '140000000', storeJeonseDeposit: '260000000', storeDeposit: '', storeMonthlyRent: '', storeManagementFee: '380000',
    recruitTotal: 1, recruitCurrent: 0, message: '오피스 상권 중심 전세 임대.'
  },
  {
    id: 233, type: 'posting', category: '상점임대', name: '브런치랩 미사점', image: 'https://images.unsplash.com/photo-1466978913421-dad2ebd01d17?w=1200&auto=format&fit=crop&q=85',
    address: '경기 하남시 망월동 1129', status: '대기중',
    storeContractType: '월세', storeAreaM2: '84', storeAreaPyeong: '25.4', storeGasType: '도시가스',
    storeKeyMoney: '120000000', storeJeonseDeposit: '', storeDeposit: '70000000', storeMonthlyRent: '2900000', storeManagementFee: '300000',
    recruitTotal: 1, recruitCurrent: 0, message: '신도시 메인상권, 깔끔한 인테리어.'
  },
  {
    id: 234, type: 'posting', category: '상점임대', name: '직화구이 금정점', image: 'https://images.unsplash.com/photo-1559847844-5315695dadae?w=1200&auto=format&fit=crop&q=85',
    address: '부산 금정구 장전동 420-6', status: '대기중',
    storeContractType: '월세', storeAreaM2: '118', storeAreaPyeong: '35.7', storeGasType: 'LPG',
    storeKeyMoney: '210000000', storeJeonseDeposit: '', storeDeposit: '110000000', storeMonthlyRent: '4200000', storeManagementFee: '520000',
    recruitTotal: 1, recruitCurrent: 0, message: '대학가 상권, 저녁 매출 강한 매장.'
  },
  {
    id: 235, type: 'posting', category: '상점임대', name: '베이커리숍 판교점', image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=1200&auto=format&fit=crop&q=85',
    address: '경기 성남시 분당구 삼평동 647', status: '대기중',
    storeContractType: '매매', storeAreaM2: '73', storeAreaPyeong: '22.1', storeGasType: '도시가스',
    storeSaleAmount: '590000000', storeKeyMoney: '', storeJeonseDeposit: '', storeDeposit: '', storeMonthlyRent: '', storeManagementFee: '250000',
    recruitTotal: 1, recruitCurrent: 0, message: '판교 테크노밸리 인근 소형 매장.'
  },
  // --- [추가] 상점임대 샘플 5건 ---
  {
    id: 236, type: 'posting', category: '상점임대', name: '명동 디저트카페', image: 'https://images.unsplash.com/photo-1559925393-8be0ec4767c8?w=1200&auto=format&fit=crop&q=85',
    address: '서울 중구 명동2가 31-1', status: '대기중',
    storeContractType: '월세', storeAreaM2: '68', storeAreaPyeong: '20.6', storeGasType: '도시가스',
    storeKeyMoney: '90000000', storeDeposit: '70000000', storeMonthlyRent: '2600000', storeManagementFee: '320000',
    recruitTotal: 1, recruitCurrent: 0, message: '관광객/유동인구 많은 임대 매물.'
  },
  {
    id: 237, type: 'posting', category: '상점임대', name: '송도 분식 매장', image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=85',
    address: '인천 연수구 송도동 20-3', status: '대기중',
    storeContractType: '전세', storeAreaM2: '95', storeAreaPyeong: '28.7', storeGasType: 'LPG',
    storeKeyMoney: '100000000', storeJeonseDeposit: '230000000', storeManagementFee: '270000',
    recruitTotal: 1, recruitCurrent: 0, message: '아파트 상권 중심 전세 임대.'
  },
  {
    id: 238, type: 'posting', category: '상점임대', name: '광주 야식포차', image: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=1200&auto=format&fit=crop&q=85',
    address: '광주 서구 치평동 1226-2', status: '대기중',
    storeContractType: '월세', storeAreaM2: '124', storeAreaPyeong: '37.5', storeGasType: 'LPG',
    storeKeyMoney: '150000000', storeDeposit: '100000000', storeMonthlyRent: '3900000', storeManagementFee: '510000',
    recruitTotal: 1, recruitCurrent: 0, message: '저녁 매출 높은 먹자골목 중심.'
  },
  {
    id: 239, type: 'posting', category: '상점임대', name: '동탄 샐러드바', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=85',
    address: '경기 화성시 오산동 969-1', status: '대기중',
    storeContractType: '전세', storeAreaM2: '88', storeAreaPyeong: '26.6', storeGasType: '도시가스',
    storeKeyMoney: '110000000', storeJeonseDeposit: '210000000', storeManagementFee: '240000',
    recruitTotal: 1, recruitCurrent: 0, message: '직장인 상권 전세 임대.'
  },
  {
    id: 240, type: 'posting', category: '상점임대', name: '대전 브런치하우스', image: 'https://images.unsplash.com/photo-1466978913421-dad2ebd01d17?w=1200&auto=format&fit=crop&q=85',
    address: '대전 유성구 봉명동 612-3', status: '대기중',
    storeContractType: '월세', storeAreaM2: '102', storeAreaPyeong: '30.9', storeGasType: '도시가스',
    storeKeyMoney: '130000000', storeDeposit: '85000000', storeMonthlyRent: '3300000', storeManagementFee: '360000',
    recruitTotal: 1, recruitCurrent: 0, message: '주거+오피스 복합 상권 임대.'
  },

  // --- 폐업제품(상품판매) 샘플 — 등록 폼 실데이터만 사용(목록 샘플 이미지 제거) ---
];

/**
 * [구직자 프로필 데이터]
 * [수정] 모든 구직자 데이터에 age(나이) 필드 추가
 */
export const MOCK_SEEKER_PROFILES = [
  {
    id: 101, type: 'seeker', category: '요식업', name: '김바리', age: 28, employmentType: '정규직 희망', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 3년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '오전 근무 선호', holiday: '주말 휴무 희망', address: '서울 마포구 망원동 456-12 101동 1001호',
    payType: '희망월급', payAmount: '2,500,000', recruitCurrent: 1, recruitTotal: 5,
    isMatching: false, status: '대기중', isUrgent: false, message: '라떼아트 가능합니다. 성실하게 일하겠습니다.'
  },
  {
    id: 102, type: 'seeker', category: '운송·배달', name: '박라이더', age: 34, employmentType: '프리랜서', hasLicense: true, hasCert: false,
    image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 5년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '시간 협의', holiday: '연중무휴', address: '서울 관악구 신림동 1234-5 502호',
    payType: '건별', payAmount: '협의', recruitCurrent: 0, recruitTotal: 10,
    isMatching: true, status: '매칭중', isUrgent: true, message: '신속 정확 배달. 오토바이 보유. 지리 잘 압니다.'
  },
  {
    id: 103, type: 'seeker', category: '건설·현장', name: '이목수', age: 45, employmentType: '일당', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=800&h=800&fit=crop&q=85',
    period: '1년 이상', skill: '경력 15년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '07:00 ~ 16:00', holiday: '일요일', address: '경기 수원시 팔달구 인계동 789 1층',
    payType: '희망일당', payAmount: '250,000', recruitCurrent: 2, recruitTotal: 3,
    isMatching: true, status: '매칭중', isUrgent: false, message: '내장 인테리어 전문 목수입니다. 팀 꾸려서도 가능합니다.'
  },
  {
    id: 104, type: 'seeker', category: '유통·판매', name: '최스마일', age: 22, employmentType: '아르바이트', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '초보', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '주말 근무', holiday: '평일', address: '서울 강동구 천호동 456-12 201호',
    payType: '희망시급', payAmount: '10,000', recruitCurrent: 0, recruitTotal: 5,
    isMatching: false, status: '대기중', isUrgent: false, message: '편의점 알바 구합니다. 밝고 인사 잘해요.'
  },
  {
    id: 105, type: 'seeker', category: '교육·강사', name: '정티처', age: 30, employmentType: '계약직', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 2년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '오후 시간대', holiday: '협의', address: '서울 노원구 중계동 789-1 301호',
    payType: '희망월급', payAmount: '3,200,000', recruitCurrent: 0, recruitTotal: 2,
    isMatching: false, status: '대기중', isUrgent: false, message: '초등 영어 파닉스부터 회화까지 가능합니다. 테솔 보유.'
  },
  {
    id: 106, type: 'seeker', category: '사무·회계', name: '강엑셀', age: 33, employmentType: '정규직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 7년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '09:00 ~ 18:00', holiday: '주말', address: '경기 고양시 일산동구 중앙로 1234 5층',
    payType: '희망연봉', payAmount: '40,000,000', recruitCurrent: 1, recruitTotal: 3,
    isMatching: false, status: '대기중', isUrgent: false, message: '경리/회계 업무 7년차 대리급입니다. 더존 사용 가능.'
  },
  {
    id: 107, type: 'seeker', category: '기타', name: '장지게', age: 41, employmentType: '계약직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 4년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '주간', holiday: '주말', address: '인천 부평구 부평동 123-45 물류창고 1층',
    payType: '희망월급', payAmount: '3,000,000', recruitCurrent: 0, recruitTotal: 2,
    isMatching: false, status: '대기중', isUrgent: false, message: '지게차 운전기능사 보유. 물류센터 경험 다수.'
  },
  {
    id: 108, type: 'seeker', category: '요식업', name: '윤쉐프', age: 39, employmentType: '정규직', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1583195764036-6dc248ac07d9?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 10년', commuteNegotiable: true, workTime: '협의', holiday: '협의', address: '서울 용산구 이태원동 123-45 2층',
    payType: '희망연봉', payAmount: '50,000,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '일식 오마카세 실장 경력. 창업 전 경험 쌓고 싶습니다.'
  },
  {
    id: 109, type: 'seeker', category: '기타', name: '송깔끔', age: 52, employmentType: '아르바이트', hasLicense: true, hasCert: false,
    image: 'https://images.unsplash.com/photo-1554151228-14d9def656ec?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 1년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '오전', holiday: '주말', address: '경기 안양시 동안구 평촌동 456 102호',
    payType: '희망시급', payAmount: '13,000', recruitCurrent: 0, recruitTotal: 3,
    isMatching: false, status: '대기중', isUrgent: false, message: '가사도우미/청소 경력 있습니다. 손 빠르고 깔끔해요.'
  },
  {
    id: 110, type: 'seeker', category: 'IT·디자인', name: '한코딩', age: 26, employmentType: '인턴', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '초보', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '09:00 ~ 18:00', holiday: '주말', address: '서울 성동구 성수동 123-45 301호',
    payType: '희망월급', payAmount: '2,200,000', recruitCurrent: 2, recruitTotal: 10,
    isMatching: false, status: '대기중', isUrgent: false, message: '프론트엔드 개발자 지망생입니다. React, TS 가능.'
  },

  // --- [추가] 일당 페이지용 구직자 샘플 (매칭중 4건 추가) ---
  {
    id: 111, type: 'seeker', category: '기타', name: '박청소', age: 55, employmentType: '일당', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1557862921-37829c790f19?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 10년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '협의', holiday: '협의', address: '서울 은평구 불광동 456-78 202호',
    payType: '희망일당', payAmount: '150,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: true, message: '입주청소 팀장 경력 있습니다. 깔끔하게 해드립니다.'
  },
  {
    id: 112, type: 'seeker', category: '운송·배달', name: '최용달', age: 48, employmentType: '일당', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=800&h=800&fit=crop&q=85',
    period: '1년 이상', skill: '경력 20년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '상시', holiday: '무휴', address: '경기 부천시 원미구 중동 1234 1층',
    payType: '희망일당', payAmount: '200,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: true, message: '1톤 트럭 보유. 이사짐, 화물 운송 전문.'
  },
  {
    id: 113, type: 'seeker', category: '건설·현장', name: '정힘찬', age: 32, employmentType: '일당', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1540569014015-19a7be504e3a?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '초보', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '주간', holiday: '일요일', address: '인천 서구 검단동 123-45 현장 1층',
    payType: '희망일당', payAmount: '140,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: true, message: '체력 좋습니다. 철거, 곰방, 양중 뭐든 시켜주세요.'
  },
  {
    id: 114, type: 'seeker', category: '기타', name: '강지게', age: 40, employmentType: '일당', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 7년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '협의', holiday: '협의', address: '충남 천안시 동남구 용곡동 123 창고 1층',
    payType: '희망일당', payAmount: '180,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: false, message: '지게차 3톤 미만 면허 소지. 물류 창고 경험 다수.'
  },

  // --- [추가] 일당 페이지용 구직자 샘플 (대기중 5건 추가) ---
  {
    id: 115, type: 'seeker', category: '건설·현장', name: '조미장', age: 60, employmentType: '일당', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1552058544-f2b08422138a?w=800&h=800&fit=crop&q=85',
    period: '1년 이상', skill: '경력 30년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '07:00 ~ 17:00', holiday: '비오면 쉼', address: '서울 성북구 길음동 456-1 401호',
    payType: '희망일당', payAmount: '280,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '미장 기술자입니다. 퀄리티 보장합니다.'
  },
  {
    id: 116, type: 'seeker', category: '요식업', name: '이서빙', age: 24, employmentType: '아르바이트', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 1년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '주말', holiday: '평일', address: '서울 종로구 혜화동 123-4 2층',
    payType: '희망시급', payAmount: '12,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '주말 웨딩홀, 뷔페 서빙 알바 구합니다. 보건증 O.'
  },
  {
    id: 117, type: 'seeker', category: '기타', name: '한성실', age: 45, employmentType: '일당', hasLicense: true, hasCert: false,
    image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&h=800&fit=crop&q=85',
    period: '협의', skill: '무관', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '상시', holiday: '없음', address: '경기 의정부시 호원동 456-7 103호',
    payType: '희망일당', payAmount: '130,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: true, message: '단순 노무, 공장, 청소 가리지 않고 열심히 합니다.'
  },
  {
    id: 118, type: 'seeker', category: '기타', name: '오포장', age: 50, employmentType: '일당', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '경력 5년', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '주간', holiday: '주말', address: '경기 화성시 동탄동 1234-5 501호',
    payType: '희망일당', payAmount: '110,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '공장 단순 조립 및 포장 업무 구합니다. 손 빠릅니다.'
  },
  {
    id: 119, type: 'seeker', category: '운송·배달', name: '김도보', age: 29, employmentType: '아르바이트', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800&h=800&fit=crop&q=85',
    period: '6개월 이상', skill: '초보', commuteStartDate: _mockCommuteStart, commuteEndDate: _mockCommuteEnd, workTime: '오후', holiday: '무관', address: '서울 강남구 역삼동 123-45 427호 팁스타운',
    payType: '희망시급', payAmount: '11,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '도보 배달, 전단지 배포 등 간단한 업무 찾습니다.'
  }
];

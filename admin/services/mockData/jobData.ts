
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

/**
 * [구인 공고 데이터]
 * High Resolution Images applied (w=800 -> w=1200, q=80)
 */
export const MOCK_JOB_POSTINGS = [
  { 
    id: 1, type: 'posting', category: '요식업', name: '스타벅스 강남R점', employmentType: '계약직', insurance: true, severance: true, 
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=85', 
    period: '6개월 이상', workTime: '07:00 ~ 13:00', holiday: '주 2회 휴무', address: '서울 강남구 강남대로', 
    payType: '월급', payAmount: '2,300,000', recruitCurrent: 1, recruitTotal: 3, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '활기찬 분위기에서 함께할 바리스타 모집합니다.'
  },
  { 
    id: 2, type: 'posting', category: '운송·배달', name: '쿠팡이츠 송파캠프', employmentType: '계약직', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?w=1200&auto=format&fit=crop&q=85',
    period: '상시모집', workTime: '자율 근무', holiday: '협의', address: '서울 송파구 장지동',
    payType: '건별', payAmount: '협의', recruitCurrent: 5, recruitTotal: 10, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: false, message: '오토바이 소지자 환영, 건당 수수료 업계 최고 대우.',
    matchCounterpartName: '라이더 김', matchCounterpartAddress: '서울 송파구 문정동',
  },
  { 
    id: 3, type: 'posting', category: '건설·현장', name: '현대건설 힐스테이트', employmentType: '일당', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=1200&auto=format&fit=crop&q=85',
    period: '1개월 ~ 3개월', workTime: '08:00 ~ 17:00', holiday: '일요일 휴무', address: '경기 성남시 분당구',
    payType: '일당', payAmount: '180,000', recruitCurrent: 2, recruitTotal: 5, nationality: '국적무',
    isMatching: true, status: '매칭중', isUrgent: true, message: '내장 목수 조공 구합니다. 초보 가능, 식사 제공.',
    matchCounterpartName: '현장 일꾼', matchCounterpartAddress: '서울 강남구 대치동',
  },
  { 
    id: 4, type: 'posting', category: '유통·판매', name: 'GS25 홍대입구점', employmentType: '임시직', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?w=1200&auto=format&fit=crop&q=85',
    period: '3개월 이상', workTime: '22:00 ~ 06:00', holiday: '협의', address: '서울 마포구 서교동',
    payType: '시급', payAmount: '11,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '야간 스태프 구합니다. 정리에 자신있는 분.'
  },
  { 
    id: 5, type: 'posting', category: '교육·강사', name: '대치동 수학학원', employmentType: '정규직', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=1200&auto=format&fit=crop&q=85',
    period: '1년 이상', workTime: '14:00 ~ 22:00', holiday: '주말 근무', address: '서울 강남구 대치동',
    payType: '월급', payAmount: '4,000,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '중등부 전임 강사님 모십니다. 경력 필수.'
  },
  { 
    id: 6, type: 'posting', category: '사무·회계', name: '(주)미래컴퍼니', employmentType: '정규직', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200&auto=format&fit=crop&q=85',
    period: '상시 채용', workTime: '09:00 ~ 18:00', holiday: '공휴일 휴무', address: '서울 영등포구 여의도동',
    payType: '연봉', payAmount: '35,000,000', recruitCurrent: 1, recruitTotal: 2, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '총무팀 신입 사원 채용합니다. 엑셀 능숙자 우대.'
  },
  { 
    id: 7, type: 'posting', category: '기타', name: '쿠팡 풀필먼트', employmentType: '계약직', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=1200&auto=format&fit=crop&q=85',
    period: '3개월', workTime: '09:00 ~ 18:00', holiday: '주 5일 근무', address: '경기 이천시 마장면',
    payType: '월급', payAmount: '2,800,000', recruitCurrent: 10, recruitTotal: 50, nationality: '국적무',
    isMatching: true, status: '매칭중', isUrgent: true, message: '물류센터 입출고 사원 대모집. 통근버스 운행.',
    matchCounterpartName: '지원자 박', matchCounterpartAddress: '경기 안성시 공도읍',
  },
  { 
    id: 8, type: 'posting', category: '요식업', name: '맛있는 파스타', employmentType: '임시직', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1556910103-1c02745a30bf?w=1200&auto=format&fit=crop&q=85',
    period: '6개월 이상', workTime: '10:00 ~ 21:00', holiday: '주 1회 휴무', address: '부산 해운대구 우동',
    payType: '월급', payAmount: '2,600,000', recruitCurrent: 0, recruitTotal: 2, nationality: '외국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '양식 조리 배우실 분 환영합니다. 설거지 및 재료손질.'
  },
  { 
    id: 9, type: 'posting', category: '기타', name: '청소박사', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1581578731117-104f8a3d46a8?w=1200&auto=format&fit=crop&q=85',
    period: '하루', workTime: '09:00 ~ 13:00', holiday: '해당없음', address: '서울 서초구 방배동',
    payType: '일당', payAmount: '70,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '이사청소 입주청소 인원 급구합니다. 꼼꼼하신 분.',
    matchCounterpartName: '청소팀 이', matchCounterpartAddress: '서울 강서구 화곡동',
  },
  { 
    id: 10, type: 'posting', category: 'IT·디자인', name: '넥스트레벨 게임즈', employmentType: '계약직', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=1200&auto=format&fit=crop&q=85',
    period: '2개월', workTime: '유연 근무', holiday: '자율', address: '경기 성남시 판교',
    payType: '프로젝트', payAmount: '5,000,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '게임 UI/UX 디자인 외주 맡기실 분 찾습니다.'
  },
  
  // --- [추가] 일당 페이지용 샘플 데이터 (매칭중) ---
  { 
    id: 11, type: 'posting', category: '운송·배달', name: '스피드 용달', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1605218427368-35b86121c270?w=1200&auto=format&fit=crop&q=85',
    period: '하루', workTime: '08:00 ~ 12:00', holiday: '무관', address: '서울 강동구 천호동',
    payType: '일당', payAmount: '120,000', recruitCurrent: 1, recruitTotal: 2, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '원룸 이사 보조 구합니다. 짐 같이 날라주실 분.'
  },
  { 
    id: 12, type: 'posting', category: '기타', name: 'K-POP 콘서트', employmentType: '일당', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&auto=format&fit=crop&q=85',
    period: '2일', workTime: '09:00 ~ 18:00', holiday: '없음', address: '서울 송파구 올림픽공원',
    payType: '일당', payAmount: '110,000', recruitCurrent: 5, recruitTotal: 20, nationality: '국적무',
    isMatching: true, status: '매칭중', isUrgent: false, message: '콘서트장 의자 설치 및 철거 알바. 식사 제공.'
  },
  { 
    id: 13, type: 'posting', category: '기타', name: '행복한 농장', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1592323606003-7da962770267?w=1200&auto=format&fit=crop&q=85',
    period: '3일', workTime: '07:00 ~ 16:00', holiday: '없음', address: '경기 여주시 능서면',
    payType: '일당', payAmount: '130,000', recruitCurrent: 2, recruitTotal: 5, nationality: '외국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '고구마 수확 일손 구합니다. 참, 점심 제공. 외국인 환영.'
  },

  // --- [추가] 일당 페이지용 샘플 데이터 (대기중) ---
  { 
    id: 14, type: 'posting', category: '기타', name: 'CJ대한통운', employmentType: '일당', insurance: true, severance: false,
    image: 'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?w=1200&auto=format&fit=crop&q=85',
    period: '하루', workTime: '20:00 ~ 06:00', holiday: '무관', address: '경기 군포시 부곡동',
    payType: '일당', payAmount: '160,000', recruitCurrent: 0, recruitTotal: 10, nationality: '국적무',
    isMatching: false, status: '대기중', isUrgent: true, message: '야간 택배 상하차 분류 작업. 셔틀버스 운행.'
  },
  { 
    id: 15, type: 'posting', category: '건설·현장', name: '삼성반도체 현장', employmentType: '일당', insurance: true, severance: true,
    image: 'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=1200&auto=format&fit=crop&q=85',
    period: '1개월', workTime: '08:00 ~ 17:00', holiday: '일요일', address: '경기 평택시 고덕면',
    payType: '일당', payAmount: '150,000', recruitCurrent: 0, recruitTotal: 5, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '현장 자재 정리 및 신호수. 건설업 기초안전교육 이수자 필수.'
  },
  { 
    id: 16, type: 'posting', category: '요식업', name: '강남웨딩홀', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200&auto=format&fit=crop&q=85',
    period: '주말', workTime: '10:00 ~ 20:00', holiday: '평일', address: '서울 강남구 논현동',
    payType: '일당', payAmount: '100,000', recruitCurrent: 0, recruitTotal: 3, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '주말 예식장 뷔페 접시 치우기 및 설거지. 초보 가능.'
  },
  { 
    id: 17, type: 'posting', category: '아르바이트', name: '홍보세상', employmentType: '아르바이트', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1555447405-4d721f2668e4?w=1200&auto=format&fit=crop&q=85',
    period: '하루', workTime: '13:00 ~ 17:00', holiday: '무관', address: '서울 마포구 홍대입구',
    payType: '일당', payAmount: '50,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: false, message: '길거리 전단지 배포 아르바이트. 밝으신 분 환영.',
    matchCounterpartName: '알바생 한', matchCounterpartAddress: '서울 마포구 서교동',
  },
  { 
    id: 18, type: 'posting', category: '건설·현장', name: '인테리어 철거', employmentType: '일당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1581578017093-cd30fba4e9d5?w=1200&auto=format&fit=crop&q=85',
    period: '2일', workTime: '08:00 ~ 17:00', holiday: '없음', address: '서울 용산구 한남동',
    payType: '일당', payAmount: '140,000', recruitCurrent: 0, recruitTotal: 2, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '상가 내부 철거 보조. 폐기물 운반. 힘쓰는 일.'
  },

  // --- 실시간관제 데모: 심부름(출발→도착 화살표) ---
  {
    id: 201, type: 'posting', category: ERRAND_CATEGORY_CANONICAL, name: `서류 급송 ${ERRAND_CATEGORY_CANONICAL}`, employmentType: '건당', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=1200&auto=format&fit=crop&q=85',
    period: '당일', workTime: '협의', holiday: '무관', address: '서울 종로구 세종대로',
    payType: '건당', payAmount: '15,000', recruitCurrent: 1, recruitTotal: 1, nationality: '내국인',
    isMatching: true, status: '매칭중', isUrgent: true, message: '계약서 서류를 강남까지 전달.',
    errandDepartureRoad: '서울 종로구 세종대로', errandDestinationRoad: '서울 강남구 테헤란로',
    matchCounterpartName: '러너 최', matchCounterpartAddress: '서울 강남구 역삼동',
  },
  // --- 실시간관제: 부동산 / 폐업제품(거래장소) ---
  {
    id: 301, type: 'posting', category: '부동산', name: '강남역 카페 양도', employmentType: '협의', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1501339844612-ac71a4f05bbd?w=1200&auto=format&fit=crop&q=85',
    period: '협의', workTime: '-', holiday: '-', address: '서울 강남구 강남대로 396',
    payType: '권리금', payAmount: '협의', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '유동인구 많은 코너 상가.',
  },
  {
    id: 302, type: 'posting', category: '폐업제품', name: '주방집기 일괄 경매', employmentType: '경매', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1556910103-1c02745a30bf?w=1200&auto=format&fit=crop&q=85',
    period: '3일', workTime: '-', holiday: '-', address: '부산 해운대구 우동',
    tradeLocationAddress: '부산 해운대구 센텀중앙로 97',
    payType: '경매', payAmount: '50,000', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: true, message: '직거래 장소는 센텀시티 인근.',
  },
  {
    id: 303, type: 'posting', category: '부동산', name: '홍대 1층 상가 임대', employmentType: '임대', insurance: false, severance: false,
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200&auto=format&fit=crop&q=85',
    period: '2년', workTime: '-', holiday: '-', address: '서울 마포구 양화로 188',
    payType: '월세', payAmount: '350만', recruitCurrent: 0, recruitTotal: 1, nationality: '내국인',
    isMatching: false, status: '대기중', isUrgent: false, message: '프랜차이즈 입점 가능.',
  },
];

/**
 * [구직자 프로필 데이터]
 * [수정] 모든 구직자 데이터에 age(나이) 필드 추가
 */
export const MOCK_SEEKER_PROFILES = [
  {
    id: 101, type: 'seeker', category: '요식업', name: '김바리', age: 28, employmentType: '정규직 희망', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&h=800&fit=crop&q=85',
    period: '경력 3년', workTime: '오전 근무 선호', holiday: '주말 휴무 희망', address: '서울 마포구 망원동',
    payType: '희망월급', payAmount: '2,500,000', recruitCurrent: 1, recruitTotal: 5,
    isMatching: false, status: '대기중', isUrgent: false, message: '라떼아트 가능합니다. 성실하게 일하겠습니다.'
  },
  {
    id: 102, type: 'seeker', category: '운송·배달', name: '박라이더', age: 34, employmentType: '프리랜서', hasLicense: true, hasCert: false,
    image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&h=800&fit=crop&q=85',
    period: '경력 5년', workTime: '시간 협의', holiday: '연중무휴', address: '서울 관악구 신림동',
    payType: '건별', payAmount: '협의', recruitCurrent: 0, recruitTotal: 10,
    isMatching: true, status: '매칭중', isUrgent: true, message: '신속 정확 배달. 오토바이 보유. 지리 잘 압니다.',
    matchCounterpartName: '쿠팡이츠 송파', matchCounterpartAddress: '서울 송파구 장지동',
  },
  {
    id: 103, type: 'seeker', category: '건설·현장', name: '이목수', age: 45, employmentType: '일용직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=800&h=800&fit=crop&q=85',
    period: '경력 15년', workTime: '07:00 ~ 16:00', holiday: '일요일', address: '경기 수원시 팔달구',
    payType: '희망일당', payAmount: '250,000', recruitCurrent: 2, recruitTotal: 3,
    isMatching: true, status: '매칭중', isUrgent: false, message: '내장 인테리어 전문 목수입니다. 팀 꾸려서도 가능합니다.',
    matchCounterpartName: '현대건설 현장', matchCounterpartAddress: '경기 성남시 분당구',
  },
  {
    id: 104, type: 'seeker', category: '유통·판매', name: '최스마일', age: 22, employmentType: '아르바이트', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=800&h=800&fit=crop&q=85',
    period: '신입', workTime: '주말 근무', holiday: '평일', address: '서울 강동구 천호동',
    payType: '희망시급', payAmount: '10,000', recruitCurrent: 0, recruitTotal: 5,
    isMatching: false, status: '대기중', isUrgent: false, message: '편의점 알바 구합니다. 밝고 인사 잘해요.'
  },
  {
    id: 105, type: 'seeker', category: '교육·강사', name: '정티처', age: 30, employmentType: '계약직', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=800&h=800&fit=crop&q=85',
    period: '경력 2년', workTime: '오후 시간대', holiday: '협의', address: '서울 노원구 중계동',
    payType: '희망시급', payAmount: '30,000', recruitCurrent: 0, recruitTotal: 2,
    isMatching: false, status: '대기중', isUrgent: false, message: '초등 영어 파닉스부터 회화까지 가능합니다. 테솔 보유.'
  },
  {
    id: 106, type: 'seeker', category: '사무·회계', name: '강엑셀', age: 33, employmentType: '정규직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=800&h=800&fit=crop&q=85',
    period: '경력 7년', workTime: '09:00 ~ 18:00', holiday: '주말', address: '경기 고양시 일산',
    payType: '희망연봉', payAmount: '40,000,000', recruitCurrent: 1, recruitTotal: 3,
    isMatching: false, status: '대기중', isUrgent: false, message: '경리/회계 업무 7년차 대리급입니다. 더존 사용 가능.'
  },
  {
    id: 107, type: 'seeker', category: '기타', name: '장지게', age: 41, employmentType: '계약직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=800&h=800&fit=crop&q=85',
    period: '경력 4년', workTime: '주간', holiday: '주말', address: '인천 부평구',
    payType: '희망월급', payAmount: '3,000,000', recruitCurrent: 0, recruitTotal: 2,
    isMatching: false, status: '대기중', isUrgent: false, message: '지게차 운전기능사 보유. 물류센터 경험 다수.'
  },
  {
    id: 108, type: 'seeker', category: '요식업', name: '윤쉐프', age: 39, employmentType: '정규직', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1583195764036-6dc248ac07d9?w=800&h=800&fit=crop&q=85',
    period: '경력 10년', workTime: '협의', holiday: '협의', address: '서울 용산구 이태원',
    payType: '희망연봉', payAmount: '50,000,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '일식 오마카세 실장 경력. 창업 전 경험 쌓고 싶습니다.'
  },
  {
    id: 109, type: 'seeker', category: '기타', name: '송깔끔', age: 52, employmentType: '아르바이트', hasLicense: true, hasCert: false,
    image: 'https://images.unsplash.com/photo-1554151228-14d9def656ec?w=800&h=800&fit=crop&q=85',
    period: '경력 1년', workTime: '오전', holiday: '주말', address: '경기 안양시 평촌',
    payType: '희망시급', payAmount: '13,000', recruitCurrent: 0, recruitTotal: 3,
    isMatching: false, status: '대기중', isUrgent: false, message: '가사도우미/청소 경력 있습니다. 손 빠르고 깔끔해요.'
  },
  {
    id: 110, type: 'seeker', category: 'IT·디자인', name: '한코딩', age: 26, employmentType: '인턴', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=800&h=800&fit=crop&q=85',
    period: '신입', workTime: '09:00 ~ 18:00', holiday: '주말', address: '서울 성동구 성수동',
    payType: '희망월급', payAmount: '2,200,000', recruitCurrent: 2, recruitTotal: 10,
    isMatching: false, status: '대기중', isUrgent: false, message: '프론트엔드 개발자 지망생입니다. React, TS 가능.'
  },

  // --- [추가] 일당 페이지용 구직자 샘플 (매칭중 4건 추가) ---
  {
    id: 111, type: 'seeker', category: '기타', name: '박청소', age: 55, employmentType: '일용직', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1557862921-37829c790f19?w=800&h=800&fit=crop&q=85',
    period: '경력 10년', workTime: '협의', holiday: '협의', address: '서울 은평구 불광동',
    payType: '희망일당', payAmount: '150,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: true, message: '입주청소 팀장 경력 있습니다. 깔끔하게 해드립니다.',
    matchCounterpartName: '청소박사', matchCounterpartAddress: '서울 서초구 방배동',
  },
  {
    id: 112, type: 'seeker', category: '운송·배달', name: '최용달', age: 48, employmentType: '일용직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=800&h=800&fit=crop&q=85',
    period: '경력 20년', workTime: '상시', holiday: '무휴', address: '경기 부천시',
    payType: '희망일당', payAmount: '200,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: true, message: '1톤 트럭 보유. 이사짐, 화물 운송 전문.',
    matchCounterpartName: '스피드 용달', matchCounterpartAddress: '서울 강동구 천호동',
  },
  {
    id: 113, type: 'seeker', category: '건설·현장', name: '정힘찬', age: 32, employmentType: '일용직', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1540569014015-19a7be504e3a?w=800&h=800&fit=crop&q=85',
    period: '신입', workTime: '주간', holiday: '일요일', address: '인천 서구 검단',
    payType: '희망일당', payAmount: '140,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: true, message: '체력 좋습니다. 철거, 곰방, 양중 뭐든 시켜주세요.',
    matchCounterpartName: '삼성반도체 현장', matchCounterpartAddress: '경기 평택시 고덕면',
  },
  {
    id: 114, type: 'seeker', category: '기타', name: '강지게', age: 40, employmentType: '일용직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=800&h=800&fit=crop&q=85',
    period: '경력 7년', workTime: '협의', holiday: '협의', address: '충남 천안시',
    payType: '희망일당', payAmount: '180,000', recruitCurrent: 1, recruitTotal: 1,
    isMatching: true, status: '매칭중', isUrgent: false, message: '지게차 3톤 미만 면허 소지. 물류 창고 경험 다수.'
  },

  // --- [추가] 일당 페이지용 구직자 샘플 (대기중 5건 추가) ---
  {
    id: 115, type: 'seeker', category: '건설·현장', name: '조미장', age: 60, employmentType: '일용직', hasLicense: true, hasCert: true,
    image: 'https://images.unsplash.com/photo-1552058544-f2b08422138a?w=800&h=800&fit=crop&q=85',
    period: '경력 30년', workTime: '07:00 ~ 17:00', holiday: '비오면 쉼', address: '서울 성북구',
    payType: '희망일당', payAmount: '280,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '미장 기술자입니다. 퀄리티 보장합니다.'
  },
  {
    id: 116, type: 'seeker', category: '요식업', name: '이서빙', age: 24, employmentType: '아르바이트', hasLicense: false, hasCert: true,
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&h=800&fit=crop&q=85',
    period: '경력 1년', workTime: '주말', holiday: '평일', address: '서울 종로구',
    payType: '희망일당', payAmount: '100,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '주말 웨딩홀, 뷔페 서빙 알바 구합니다. 보건증 O.'
  },
  {
    id: 117, type: 'seeker', category: '기타', name: '한성실', age: 45, employmentType: '일용직', hasLicense: true, hasCert: false,
    image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&h=800&fit=crop&q=85',
    period: '무관', workTime: '상시', holiday: '없음', address: '경기 의정부시',
    payType: '희망일당', payAmount: '130,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: true, message: '단순 노무, 공장, 청소 가리지 않고 열심히 합니다.'
  },
  {
    id: 118, type: 'seeker', category: '기타', name: '오포장', age: 50, employmentType: '일용직', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=800&h=800&fit=crop&q=85',
    period: '경력 5년', workTime: '주간', holiday: '주말', address: '경기 화성시',
    payType: '희망일당', payAmount: '110,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '공장 단순 조립 및 포장 업무 구합니다. 손 빠릅니다.'
  },
  {
    id: 119, type: 'seeker', category: '운송·배달', name: '김도보', age: 29, employmentType: '아르바이트', hasLicense: false, hasCert: false,
    image: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800&h=800&fit=crop&q=85',
    period: '신입', workTime: '오후', holiday: '무관', address: '서울 강남구',
    payType: '희망일당', payAmount: '80,000', recruitCurrent: 0, recruitTotal: 1,
    isMatching: false, status: '대기중', isUrgent: false, message: '도보 배달, 전단지 배포 등 간단한 업무 찾습니다.'
  }
];

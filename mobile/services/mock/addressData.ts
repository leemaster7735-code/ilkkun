
export interface AddressNode {
  label: string;
  children?: AddressNode[];
}

/**
 * 대한민국 전국 행정구역 데이터 (표준 시/군/구 중심)
 * 1단계: 시/도
 * 2단계: 시/군/구
 * 3단계: 동/읍/면 (필터링은 2단계까지 수행하지만 데이터 구조 유지)
 */
export const KOREA_ADDRESS_DATA: AddressNode[] = [
  {
    label: '서울',
    children: [
      { label: '강남구', children: [{ label: '역삼동' }, { label: '삼성동' }, { label: '청담동' }] },
      { label: '강동구', children: [{ label: '천호동' }, { label: '길동' }] },
      { label: '강북구', children: [{ label: '미아동' }, { label: '번동' }] },
      { label: '강서구', children: [{ label: '화곡동' }, { label: '등촌동' }] },
      { label: '관악구', children: [{ label: '신림동' }, { label: '봉천동' }] },
      { label: '광진구', children: [{ label: '구의동' }, { label: '자양동' }] },
      { label: '구로구', children: [{ label: '구로동' }, { label: '신도림동' }] },
      { label: '금천구', children: [{ label: '가산동' }, { label: '독산동' }] },
      { label: '노원구', children: [{ label: '상계동' }, { label: '중계동' }] },
      { label: '도봉구', children: [{ label: '방학동' }, { label: '창동' }] },
      { label: '동대문구', children: [{ label: '장안동' }, { label: '전농동' }] },
      { label: '동작구', children: [{ label: '사당동' }, { label: '노량진동' }] },
      { label: '마포구', children: [{ label: '상암동' }, { label: '서교동' }] },
      { label: '서대문구', children: [{ label: '신촌동' }, { label: '연희동' }] },
      { label: '서초구', children: [{ label: '서초동' }, { label: '반포동' }] },
      { label: '성동구', children: [{ label: '성수동' }, { label: '행당동' }] },
      { label: '성북구', children: [{ label: '길음동' }, { label: '종암동' }] },
      { label: '송파구', children: [{ label: '잠실동' }, { label: '문정동' }] },
      { label: '양천구', children: [{ label: '목동' }, { label: '신정동' }] },
      { label: '영등포구', children: [{ label: '여의도동' }, { label: '당산동' }] },
      { label: '용산구', children: [{ label: '한남동' }, { label: '이태원동' }] },
      { label: '은평구', children: [{ label: '불광동' }, { label: '응암동' }] },
      { label: '종로구', children: [{ label: '혜화동' }, { label: '평창동' }] },
      { label: '중구', children: [{ label: '명동' }, { label: '을지로' }] },
      { label: '중랑구', children: [{ label: '상봉동' }, { label: '면목동' }] },
    ]
  },
  {
    label: '경기',
    children: [
      { label: '가평군', children: [{ label: '가평읍' }] },
      { label: '고양시 덕양구', children: [{ label: '화정동' }] },
      { label: '고양시 일산동구', children: [{ label: '마두동' }] },
      { label: '고양시 일산서구', children: [{ label: '주엽동' }] },
      { label: '과천시', children: [{ label: '중앙동' }] },
      { label: '광명시', children: [{ label: '철산동' }] },
      { label: '광주시', children: [{ label: '경안동' }] },
      { label: '구리시', children: [{ label: '인창동' }] },
      { label: '군포시', children: [{ label: '산본동' }] },
      { label: '김포시', children: [{ label: '사우동' }] },
      { label: '남양주시', children: [{ label: '금곡동' }] },
      { label: '동두천시', children: [{ label: '생연동' }] },
      { label: '부천시', children: [{ label: '중동' }] },
      { label: '성남시 분당구', children: [{ label: '서현동' }] },
      { label: '성남시 수정구', children: [{ label: '신흥동' }] },
      { label: '성남시 중원구', children: [{ label: '성남동' }] },
      { label: '수원시 권선구', children: [{ label: '세류동' }] },
      { label: '수원시 영통구', children: [{ label: '영통동' }] },
      { label: '수원시 장안구', children: [{ label: '조원동' }] },
      { label: '수원시 팔달구', children: [{ label: '인계동' }] },
      { label: '시흥시', children: [{ label: '정왕동' }] },
      { label: '안산시 단원구', children: [{ label: '고잔동' }] },
      { label: '안산시 상록구', children: [{ label: '본오동' }] },
      { label: '안성시', children: [{ label: '안성동' }] },
      { label: '안양시 동안구', children: [{ label: '평촌동' }] },
      { label: '안양시 만안구', children: [{ label: '안양동' }] },
      { label: '양주시', children: [{ label: '양주동' }] },
      { label: '양평군', children: [{ label: '양평읍' }] },
      { label: '여주시', children: [{ label: '여흥동' }] },
      { label: '연천군', children: [{ label: '연천읍' }] },
      { label: '오산시', children: [{ label: '중앙동' }] },
      { label: '용인시 기흥구', children: [{ label: '신갈동' }] },
      { label: '용인시 수지구', children: [{ label: '풍덕천동' }] },
      { label: '용인시 처인구', children: [{ label: '역북동' }] },
      { label: '의왕시', children: [{ label: '오전동' }] },
      { label: '의정부시', children: [{ label: '의정부동' }, { label: '호원동' }, { label: '장암동' }, { label: '신곡동' }, { label: '송산동' }, { label: '자금동' }, { label: '가능동' }, { label: '녹양동' }] },
      { label: '이천시', children: [{ label: '창전동' }] },
      { label: '파주시', children: [{ label: '금촌동' }] },
      { label: '평택시', children: [{ label: '비전동' }] },
      { label: '포천시', children: [{ label: '포천동' }] },
      { label: '하남시', children: [{ label: '신장동' }] },
      { label: '화성시', children: [{ label: '남양읍' }, { label: '동탄동' }] },
    ]
  },
  {
    label: '인천',
    children: [
      { label: '강화군' }, { label: '계양구' }, { label: '미추홀구' }, { label: '남동구' }, { label: '동구' }, { label: '부평구' }, { label: '서구' }, { label: '연수구' }, { label: '옹진군' }, { label: '중구' }
    ]
  },
  {
    label: '부산',
    children: [
      { label: '강서구' }, { label: '금정구' }, { label: '기장군' }, { label: '남구' }, { label: '동구' }, { label: '동래구' }, { label: '부산진구' }, { label: '북구' }, { label: '사상구' }, { label: '사하구' }, { label: '서구' }, { label: '수영구' }, { label: '연제구' }, { label: '영도구' }, { label: '중구' }, { label: '해운대구' }
    ]
  },
  {
    label: '대구',
    children: [
      { label: '남구' }, { label: '달서구' }, { label: '달성군' }, { label: '동구' }, { label: '북구' }, { label: '서구' }, { label: '수성구' }, { label: '중구' }, { label: '군위군' }
    ]
  },
  {
    label: '광주',
    children: [
      { label: '광산구' }, { label: '남구' }, { label: '동구' }, { label: '북구' }, { label: '서구' }
    ]
  },
  {
    label: '대전',
    children: [
      { label: '대덕구' }, { label: '동구' }, { label: '서구' }, { label: '유성구' }, { label: '중구' }
    ]
  },
  {
    label: '울산',
    children: [
      { label: '남구' }, { label: '동구' }, { label: '북구' }, { label: '울주군' }, { label: '중구' }
    ]
  },
  {
    label: '세종',
    children: [
      { label: '세종시' }
    ]
  },
  {
    label: '강원',
    children: [
      { label: '강릉시' }, { label: '고성군' }, { label: '동해시' }, { label: '삼척시' }, { label: '속초시' }, { label: '양구군' }, { label: '양양군' }, { label: '영월군' }, { label: '원주시' }, { label: '인제군' }, { label: '정선군' }, { label: '철원군' }, { label: '춘천시' }, { label: '태백시' }, { label: '평창군' }, { label: '홍천군' }, { label: '화천군' }, { label: '횡성군' }
    ]
  },
  {
    label: '충북',
    children: [
      { label: '괴산군' }, { label: '단양군' }, { label: '보은군' }, { label: '영동군' }, { label: '옥천군' }, { label: '음성군' }, { label: '제천시' }, { label: '증평군' }, { label: '진천군' }, { label: '청주시 상당구' }, { label: '청주시 서원구' }, { label: '청주시 흥덕구' }, { label: '청주시 청원구' }, { label: '충주시' }
    ]
  },
  {
    label: '충남',
    children: [
      { label: '계룡시' }, { label: '공주시' }, { label: '금산군' }, { label: '논산시' }, { label: '당진시' }, { label: '보령시' }, { label: '부여군' }, { label: '서산시' }, { label: '서천군' }, { label: '아산시' }, { label: '예산군' }, { label: '천안시 동남구' }, { label: '천안시 서북구' }, { label: '청양군' }, { label: '태안군' }, { label: '홍성군' }
    ]
  },
  {
    label: '전북',
    children: [
      { label: '고창군' }, { label: '군산시' }, { label: '김제시' }, { label: '남원시' }, { label: '무주군' }, { label: '부안군' }, { label: '순창군' }, { label: '완주군' }, { label: '익산시' }, { label: '임실군' }, { label: '장수군' }, { label: '전주시 덕진구' }, { label: '전주시 완산구' }, { label: '정읍시' }, { label: '진안군' }
    ]
  },
  {
    label: '전남',
    children: [
      { label: '강진군' }, { label: '고흥군' }, { label: '곡성군' }, { label: '광양시' }, { label: '구례군' }, { label: '나주시' }, { label: '담양군' }, { label: '목포시' }, { label: '무안군' }, { label: '보성군' }, { label: '순천시' }, { label: '신안군' }, { label: '여수시' }, { label: '영광군' }, { label: '영암군' }, { label: '완도군' }, { label: '장성군' }, { label: '장흥군' }, { label: '진도군' }, { label: '함평군' }, { label: '해남군' }, { label: '화순군' }
    ]
  },
  {
    label: '경북',
    children: [
      { label: '경산시' }, { label: '경주시' }, { label: '고령군' }, { label: '구미시' }, { label: '김천시' }, { label: '문경시' }, { label: '봉화군' }, { label: '상주시' }, { label: '성주군' }, { label: '안동시' }, { label: '영덕군' }, { label: '영양군' }, { label: '영주시' }, { label: '영천시' }, { label: '예천군' }, { label: '울릉군' }, { label: '울진군' }, { label: '의성군' }, { label: '청도군' }, { label: '청송군' }, { label: '칠곡군' }, { label: '포항시 남구' }, { label: '포항시 북구' }
    ]
  },
  {
    label: '경남',
    children: [
      { label: '거제시' }, { label: '거창군' }, { label: '고성군' }, { label: '김해시' }, { label: '남해군' }, { label: '밀양시' }, { label: '사천시' }, { label: '산청군' }, { label: '양산시' }, { label: '의령군' }, { label: '진주시' }, { label: '창녕군' }, { label: '창원시 마산합포구' }, { label: '창원시 마산회원구' }, { label: '창원시 성산구' }, { label: '창원시 의창구' }, { label: '창원시 진해구' }, { label: '통영시' }, { label: '하동군' }, { label: '함안군' }, { label: '함양군' }, { label: '합천군' }
    ]
  },
  {
    label: '제주',
    children: [
      { label: '서귀포시' }, { label: '제주시' }
    ]
  },
];

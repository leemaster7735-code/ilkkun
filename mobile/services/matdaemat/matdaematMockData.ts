/**
 * 맛대맛 목업 데이터 — 피자·치킨·야식 각 6개, 도깨비할인·오픈상점 각 6개.
 */
import type { DirectSettlementConfig } from './directSettlement';
import { matchMdmMenuCategory, type MdmMenuCategory } from './mdmMenuCategories';
export const FOOD_PHOTO = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?w=480&h=480&fit=crop&q=80&auto=format`;

const FOOD = FOOD_PHOTO;

export type MdmDeliveryFeeKind = 'free' | 'amount' | 'auto';
export type MdmStoreCategory = '피자' | '치킨' | '야식';
export type MdmSearchFilter = MdmStoreCategory | '도깨비할인' | '오픈상점';

export interface MdmMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
}

export interface MdmTickerItem {
  id: string;
  storeName: string;
  badge: string;
  desc: string;
  rating: number;
  reviews: number;
  etaMin: number;
  deliveryFee: number;
  deliveryFeeKind: MdmDeliveryFeeKind;
  image: string;
  menuName?: string;
  menuPrice?: number;
}

export interface MdmStore {
  id: string;
  name: string;
  category: MdmStoreCategory;
  rating: number;
  reviews: number;
  etaMin: number;
  deliveryFee: number;
  deliveryFeeKind: MdmDeliveryFeeKind;
  minOrder: number;
  signatureMenu: string;
  price: number;
  image: string;
  tags: string[];
  settlement: DirectSettlementConfig;
}

/** @deprecated MdmStore 사용 */
export type PizzaStore = MdmStore;

function settlement(id: string, pg: DirectSettlementConfig['pgProvider'], holder: string): DirectSettlementConfig {
  return {
    merchantId: `MID_${id}`,
    pgProvider: pg,
    pgClientKey: `test_ck_${id.toLowerCase()}`,
    settlementAccount: { bank: '국민', accountMasked: '1234-**-**89', holder },
    bypassPlatformLedger: true,
  };
}


const PIZZA_DEFS: Omit<MdmStore, 'id' | 'category' | 'settlement'>[] = [
  { name: '나폴리 화덕피자', rating: 4.9, reviews: 2310, etaMin: 28, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 15000, signatureMenu: '마르게리타', price: 18900, image: FOOD('1513104890138-7c749659a591'), tags: ['화덕', '무료배달'] },
  { name: '슈퍼 페퍼로니', rating: 4.8, reviews: 1875, etaMin: 32, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 12000, signatureMenu: '더블 페퍼로니', price: 21500, image: FOOD('1565299624946-b28f40a0ae38'), tags: ['치즈폭발'] },
  { name: '치즈 인 더 스카이', rating: 4.7, reviews: 1340, etaMin: 25, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 14000, signatureMenu: '4치즈 고르곤졸라', price: 23900, image: FOOD('1574071318508-1cdbab80d002'), tags: ['고르곤졸라'] },
  { name: '시카고 딥디쉬', rating: 4.6, reviews: 980, etaMin: 38, deliveryFee: 3000, deliveryFeeKind: 'auto', minOrder: 18000, signatureMenu: '미트러버 딥디쉬', price: 26900, image: FOOD('1593504049359-74330189a345'), tags: ['딥디쉬'] },
  { name: '비건 가든 피자', rating: 4.5, reviews: 612, etaMin: 30, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 16000, signatureMenu: '가든 베지테리언', price: 19900, image: FOOD('1571066811602-716837d681de'), tags: ['비건'] },
  { name: '로마 스트릿 피자', rating: 4.4, reviews: 540, etaMin: 27, deliveryFee: 2500, deliveryFeeKind: 'amount', minOrder: 13000, signatureMenu: '프로슈토 피자', price: 20500, image: FOOD('1628845776190-602b813a7a1f'), tags: ['얇은도우'] },
];

const CHICKEN_DEFS: Omit<MdmStore, 'id' | 'category' | 'settlement'>[] = [
  { name: '바삭 치킨하우스', rating: 4.9, reviews: 2100, etaMin: 30, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 14000, signatureMenu: '후라이드', price: 18000, image: FOOD('1626080825203-4d3724b1b792'), tags: ['후라이드'] },
  { name: '불꽃 양념치킨', rating: 4.8, reviews: 1650, etaMin: 35, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 15000, signatureMenu: '양념통닭', price: 19500, image: FOOD('1608035294360-4110825a5c2b'), tags: ['양념'] },
  { name: '황금빛 통닭', rating: 4.7, reviews: 890, etaMin: 28, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 12000, signatureMenu: '간장치킨', price: 17500, image: FOOD('1598107008904-8b747795dc8e'), tags: ['간장'] },
  { name: '크리스피 윙', rating: 4.6, reviews: 720, etaMin: 32, deliveryFee: 2500, deliveryFeeKind: 'auto', minOrder: 13000, signatureMenu: '허니버터윙', price: 21000, image: FOOD('1567620905732-2d4ec1ab1dbc'), tags: ['윙'] },
  { name: '치킨마을', rating: 4.5, reviews: 560, etaMin: 40, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 16000, signatureMenu: '순살치킨', price: 18800, image: FOOD('1631459099769-ea801687cef9'), tags: ['순살'] },
  { name: '오븐 로스트 치킨', rating: 4.4, reviews: 430, etaMin: 45, deliveryFee: 3000, deliveryFeeKind: 'amount', minOrder: 18000, signatureMenu: '통구이', price: 22900, image: FOOD('1599482157463-27c6bb4914b0'), tags: ['오븐'] },
];

const LATE_DEFS: Omit<MdmStore, 'id' | 'category' | 'settlement'>[] = [
  { name: '달빛 포차', rating: 4.8, reviews: 920, etaMin: 35, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 12000, signatureMenu: '모듬구이', price: 24000, image: FOOD('1558030006-450675393462'), tags: ['야식'] },
  { name: '심야 떡볶이', rating: 4.7, reviews: 780, etaMin: 25, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 10000, signatureMenu: '로제떡볶이', price: 8900, image: FOOD('1635363638580-c2809d049eee'), tags: ['분식'] },
  { name: '야식 마차', rating: 4.6, reviews: 650, etaMin: 30, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 15000, signatureMenu: '족발+보쌈', price: 32000, image: FOOD('1544025162-d76694265947'), tags: ['족발'] },
  { name: '불타는 곱창', rating: 4.5, reviews: 510, etaMin: 38, deliveryFee: 2500, deliveryFeeKind: 'auto', minOrder: 14000, signatureMenu: '소곱창', price: 18500, image: FOOD('1555396273-367ea4eb4db5'), tags: ['곱창'] },
  { name: '새벽 라면공방', rating: 4.4, reviews: 380, etaMin: 22, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 8000, signatureMenu: '차돌라면', price: 9900, image: FOOD('1557872943-16a5ac26437e'), tags: ['라면'] },
  { name: '밤의 핫도그', rating: 4.3, reviews: 290, etaMin: 20, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '치즈핫도그', price: 6500, image: FOOD('1525351484163-7529414344d8'), tags: ['핫도그'] },
];

function buildStores(
  prefix: string,
  category: MdmStoreCategory,
  defs: Omit<MdmStore, 'id' | 'category' | 'settlement'>[],
): MdmStore[] {
  return defs.map((d, i) => ({
    ...d,
    id: `${prefix}${i + 1}`,
    category,
    settlement: settlement(`${prefix}${i + 1}`, i % 2 === 0 ? 'tosspayments' : 'nicepay', d.name),
  }));
}

/** @internal 메뉴판 카테고리 샘플 상점 빌더 */
export function buildMdmStores(
  prefix: string,
  category: MdmStoreCategory,
  defs: Omit<MdmStore, 'id' | 'category' | 'settlement'>[],
): MdmStore[] {
  return buildStores(prefix, category, defs);
}

type MenuStoreDef = Omit<MdmStore, 'id' | 'category' | 'settlement'>;

const MDM_MENU_CATEGORY_INTERNAL: Record<MdmMenuCategory, MdmStoreCategory> = {
  한식: '야식',
  중식: '야식',
  일식: '야식',
  양식: '피자',
  치킨: '치킨',
  피자: '피자',
  분식: '야식',
  '족발·보쌈': '야식',
  패스트푸드: '야식',
  카페: '야식',
  '도시락·죽': '야식',
};

const MDM_MENU_CATEGORY_STORE_COUNT = 5;

const MDM_MENU_CATEGORY_STORE_DEFS: Record<MdmMenuCategory, MenuStoreDef[]> = {
  한식: [
    { name: '할머니 솥밥', rating: 4.9, reviews: 1820, etaMin: 28, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 12000, signatureMenu: '제육솥밥', price: 9500, image: FOOD('1546069901-ba9aba7d3b9a'), tags: ['솥밥'] },
    { name: '고향 백반', rating: 4.8, reviews: 1340, etaMin: 32, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 10000, signatureMenu: '된장찌개 정식', price: 8900, image: FOOD('1555396273-367ea4eb4db5'), tags: ['백반'] },
    { name: '맛있는 김치찌개', rating: 4.7, reviews: 980, etaMin: 25, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '김치찌개', price: 8000, image: FOOD('1557872943-16a5ac26437e'), tags: ['찌개'] },
    { name: '한옥 비빔밥', rating: 4.6, reviews: 760, etaMin: 27, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9500, signatureMenu: '전주비빔밥', price: 9200, image: FOOD('1512621776951-a57141f2eefd'), tags: ['비빔밥'] },
    { name: '시골 순두부', rating: 4.5, reviews: 540, etaMin: 24, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 8000, signatureMenu: '순두부찌개', price: 7800, image: FOOD('1547592166010-23ac162a84a6'), tags: ['순두부'] },
  ],
  중식: [
    { name: '행운 반점', rating: 4.9, reviews: 2100, etaMin: 30, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 12000, signatureMenu: '짜장면', price: 7000, image: FOOD('1585032226651-759b368d7246'), tags: ['중식'] },
    { name: '황금 용', rating: 4.8, reviews: 1560, etaMin: 35, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 15000, signatureMenu: '탕수육', price: 14000, image: FOOD('1525758915060-8c7a5a9f2b2e'), tags: ['탕수육'] },
    { name: '마라향', rating: 4.7, reviews: 890, etaMin: 28, deliveryFee: 2500, deliveryFeeKind: 'amount', minOrder: 13000, signatureMenu: '마라탕', price: 12000, image: FOOD('1563379926896-050717c8a0b9'), tags: ['마라'] },
    { name: '북경 만두', rating: 4.6, reviews: 620, etaMin: 26, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 11000, signatureMenu: '군만두', price: 6500, image: FOOD('1585032226651-759b368d7246'), tags: ['만두'] },
    { name: '양꼬치 거리', rating: 4.5, reviews: 480, etaMin: 38, deliveryFee: 3000, deliveryFeeKind: 'auto', minOrder: 16000, signatureMenu: '양꼬치 세트', price: 18000, image: FOOD('1558030006-450675393462'), tags: ['양꼬치'] },
  ],
  일식: [
    { name: '교토 라멘', rating: 4.9, reviews: 1650, etaMin: 28, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 11000, signatureMenu: '돈코츠라멘', price: 11000, image: FOOD('1557872943-16a5ac26437e'), tags: ['라멘'] },
    { name: '한강 스시', rating: 4.8, reviews: 1240, etaMin: 35, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 15000, signatureMenu: '모듬초밥', price: 15000, image: FOOD('1579584425555-c3ce17fd4351'), tags: ['초밥'] },
    { name: '오사카 돈까스', rating: 4.7, reviews: 720, etaMin: 30, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 12000, signatureMenu: '치즈돈까스', price: 10500, image: FOOD('1608035294360-4110825a5c2b'), tags: ['돈까스'] },
    { name: '사쿠라 우동', rating: 4.6, reviews: 580, etaMin: 22, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '온우동', price: 8500, image: FOOD('1557872943-16a5ac26437e'), tags: ['우동'] },
    { name: '도쿄 덮밥', rating: 4.5, reviews: 430, etaMin: 26, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 10000, signatureMenu: '규동', price: 9800, image: FOOD('1546069901-ba9aba7d3b9a'), tags: ['덮밥'] },
  ],
  양식: [
    { name: '파스타 공방', rating: 4.9, reviews: 1420, etaMin: 32, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 14000, signatureMenu: '크림파스타', price: 13500, image: FOOD('1621996346565-1297eb635d27'), tags: ['파스타'] },
    { name: '스테이크 하우스', rating: 4.8, reviews: 980, etaMin: 38, deliveryFee: 3000, deliveryFeeKind: 'auto', minOrder: 18000, signatureMenu: '등심스테이크', price: 22000, image: FOOD('1544025162-d76694265947'), tags: ['스테이크'] },
    { name: '브런치 405', rating: 4.7, reviews: 650, etaMin: 26, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 12000, signatureMenu: '브런치세트', price: 14500, image: FOOD('1525351484163-7529414344d8'), tags: ['브런치'] },
    { name: '리조또 키친', rating: 4.6, reviews: 520, etaMin: 30, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 13000, signatureMenu: '버섯리조또', price: 12800, image: FOOD('1621996346565-1297eb635d27'), tags: ['리조또'] },
    { name: '프렌치 비스트로', rating: 4.5, reviews: 390, etaMin: 34, deliveryFee: 2500, deliveryFeeKind: 'amount', minOrder: 15000, signatureMenu: '비프 스튜', price: 16800, image: FOOD('1544025162-d76694265947'), tags: ['비스트로'] },
  ],
  치킨: CHICKEN_DEFS.slice(0, MDM_MENU_CATEGORY_STORE_COUNT),
  피자: PIZZA_DEFS.slice(0, MDM_MENU_CATEGORY_STORE_COUNT),
  분식: [
    { name: '심야 떡볶이', rating: 4.8, reviews: 1120, etaMin: 22, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 8000, signatureMenu: '로제떡볶이', price: 8900, image: FOOD('1635363638580-c2809d049eee'), tags: ['떡볶이'] },
    { name: '한끼뚝딱 김밥천국', rating: 4.7, reviews: 860, etaMin: 18, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 7000, signatureMenu: '참치김밥', price: 3500, image: FOOD('1555396273-367ea4eb4db5'), tags: ['김밥'] },
    { name: '바삭 튀김천국', rating: 4.6, reviews: 540, etaMin: 20, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '모듬튀김', price: 7500, image: FOOD('1567620905732-2d4ec1ab1dbc'), tags: ['튀김'] },
    { name: '국물 떡볶이', rating: 4.5, reviews: 420, etaMin: 19, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 7500, signatureMenu: '즉떡 세트', price: 8200, image: FOOD('1635363638580-c2809d049eee'), tags: ['즉떡'] },
    { name: '분식왕 라면', rating: 4.4, reviews: 310, etaMin: 16, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 7000, signatureMenu: '라볶이', price: 6900, image: FOOD('1557872943-16a5ac26437e'), tags: ['라볶이'] },
  ],
  '족발·보쌈': [
    { name: '야식 마차', rating: 4.9, reviews: 920, etaMin: 35, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 15000, signatureMenu: '족발+보쌈', price: 32000, image: FOOD('1544025162-d76694265947'), tags: ['족발'] },
    { name: '왕족발 본점', rating: 4.8, reviews: 780, etaMin: 38, deliveryFee: 2500, deliveryFeeKind: 'auto', minOrder: 18000, signatureMenu: '매운족발', price: 28000, image: FOOD('1558030006-450675393462'), tags: ['매운맛'] },
    { name: '할머니 보쌈', rating: 4.7, reviews: 610, etaMin: 32, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 14000, signatureMenu: '수육보쌈', price: 26000, image: FOOD('1599482157463-27c6bb4914b0'), tags: ['보쌈'] },
    { name: '불타는 족발', rating: 4.6, reviews: 490, etaMin: 36, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 15000, signatureMenu: '불족발', price: 27000, image: FOOD('1544025162-d76694265947'), tags: ['불족발'] },
    { name: '맛있는 순대국', rating: 4.5, reviews: 360, etaMin: 28, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 12000, signatureMenu: '순대국밥', price: 9000, image: FOOD('1555396273-367ea4eb4db5'), tags: ['순대'] },
  ],
  패스트푸드: [
    { name: '도깨비 버거', rating: 4.8, reviews: 1340, etaMin: 22, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '치즈버거', price: 8900, image: FOOD('1568901346375-23c9450c58cd'), tags: ['버거'] },
    { name: '밤의 핫도그', rating: 4.6, reviews: 480, etaMin: 20, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '치즈핫도그', price: 6500, image: FOOD('1525351484163-7529414344d8'), tags: ['핫도그'] },
    { name: '크리스피 감자', rating: 4.5, reviews: 390, etaMin: 18, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 8000, signatureMenu: '감자튀김 세트', price: 5900, image: FOOD('1573080495648-148c94fd0a0a'), tags: ['감자'] },
    { name: '더블 패티', rating: 4.4, reviews: 320, etaMin: 21, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9500, signatureMenu: '더블버거', price: 9900, image: FOOD('1568901346375-23c9450c58cd'), tags: ['버거'] },
    { name: '치킨너겟킹', rating: 4.3, reviews: 280, etaMin: 19, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 8500, signatureMenu: '너겟 세트', price: 7200, image: FOOD('1573080495648-148c94fd0a0a'), tags: ['너겟'] },
  ],
  카페: [
    { name: '달콤 커피', rating: 4.9, reviews: 1560, etaMin: 18, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 8000, signatureMenu: '아메리카노', price: 4500, image: FOOD('1495474473867-4d7168a66a04'), tags: ['커피'] },
    { name: '수제 디저트', rating: 4.8, reviews: 920, etaMin: 22, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 10000, signatureMenu: '티라미수', price: 6500, image: FOOD('1578985545062-c599dcd4d2ab'), tags: ['디저트'] },
    { name: '그린 티하우스', rating: 4.7, reviews: 640, etaMin: 20, deliveryFee: 0, deliveryFeeKind: 'free', minOrder: 9000, signatureMenu: '말차라떼', price: 5500, image: FOOD('1541167874914-7a7a0a85f7bb'), tags: ['말차'] },
    { name: '베이커리 모닝', rating: 4.6, reviews: 510, etaMin: 19, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 8500, signatureMenu: '크로와상 세트', price: 6800, image: FOOD('1578985545062-c599dcd4d2ab'), tags: ['베이커리'] },
    { name: '로스팅 랩', rating: 4.5, reviews: 380, etaMin: 17, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 7500, signatureMenu: '콜드브루', price: 5200, image: FOOD('1495474473867-4d7168a66a04'), tags: ['콜드브루'] },
  ],
  '도시락·죽': [
    { name: '든든 도시락', rating: 4.8, reviews: 880, etaMin: 25, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 9000, signatureMenu: '불고기 도시락', price: 8500, image: FOOD('1546069901-ba9aba7d3b9a'), tags: ['도시락'] },
    { name: '할머니 죽', rating: 4.7, reviews: 620, etaMin: 22, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 8000, signatureMenu: '전복죽', price: 9000, image: FOOD('1547592166010-23ac162a84a6'), tags: ['죽'] },
    { name: '건강 샐러드박스', rating: 4.6, reviews: 410, etaMin: 24, deliveryFee: 2000, deliveryFeeKind: 'amount', minOrder: 10000, signatureMenu: '닭가슴살 박스', price: 9900, image: FOOD('1512621776951-a57141f2eefd'), tags: ['샐러드'] },
    { name: '점심 도시락', rating: 4.5, reviews: 340, etaMin: 21, deliveryFee: 1500, deliveryFeeKind: 'amount', minOrder: 8500, signatureMenu: '제육 도시락', price: 8200, image: FOOD('1546069901-ba9aba7d3b9a'), tags: ['도시락'] },
    { name: '죽이 좋아', rating: 4.4, reviews: 290, etaMin: 20, deliveryFee: 1000, deliveryFeeKind: 'amount', minOrder: 7500, signatureMenu: '야채죽', price: 7800, image: FOOD('1547592166010-23ac162a84a6'), tags: ['죽'] },
  ],
};

const MDM_MENU_CATEGORY_PREFIX: Record<MdmMenuCategory, string> = {
  한식: 'mc-hs',
  중식: 'mc-ch',
  일식: 'mc-jp',
  양식: 'mc-ws',
  치킨: 'mc-ck',
  피자: 'mc-pz',
  분식: 'mc-bs',
  '족발·보쌈': 'mc-jb',
  패스트푸드: 'mc-ff',
  카페: 'mc-cf',
  '도시락·죽': 'mc-lb',
};

export const MDM_MENU_CATEGORY_STORES: Record<MdmMenuCategory, MdmStore[]> = Object.fromEntries(
  (Object.keys(MDM_MENU_CATEGORY_STORE_DEFS) as MdmMenuCategory[]).map((cat) => [
    cat,
    buildStores(MDM_MENU_CATEGORY_PREFIX[cat], MDM_MENU_CATEGORY_INTERNAL[cat], MDM_MENU_CATEGORY_STORE_DEFS[cat]),
  ]),
) as Record<MdmMenuCategory, MdmStore[]>;

export const ALL_MENU_CATEGORY_SAMPLE_STORES: MdmStore[] = Object.values(MDM_MENU_CATEGORY_STORES).flat();

export function getMdmStoresForMenuCategory(category: MdmMenuCategory): MdmStore[] {
  return MDM_MENU_CATEGORY_STORES[category] ?? [];
}

export function findMenuCategorySampleStore(storeId: string): MdmStore | undefined {
  return ALL_MENU_CATEGORY_SAMPLE_STORES.find((s) => s.id === storeId);
}

export const PIZZA_STORES = buildStores('pz', '피자', PIZZA_DEFS);
export const CHICKEN_STORES = buildStores('ck', '치킨', CHICKEN_DEFS);
export const LATE_NIGHT_STORES = buildStores('ln', '야식', LATE_DEFS);
export const ALL_MDM_STORES = [...PIZZA_STORES, ...CHICKEN_STORES, ...LATE_NIGHT_STORES];

/** 상단 — 도깨비 할인 6개 */
export const DOKKAEBI_DEALS: MdmTickerItem[] = [
  { id: 'dk1', storeName: '행운 반점', badge: '40%', desc: '오늘 23:59까지', rating: 4.8, reviews: 1240, etaMin: 28, deliveryFee: 0, deliveryFeeKind: 'free', image: FOOD('1585032226651-759b368d7246'), menuName: '짜장면', menuPrice: 7000 },
  { id: 'dk2', storeName: '도깨비 버거', badge: '25%', desc: '선착순 100명', rating: 4.9, reviews: 890, etaMin: 22, deliveryFee: 2000, deliveryFeeKind: 'amount', image: FOOD('1568901346375-23c9450c58cd'), menuName: '치즈버거', menuPrice: 8900 },
  { id: 'dk3', storeName: '한강 스시', badge: '30%', desc: '내일까지', rating: 4.7, reviews: 650, etaMin: 35, deliveryFee: 0, deliveryFeeKind: 'free', image: FOOD('1579584425555-c3ce17fd4351'), menuName: '모듬초밥', menuPrice: 15000 },
  { id: 'dk4', storeName: '불꽃 떡볶이', badge: '35%', desc: '저녁 한정', rating: 4.6, reviews: 520, etaMin: 25, deliveryFee: 1500, deliveryFeeKind: 'amount', image: FOOD('1635363638580-c2809d049eee'), menuName: '로제떡볶이', menuPrice: 8500 },
  { id: 'dk5', storeName: '야식 마차', badge: '20%', desc: '심야 할인', rating: 4.5, reviews: 410, etaMin: 38, deliveryFee: 0, deliveryFeeKind: 'auto', image: FOOD('1558030006-450675393462'), menuName: '모듬구이', menuPrice: 22000 },
  { id: 'dk6', storeName: '황금 치킨', badge: '18%', desc: '밤 10시까지', rating: 4.8, reviews: 980, etaMin: 32, deliveryFee: 2500, deliveryFeeKind: 'amount', image: FOOD('1626080825203-4d3724b1b792'), menuName: '후라이드', menuPrice: 17000 },
];

/** 하단 — 오픈 상점 6개 */
export const OPEN_STORES: MdmTickerItem[] = [
  { id: 'op1', storeName: '한끼뚝딱 김밥천국', badge: 'NEW', desc: '오늘 오픈 · 리뷰 이벤트', rating: 4.6, reviews: 42, etaMin: 18, deliveryFee: 1000, deliveryFeeKind: 'amount', image: FOOD('1555396273-367ea4eb4db5'), menuName: '참치김밥', menuPrice: 3500 },
  { id: 'op2', storeName: '그린샐러드 하우스', badge: 'NEW', desc: '첫 주문 15%', rating: 4.8, reviews: 28, etaMin: 24, deliveryFee: 0, deliveryFeeKind: 'free', image: FOOD('1512621776951-a57141f2eefd'), menuName: '닭가슴살샐러드', menuPrice: 9900 },
  { id: 'op3', storeName: '달빛 포차', badge: 'NEW', desc: '야식 전문 · 포장 10%', rating: 4.5, reviews: 15, etaMin: 35, deliveryFee: 2000, deliveryFeeKind: 'amount', image: FOOD('1544025162-d76694265947'), menuName: '모듬구이', menuPrice: 24000 },
  { id: 'op4', storeName: '교토 라멘', badge: 'NEW', desc: '오픈 기념 무료배달', rating: 4.7, reviews: 36, etaMin: 30, deliveryFee: 0, deliveryFeeKind: 'free', image: FOOD('1557872943-16a5ac26437e'), menuName: '돈코츠라멘', menuPrice: 11000 },
  { id: 'op5', storeName: '브런치 405', badge: 'NEW', desc: '주말 한정 세트', rating: 4.9, reviews: 19, etaMin: 26, deliveryFee: 1500, deliveryFeeKind: 'auto', image: FOOD('1525351484163-7529414344d8'), menuName: '브런치세트', menuPrice: 14500 },
  { id: 'op6', storeName: 'bbq', badge: 'NEW', desc: '오픈 1+1', rating: 4.6, reviews: 22, etaMin: 40, deliveryFee: 3000, deliveryFeeKind: 'amount', image: FOOD('1599482157463-27c6bb4914b0'), menuName: '바베큐플atter', menuPrice: 28000 },
];

export type MdmSearchResult =
  | { kind: 'stores'; label: string; stores: MdmStore[] }
  | { kind: 'ticker'; label: string; items: MdmTickerItem[] };

const FILTER_ALIASES: Record<string, MdmSearchFilter> = {
  피자: '피자',
  pizza: '피자',
  치킨: '치킨',
  chicken: '치킨',
  야식: '야식',
  도깨비할인: '도깨비할인',
  도깨비: '도깨비할인',
  오픈상점: '오픈상점',
  오픈: '오픈상점',
};

export function resolveMdmFilter(raw: string): MdmSearchFilter | null {
  const q = raw.trim().toLowerCase();
  if (!q) return null;
  for (const [key, val] of Object.entries(FILTER_ALIASES)) {
    if (q.includes(key.toLowerCase())) return val;
  }
  return null;
}

const GENERIC_EXTRA_MENU_NAMES: [string, string, string, string] = ['인기 세트', '사이드 메뉴', '음료 추가', '포장 할인 세트'];
const GENERIC_EXTRA_MENU_PHOTOS: [string, string, string, string] = [
  '1635363638580-c2809d049eee',
  '1525351484163-7529414344d8',
  '1573080495648-148c94fd0a0a',
  '1495474473867-4d7168a66a04',
];

export function searchMdmByFilter(raw: string): MdmSearchResult {
  const menuCat = matchMdmMenuCategory(raw);
  if (menuCat) {
    return { kind: 'stores', label: menuCat, stores: getMdmStoresForMenuCategory(menuCat) };
  }
  const filter = resolveMdmFilter(raw);
  if (filter === '도깨비할인') {
    return { kind: 'ticker', label: '도깨비할인', items: DOKKAEBI_DEALS };
  }
  if (filter === '오픈상점') {
    return { kind: 'ticker', label: '오픈상점', items: OPEN_STORES };
  }
  if (filter === '피자') {
    return { kind: 'stores', label: '피자', stores: [...PIZZA_STORES].sort((a, b) => b.rating - a.rating) };
  }
  if (filter === '치킨') {
    return { kind: 'stores', label: '치킨', stores: [...CHICKEN_STORES].sort((a, b) => b.rating - a.rating) };
  }
  if (filter === '야식') {
    return { kind: 'stores', label: '야식', stores: [...LATE_NIGHT_STORES].sort((a, b) => b.rating - a.rating) };
  }
  const q = raw.trim().toLowerCase().replace(/\s+/g, '');
  const matched = ALL_MDM_STORES.filter((s) => {
    const nameStr = s.name.toLowerCase().replace(/\s+/g, '');
    const catStr = s.category.toLowerCase().replace(/\s+/g, '');
    const sigStr = s.signatureMenu.toLowerCase().replace(/\s+/g, '');
    return (
      nameStr.includes(q) ||
      catStr.includes(q) ||
      s.tags.some((t) => t.toLowerCase().replace(/\s+/g, '').includes(q)) ||
      sigStr.includes(q)
    );
  }).sort((a, b) => b.rating - a.rating);
  return { kind: 'stores', label: raw.trim() || '검색', stores: matched };
}

/** @deprecated searchMdmByFilter 사용 */
export function searchPizzaStores(query: string): MdmStore[] {
  const r = searchMdmByFilter(query);
  return r.kind === 'stores' ? r.stores : [];
}

const EXTRA_MENU_NAMES: Record<MdmStoreCategory, [string, string, string, string]> = {
  피자: ['콤비네이션 L', '불고기 피자 M', '페퍼로니 M', '감자튀김'],
  치킨: ['양념반후라이드반', '치킨무 세트', '순살스낵', '콜라 1.25L'],
  야식: ['곱창볶음', '계란찜 추가', '공기밥', '음료 선택'],
};

const EXTRA_MENU_PHOTOS: Record<MdmStoreCategory, [string, string, string, string]> = {
  피자: ['1565299624946-b28f40a0ae38', '1574071318508-1cdbab80d002', '1593504049359-74330189a345', '1573080495648-148c94fd0a0a'],
  치킨: ['1608035294360-4110825a5c2b', '1567620905732-2d4ec1ab1dbc', '1631459099769-ea801687cef9', '1495474473867-4d7168a66a04'],
  야식: ['1555396273-367ea4eb4db5', '1557872943-16a5ac26437e', '1546069901-ba9aba7d3b9a', '1573080495648-148c94fd0a0a'],
};

const TICKER_EXTRA_NAMES: [string, string, string, string][] = [
  ['세트 A', '세트 B', '세트 C', '사이드 추가'],
  ['특선 도시락', '음료 추가', '디저트', '포장 할인'],
  ['사이드 메뉴', '디저트', '음료 세트', '2인 구성'],
  ['매콤 세트', '콜라 세트', '사이드 추가', '런치 특가'],
  ['2인 세트', '포장 할인', '음료 추가', '디저트'],
  ['런치 세트', '저녁 세트', '사이드 메뉴', '음료 선택'],
];

const MENU_DESC_TEMPLATES: [string, string, string, string, string] = [
  '신선한 재료로 정성껏 조리한 대표 메뉴입니다.',
  '인기 사이드와 함께 즐기기 좋은 구성이에요.',
  '든든하게 한 끼 해결하는 추천 메뉴입니다.',
  '가볍게 곁들이기 좋은 인기 메뉴입니다.',
  '함께 주문하면 더 만족스러운 추천 구성이에요.',
];

export function menuDescription(name: string, slot: 0 | 1 | 2 | 3 | 4): string {
  const base = MENU_DESC_TEMPLATES[slot];
  if (name.includes('세트')) return `${name} · ${base}`;
  if (name.includes('피자')) return `도우부터 토핑까지 직화로 구운 ${name}`;
  if (name.includes('치킨') || name.includes('후라이드') || name.includes('양념'))
    return `바삭한 식감이 살아 있는 ${name}`;
  return `${name} · ${base}`;
}

const SAMPLE_MENU_PRICE_MULTIPLIERS: [number, number, number, number] = [1.12, 1.25, 0.92, 1.38];

function sampleMenus(
  storeId: string,
  primary: { name: string; price: number; image: string },
  extraNames: [string, string, string, string],
  extraPhotos: [string, string, string, string],
): MdmMenuItem[] {
  return [
    {
      id: `${storeId}-m1`,
      name: primary.name,
      description: menuDescription(primary.name, 0),
      price: primary.price,
      image: primary.image,
    },
    ...extraNames.map((name, i) => ({
      id: `${storeId}-m${i + 2}`,
      name,
      description: menuDescription(name, (i + 1) as 1 | 2 | 3 | 4),
      price: Math.round(primary.price * SAMPLE_MENU_PRICE_MULTIPLIERS[i] / 100) * 100,
      image: FOOD(extraPhotos[i]),
    })),
  ];
}

/** 상점별 판매 메뉴 5개 (배달주문 페이지) */
export function getMdmMenusForStore(storeId: string): MdmMenuItem[] {
  const menuSample = findMenuCategorySampleStore(storeId);
  if (menuSample) {
    const extras =
      menuSample.category in EXTRA_MENU_NAMES
        ? EXTRA_MENU_NAMES[menuSample.category as MdmStoreCategory]
        : GENERIC_EXTRA_MENU_NAMES;
    const photos =
      menuSample.category in EXTRA_MENU_PHOTOS
        ? EXTRA_MENU_PHOTOS[menuSample.category as MdmStoreCategory]
        : GENERIC_EXTRA_MENU_PHOTOS;
    return sampleMenus(
      menuSample.id,
      { name: menuSample.signatureMenu, price: menuSample.price, image: menuSample.image },
      extras,
      photos,
    );
  }
  const store = ALL_MDM_STORES.find((s) => s.id === storeId);
  if (store) {
    return sampleMenus(
      store.id,
      { name: store.signatureMenu, price: store.price, image: store.image },
      EXTRA_MENU_NAMES[store.category],
      EXTRA_MENU_PHOTOS[store.category],
    );
  }
  const ticker = [...DOKKAEBI_DEALS, ...OPEN_STORES].find((t) => t.id === storeId);
  if (ticker) {
    const idx = Number.parseInt(storeId.replace(/\D/g, ''), 10) || 0;
    const names = TICKER_EXTRA_NAMES[(idx - 1) % TICKER_EXTRA_NAMES.length];
    const baseName = ticker.menuName || '대표 메뉴';
    const basePrice = ticker.menuPrice ?? 12000;
    return sampleMenus(
      ticker.id,
      { name: baseName, price: basePrice, image: ticker.image },
      names,
      GENERIC_EXTRA_MENU_PHOTOS,
    );
  }
  return [];
}

export type MdmOrderTarget = {
  id: string;
  storeName: string;
  rating: number;
  image: string;
  etaMin: number;
  reviews: number;
  deliveryFee: number;
  deliveryFeeKind: MdmDeliveryFeeKind;
  badge?: string;
  badgeSection?: 'dokkaebi' | 'open' | 'store';
  menus: MdmMenuItem[];
};

/** MdmStore → 배달주문 페이지 */
export function storeToOrderTarget(store: MdmStore): MdmOrderTarget {
  const menuCatEntry = Object.entries(MDM_MENU_CATEGORY_STORES).find(([, stores]) =>
    stores.some((s) => s.id === store.id),
  );
  return {
    id: store.id,
    storeName: store.name,
    rating: store.rating,
    image: store.image,
    etaMin: store.etaMin,
    reviews: store.reviews,
    deliveryFee: store.deliveryFee,
    deliveryFeeKind: store.deliveryFeeKind,
    badge: menuCatEntry?.[0] ?? store.category,
    badgeSection: 'store',
    menus: getMdmMenusForStore(store.id),
  };
}

/** TickerItem → 배달주문 페이지 */
export function tickerToOrderTarget(item: MdmTickerItem, section: 'dokkaebi' | 'open' = 'dokkaebi'): MdmOrderTarget {
  return {
    id: item.id,
    storeName: item.storeName,
    rating: item.rating,
    image: item.image,
    etaMin: item.etaMin,
    reviews: item.reviews,
    deliveryFee: item.deliveryFee,
    deliveryFeeKind: item.deliveryFeeKind,
    badge: item.badge,
    badgeSection: section,
    menus: getMdmMenusForStore(item.id),
  };
}

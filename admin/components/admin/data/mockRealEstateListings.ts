import type { UserRegistrationData } from '../../../types';

export type RealEstateListingKind = '부동산';

/** 모바일 공고(posting) 행과 맞출 때 사용하는 스냅샷 형태 */
export type RealEstatePostingFormSnapshot = {
  type: string;
  employmentType: string;
  insurance: boolean;
  severance: boolean;
  period: string;
  workTime: string;
  holiday: string;
  payType: string;
  payAmount: string;
  recruitCurrent: number;
  recruitTotal: number;
  nationality: string;
  isMatching: boolean;
  isUrgent: boolean;
  status: string;
  matchCounterpartName?: string;
  matchCounterpartAddress?: string;
};

export type RealEstateAdminListing = {
  id: string;
  kind: RealEstateListingKind;
  title: string;
  address: string;
  amountSummary: string;
  registeredAt: string;
  message: string;
  image: string;
  representativeImageUrl: string;
  registrant: UserRegistrationData;
  posting: RealEstatePostingFormSnapshot;
  /** 모바일 등록 스냅샷: 연료·조리 유형 등 (부동산/점포 공통 확장 필드) */
  fuelType?: string;
  /** 전용면적 등 표시 문자열 */
  areaLabel?: string;
  /** 임대·양도 계약 요약 */
  contractSummary?: string;
  /**
   * 모바일 `StoreTransferDetailModal`(목록 카드→상세)과 동일 필드.
   * API가 snake_case로 내려줄 수 있음 — `mapRemoteToRealEstateAdminListing`에서 매핑.
   */
  storeMainPhoto?: string;
  storeExtraPhotos?: string[];
  storeExtraPhotoNotes?: string[];
  /** 대표 사진 아래 '부동산 내용' 카드 */
  storeDeliveryNote?: string;
  storeGasType?: string;
  storeAreaM2?: string | number;
  storeAreaPyeong?: string | number;
  storeContractType?: string;
  storeLeaseType?: string;
  storeSaleAmount?: string | number;
  storeKeyMoney?: string | number;
  storeKeyMoneyNegotiable?: boolean;
  storeDeposit?: string | number;
  storeMonthlyRent?: string | number;
  storeManagementFee?: string | number;
};

/** 레거시 import 호환용. 실제 목록은 API(`fetchRealEstateListingsFromApi`)에서만 채웁니다. */
export const MOCK_REAL_ESTATE_LISTINGS: RealEstateAdminListing[] = [];

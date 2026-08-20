/**
 * 메뉴별 플랫폼 경유 — 결제·프로필·등록비·등록 메타.
 * 화면은 services/<menu>/*Platform 만 import (payment/profile/listing* 직접 import 금지).
 * 포인트 잔액은 계정 단위(로그인 공용)이나, 메뉴 진입점은 분리한다.
 */
export type MenuPlatformPage = string;

export function createMenuPlatformExports(_menuId: string, _pageTitle: MenuPlatformPage) {
  return {
    paymentMenuFee: () => import('../payment/menuFeeConfig'),
    paymentClient: () => import('../payment/paymentClientStore'),
    memberProfile: () => import('../profile/memberProfileStore'),
    memberRepImage: () => import('../profile/memberRepImage'),
    listingFeeApi: () => import('../listingFee/listingFeeApi'),
    registerListingPayment: () => import('../listingFee/registerListingPayment'),
    listingRegistrationMeta: () => import('../listing/listingRegistrationMeta'),
    listingDuration: () => import('../listingDuration/listingDurationStore'),
  };
}

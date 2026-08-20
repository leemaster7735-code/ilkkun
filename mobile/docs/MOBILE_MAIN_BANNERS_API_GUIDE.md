# 모바일 메인 광고(상단/하단) API 연동 가이드

홈 메인 상단/하단 광고(`mobile-banners`)를 모바일/PC 관리자에서 공통으로 연동할 때 사용하는 기준 문서입니다.

관련 문서:
- [모바일 페이지별 광고 API 가이드](./MOBILE_PAGE_BANNERS_API_GUIDE.md)

---

## 1) 대상 API (메인 상단/하단)

권장(운영 표준):

- `GET /api/mobile-banners` — 상/하단 통합 조회
- `PUT /api/mobile-banners` — 상/하단 통합 저장

슬롯별(필요 시):

- `GET /api/mobile-banners/top`
- `PUT /api/mobile-banners/top`
- `GET /api/mobile-banners/bottom`
- `PUT /api/mobile-banners/bottom`

> 운영에서는 통합 저장 `PUT /api/mobile-banners` 사용을 권장합니다.

---

## 2) 인증

- 조회(`GET`)는 공개 조회 가능
- 저장(`PUT /api/mobile-banners`)은 관리자 인증 필요 (`requireAdminApi`)
  - 헤더: `Authorization: Bearer <ADMIN_BEARER>`

서버 코드 참고:

- `server/index.mjs`

주의:

- 현재 서버 기준으로 `PUT /api/mobile-banners/bottom`, `PUT /api/mobile-banners`는 관리자 인증이 걸려 있습니다.
- `PUT /api/mobile-banners/top`은 서버 버전에 따라 인증 미들웨어가 없을 수 있으므로, 운영에서는 통합 저장 엔드포인트를 사용하세요.

---

## 3) Banner 타입

```ts
type Banner = {
  id: number;
  image: string; // dataURL 또는 이미지 URL
  title: string;
  subtitle?: string;
  linkUrl?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  cost?: string;
  position?: 'top' | 'bottom'; // 상/하단 구분 핵심
  order?: number;
  adPeriodDays?: number;
  imageObjectPosition?: 'center' | 'top' | 'bottom' | 'bottom-right' | string;
};
```

---

## 4) 요청/응답 스키마

`GET /api/mobile-banners` 응답:

```json
{
  "banners": []
}
```

`PUT /api/mobile-banners` 요청:

```json
{
  "banners": []
}
```

`PUT /api/mobile-banners` 응답:

```json
{
  "ok": true,
  "banners": []
}
```

서버는 `position` 필드로 `top`/`bottom`을 분리 저장합니다.

---

## 5) 현재 코드 연동 포인트

- Endpoint 상수: `services/api/endpoints.ts`
  - `MOBILE_BANNERS.LIST = '/mobile-banners'`
  - `TOP_LIST/TOP_SAVE`, `BOTTOM_LIST/BOTTOM_SAVE` 정의됨
- 모바일 동기화: `services/repositories/bannerRepo.ts`
  - `syncMobileBannersFromServer()` → `GET /mobile-banners`
  - 로컬 캐시 키: `ilkkun_banners_top_v13`, `ilkkun_banners_bottom_v13`
- 노출 컴포넌트:
  - 홈: `components/mobile/views/MobileDashboard.tsx`
  - 공지 하단 스트립 폴백: `components/mobile/common/PageUnderNoticeAdStrip.tsx`
- 클릭 추적:
  - `components/mobile/common/AdBanner.tsx`
  - `utm_*`, `ilkkun_inflow=1`, `ilkkun_channel=ad`, **`ilkkun_from` / `utm_content`(앱 내 위치)** 자동 부착 — 상세는 `docs/MOBILE_PAGE_BANNERS_API_GUIDE.md` §9

---

## 6) 모바일 구현 권장 흐름

1. 앱 시작/홈 진입 시 `GET /api/mobile-banners` 동기화
2. 받은 `banners`를 `position` 기준으로 `top`/`bottom` 분리 캐시
3. 렌더링 시 `startDate/endDate` 유효기간 + `order` 정렬 적용
4. 클릭 시 `linkUrl` 오픈 (`AdBanner`가 추적 파라미터 자동 부착)

---

## 7) 빠른 검증(curl)

통합 조회:

```bash
curl -sS -o /dev/null -w "mobile banners list HTTP %{http_code}\n" \
  https://ilkkun.store/api/mobile-banners
```

통합 저장(관리자 토큰 필요):

```bash
curl -sS -o /dev/null -w "mobile banners save HTTP %{http_code}\n" \
  -X PUT https://ilkkun.store/api/mobile-banners \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_BEARER>" \
  -d '{"banners":[]}'
```


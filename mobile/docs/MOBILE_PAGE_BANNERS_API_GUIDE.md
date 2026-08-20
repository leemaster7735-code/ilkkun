# 모바일/PC 관리자 페이지별 광고 API 연동 가이드

모바일 페이지별 상단 광고(`mobile-page-banners`)를 PC 관리자와 동일 데이터로 연동할 때 사용하는 기준 문서입니다.

관련 문서:
- [모바일 메인(상/하단) 광고 API 가이드](./MOBILE_MAIN_BANNERS_API_GUIDE.md)

---

## 1) 엔드포인트

- `GET /api/mobile-page-banners` — 페이지별 광고 맵 조회
- `PUT /api/mobile-page-banners` — 페이지별 광고 맵 저장

베이스 URL 예시:

- `https://ilkkun.store/api/mobile-page-banners`

---

## 2) 인증 요구사항

- `GET`은 공개 조회 (토큰 없이 가능)
- `PUT`은 관리자 인증 필수 (`requireAdminApi`)
  - 헤더: `Authorization: Bearer <ADMIN_BEARER>`

참고:

- 서버: `server/index.mjs` (`app.put('/api/mobile-page-banners', requireAdminApi, ...)`)
- 프론트 endpoint 상수: `services/api/endpoints.ts`
  - `ENDPOINTS.MOBILE_PAGE_BANNERS.GET = '/mobile-page-banners'`
  - API base가 `.../api`이면 실제 호출은 `.../api/mobile-page-banners`

---

## 3) 응답 스키마 (GET)

```json
{
  "pages": {
    "recruit": [ /* Banner[] */ ],
    "search": [ /* Banner[] */ ],
    "daily": [ /* Banner[] */ ],
    "alba": [ /* Banner[] */ ],
    "match": [ /* Banner[] */ ],
    "storeTransfer": [ /* Banner[] */ ],
    "closeout": [ /* Banner[] */ ],
    "lease": [ /* Banner[] */ ],
    "community": [ /* Banner[] */ ],
    "chat": [ /* Banner[] */ ],
    "errand": [ /* Banner[] */ ]
  }
}
```

---

## 4) 저장 스키마 (PUT)

요청 본문은 GET 응답과 동일한 `pages` 맵 구조를 사용합니다.

```json
{
  "pages": {
    "recruit": [ /* Banner[] */ ],
    "search": [ /* Banner[] */ ],
    "daily": [ /* Banner[] */ ],
    "alba": [ /* Banner[] */ ],
    "match": [ /* Banner[] */ ],
    "storeTransfer": [ /* Banner[] */ ],
    "closeout": [ /* Banner[] */ ],
    "lease": [ /* Banner[] */ ],
    "community": [ /* Banner[] */ ],
    "chat": [ /* Banner[] */ ],
    "errand": [ /* Banner[] */ ]
  }
}
```

---

## 5) Banner 타입

```ts
type Banner = {
  id: number;
  image: string;          // dataURL 또는 이미지 URL
  title: string;
  subtitle?: string;
  linkUrl?: string;
  startDate?: string;     // YYYY-MM-DD
  endDate?: string;       // YYYY-MM-DD
  cost?: string;
  position?: 'top' | 'bottom';
  order?: number;
  adPeriodDays?: number;
  imageObjectPosition?: string;
};
```

---

## 6) 슬롯 키 매핑 (모바일/PC 공통)

- `recruit`
- `search`
- `daily`
- `alba`
- `match`
- `storeTransfer`
- `closeout`
- `lease`
- `community`
- `chat`
- `errand`

참고:

- 키 상수: `services/pageAds/pageAdSlotMap.ts`

---

## 7) 현재 코드 연동 지점

- PC 관리자 저장/조회 API: `services/banners/pageAdsApi.ts`
- 모바일 동기화: `services/repositories/pageBannerRepo.ts` (`syncPageBannersFromServer()`)
- 모바일 노출 컴포넌트: `components/mobile/common/PageUnderNoticeAdStrip.tsx`
  - 페이지 슬롯 노출 비율: `aspect-[24/5]` (권장 원본 `1200×250`)

---

## 8) 운영 점검 체크리스트

1. `GET /api/mobile-page-banners`가 `200` + `pages` 객체를 반환하는지 확인
2. `PUT /api/mobile-page-banners`가 관리자 Bearer 없이 `401/403`, Bearer 포함 시 `200`인지 확인
3. Nginx에서 `/api/mobile-page-banners`가 Node(예: `127.0.0.1:8888`)로 라우팅되는지 확인
4. 모바일에서 `syncPageBannersFromServer()` 호출 후 `page-banner-update` 이벤트로 즉시 반영되는지 확인
5. 배너 날짜(`startDate/endDate`)가 오늘 기준 활성 범위인지 확인

---

## 9) 광고 링크 유입 식별(일꾼)

모바일 광고 클릭 시 외부 링크에는 아래 쿼리 파라미터가 자동으로 추가됩니다.

- `utm_source=ilkkun_app`
- `utm_medium=mobile_top_banner` 또는 `mobile_bottom_banner`
- `utm_campaign=urban_connection_ads`
- `utm_term=ilkkun_banner_<bannerId>`
- `ref=ilkkun_app`
- `from_app=ilkkun`
- `ilkkun_inflow=1`
- `ilkkun_channel=ad`
- **`ilkkun_from`** — 앱 내 **어느 위치에서 탭했는지**(예: `home_top`, `home_bottom`, `page_banner_chat`, `page_banner_recruit`). GA 등과 맞추기 위해 동일 값이 **`utm_content`**에도 붙습니다.

`ilkkun_from` 값 요약:

| 구역 | `ilkkun_from` 예시 |
|------|---------------------|
| 홈 상단 메인 배너 | `home_top` |
| 홈 하단 메인 배너 | `home_bottom` |
| 서브페이지 공지 위 배너(페이지 슬롯 있음) | `page_banner_<슬롯키>` (`chat`, `recruit`, `errand` 등 `PageAdSlotKey`) |
| 서브페이지 스트립인데 슬롯 없음(메인 배너 폴백) | `page_banner_main_fallback` |

상대방(광고주) 페이지에서는 아래처럼 읽어서 "일꾼 유입" 배지/문구를 표시할 수 있습니다.

```js
const q = new URLSearchParams(location.search);
const isIlkkunInflow = q.get('ilkkun_inflow') === '1';
const from = q.get('ilkkun_from'); // 예: home_top, page_banner_chat
if (isIlkkunInflow) {
  // 예: "일꾼에서 접속" 배지 노출, from 으로 상·하단·페이지 구분
}
```

참고 구현:

- 링크 파라미터 부착 코드: `components/mobile/common/AdBanner.tsx`


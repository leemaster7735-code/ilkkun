# 모바일 등록비(카테고리별) · 월정액(무제한 등록) API 연동 가이드

PC 관리자 **등록비관리**에서 설정한 값과 동일한 비즈니스 규칙을 서버에서 재현합니다. 타입·경로 상수는 **`@ilkkun/api`** (`contract/listingAndMonthlyPass.ts`, `API_PATHS`)를 기준으로 맞춥니다.

## 비즈니스 규칙 요약

1. **모바일 등록 기간 · 등록비**  
   - 카테고리마다 `maxDays`, `feeWon`이 정의됩니다.  
   - **`feeWon` = 공급가(부가세 제외, 원)**. 부가세는 **10%**이며, 원 단위에서는 `vatWon = floor(feeWon * 0.1)`(클라·서버 동일: `@ilkkun/api` 의 `listingVatWonFromSupply`)  
   - 신규 등록 1건당 포인트 차감(합계) = **`feeWon + vatWon`**. (수정은 무료.)

2. **월정액(월회원)**  
   - 관리자가 등록한 `monthlyFeeExVatWon`, `monthlyVatWon`, `monthlyFeeTotalWon`(합계)을 저장합니다. **월정액 선납에 부가세가 포함**된 것으로 간주합니다.  
   - 유효 기간 안에서는 모든 메뉴에서 무제한 등록 가능.  
   - **글 등록 결제창**: `displayVatWon` = 0, `chargeVatWon` = 0, `displayFeeWon`/`chargeFeeWon`(합계) = **0** — 즉 등록 단계에서 부가세·등록비를 다시 내지 않습니다.

3. **보안**  
   - 결제 금액·면제 여부는 **반드시 서버**에서 다시 계산·검증합니다. 앱이 임의로 0을내도 서버가 월정액·규칙을 확인하지 않으면 안 됩니다.

---

## localStorage (현행 PC·모바일 웹)

서버 도입 전 브라우저에는 다음 키가 쓰입니다. 마이그레이션 시 동일 JSON을 읽어 DB에 넣을 수 있습니다.

| 용도 | 키 | 상수 (`@ilkkun/api`) |
|------|-----|----------------------|
| 카테고리별 규칙 | `ilkkun_listing_category_rules_v1` | `LISTING_CATEGORY_RULES_LOCAL_STORAGE_KEY` |
| 월정액 등록 이력(관리자 입력) | `ilkkun_pc_monthly_flat_pass_records_v1` | `MONTHLY_FLAT_PASS_RECORDS_LOCAL_STORAGE_KEY` |

- 규칙 JSON: `{ "구인": { "maxDays": 7, "feeWon": 500 }, … }` — **`feeWon`은 부가세 제외 공급가**  
- 월정액: `MonthlyFlatPassRecord[]` — `monthlyFeeExVatWon`, `monthlyVatWon`, `monthlyFeeTotalWon` (구버전은 `monthlyFeeWon` 공급가만 있는 경우 클라이언트가 부가세를 붙여 해석)

---

## REST 엔드포인트 (제안)

베이스 URL은 기존 모바일 API와 동일하게 가정합니다 (예: `https://{host}/api`). 아래 path는 `API_PATHS` 와 합쳐서 사용합니다.

### 1) `GET /api/mobile/listing-category-rules` (공개)

**`API_PATHS.MOBILE_LISTING_CATEGORY_RULES`**

관리자가 저장한 카테고리별 규칙 전체. 인증 없이 캐시 가능.

**응답 200** — `MobileListingCategoryRulesPayload`

```json
{
  "rules": {
    "구인": { "maxDays": 7, "feeWon": 500 },
    "구직": { "maxDays": 7, "feeWon": 0 },
    "일당": { "maxDays": 14, "feeWon": 300 },
    "아르바이트": { "maxDays": 7, "feeWon": 0 },
    "부동산": { "maxDays": 7, "feeWon": 1000 },
    "상품경매": { "maxDays": 1, "feeWon": 0 },
    "점포임대": { "maxDays": 7, "feeWon": 0 },
    "심부름": { "maxDays": 7, "feeWon": 200 }
  },
  "updatedAtMs": 1715000000000
}
```

---

### 2) `GET /api/mobile/me/monthly-flat-pass` (인증 필수)

**`API_PATHS.MOBILE_ME_MONTHLY_FLAT_PASS`**

로그인한 회원이 **오늘(서버 기준 일자)** 월정액 혜택을 받는지 판별.

- 헤더: 기존 모바일과 동일한 **Bearer / 세션** 규약.
- 서버는 DB에 저장된 월정액 레코드 중, 회원 식별자(예: `loginId`, 회원 PK)가 일치하고 `periodStartYmd` ≤ 오늘 ≤ `periodEndYmd` 인 행이 있으면 `active: true`.

**응답 200** — `MobileMonthlyFlatPassStatusPayload`

```json
{
  "active": true,
  "periodStartYmd": "2026-05-01",
  "periodEndYmd": "2026-05-31",
  "memberKind": "개인회원",
  "recordId": "mfp_1715000000000_abc12"
}
```

활성 패스가 없을 때:

```json
{ "active": false }
```

---

### 3) `GET /api/mobile/me/listing-payment-preview` (인증 필수, 권장)

**`API_PATHS.MOBILE_ME_LISTING_PAYMENT_PREVIEW`**

등록 화면에서 **포인트 결제창에 표시할 금액**을 서버가 한 번에 내려줍니다.

**쿼리**

| 파라미터 | 필수 | 설명 |
|-----------|------|------|
| `categoryKey` | 예 | `구인` … `심부름` (`ListingCategoryKey`) |

**서버 계산**

1. (1)번에서 `feeWon`(공급가), `maxDays` 조회.  
2. `vatWon = floor(feeWon * 0.1)`, `feeTotalWon = feeWon + vatWon` (`LISTING_REGISTRATION_VAT_RATE` = 0.1).  
3. (2)번으로 `monthlyPassActive` 판별.  
4. `monthlyPassActive === true` 이면: `feeExVatWon`·`vatWon`·`feeTotalWon`은 참고용으로 내려도 되고, **`displayVatWon`/`chargeVatWon`/`displayFeeWon`/`chargeFeeWon` 모두 0** (월정액 선납에 부가세 포함).  
5. 비활성이면: `displayFeeWon = chargeFeeWon = feeTotalWon`, `displayVatWon = chargeVatWon = vatWon`.

**응답 200** — `MobileListingPaymentPreviewPayload`

```json
{
  "categoryKey": "구인",
  "maxDays": 7,
  "feeExVatWon": 500,
  "vatWon": 50,
  "feeTotalWon": 550,
  "monthlyPassActive": false,
  "displayFeeWon": 550,
  "chargeFeeWon": 550,
  "displayVatWon": 50,
  "chargeVatWon": 50
}
```

월정액 활성 예:

```json
{
  "categoryKey": "구인",
  "maxDays": 7,
  "feeExVatWon": 500,
  "vatWon": 0,
  "feeTotalWon": 0,
  "monthlyPassActive": true,
  "displayFeeWon": 0,
  "chargeFeeWon": 0,
  "displayVatWon": 0,
  "chargeVatWon": 0
}
```

앱은 결제창에 **공급가·부가세·합계**를 표시할 때 `displayFeeWon`/`displayVatWon`을 사용하고, 포인트 차감은 **`chargeFeeWon`**(합계, 월정액 시 0)만 신뢰합니다. (구 서버는 `baseFeeWon` 만 주는 경우 — 모바일 `services/listingFee` 가 공급가로 부가세를 보강합니다.)

---

## 실제 등록(글 생성) API와의 연동

- 등록 확정 API(POST 등) 처리 순서 권장:  
  1. 요청 본문에 `categoryKey`(또는 서버가 페이지 제목에서 유도) 포함.  
  2. 서버가 (1) 규칙으로 공급가 `feeWon` 결정 후 **부가세 10%·합계** 산출.  
  3. 동일 회원에 대해 (2) 월정액 활성 여부 재판단.  
  4. 활성이면 차감 **0**(등록비·부가세 모두 면제), 비활성이면 **합계(`feeWon+vat`)** 만큼 차감.  
- 클라이언트가 보낸 “차감 예정 포인트”는 **참고용**으로만 쓰고, 최종은 위 서버 로직으로 고정.

---

## 페이지 제목 → `categoryKey` 매핑

앱이 메뉴 제목만 알고 있을 때는 PC와 동일한 매핑을 씁니다. 참고 구현:  
`admin/services/listingDuration/listingDurationStore.ts` 의 `pageTitleToListingCategoryKey` (모바일 쪽에도 유사 함수가 있을 수 있음).

예: `상가임대` → `점포임대`, `폐업제품` → `상품경매` 등.

---

## 관리자(서버) 측 저장 API (참고)

현재 PC는 브라우저 localStorage에만 저장합니다. 서버화 시 예시:

- `PUT /api/admin/listing-category-rules` — body: `MobileListingCategoryRulesPayload.rules`  
- 월정액 레코드: `POST/GET/DELETE …/admin/monthly-flat-pass-records` — body/행은 `MonthlyFlatPassRecord` 와 동일 필드.

관리자 인증·권한은 기존 관리자 API와 통일.

---

## 구현 체크리스트 (모바일)

- [x] 스플래시·로그인 상태 변경 시 `syncListingCategoryRulesFromServer` — `services/listingFee/listingFeeApi.ts` (`MobileApp`에서 호출, 성공 시 localStorage 규칙 갱신·메모리 TTL).  
- [x] 신규 등록 직전 `resolveListingChargeForNewPost` → 서버 `listing-payment-preview` 우선, 실패 시 로컬 규칙 (`DailyJobRegisterModal` 의 `chargeListingFeeIfNewPost`).  
- [ ] 등록 모달·결제 팝업 UI에 **`displayFeeWon` 전용 표시**(현재는 차감액만 서버 연동; 문구·라벨은 후속).  
- [ ] 월정액 시 **0원** 문구·차감 없음을 사용자에게 명확히 표시(서버가 최종 확인).  
- [ ] (선택) 오프라인 대비: 규칙 `updatedAtMs` 비교 후 갱신.  
- 공개 API: `fetchMonthlyFlatPassStatusRemote` 는 배지·마이페이지용으로 export 됨.

---

## 서버 확정 결제(등록비·건당매칭비용) — 게이트·환급·정산

등록비는 이제 **서버가 결제를 확인한 뒤에만** 글이 생성됩니다. 매칭 신청(구인·구직·일당·아르바이트·심부름)도 동일하게 **건당매칭비용** 결제가 선행되어야 합니다.

### 엔드포인트

| 메서드 | 경로 | 인증 | 설명 |
|--------|------|------|------|
| `GET` | `/api/mobile/match-fee-rules` | 공개 | 관리자 「모바일매칭비용」 설정(공급가) |
| `PUT`·`POST` | `/api/mobile/match-fee-rules` | 관리자 | 설정 저장 |
| `GET` | `/api/mobile/me/fee-quote` | 회원 | 결제창 견적 — `supplyWon`·`vatWon`·`totalWon`·`balanceWon`·`paidChargeId` |
| `POST` | `/api/mobile/me/fee-charge` | 회원 | 포인트 결제(멱등). 잔액 부족 시 **402** |
| `GET` | `/api/admin/fee-charges` | 관리자 | 정산 목록·메뉴별 집계(결제/환급/정산금액) |

`fee-quote`·`fee-charge` 입력은 `{ kind: 'listing' | 'match', menuKey, targetId, originId? }`. 금액은 항상 서버가 관리자 설정에서 계산하며 클라이언트가 보낸 금액은 무시합니다.

### 게이트

- 등록: 7개 메뉴 생성 경로(`POST /api/jobs`·`/api/guin`·`/api/gujik`·`/api/daily`·`/api/alba`·`/api/errand`·`/api/auction`·`/api/store-transfer`)가 본문의 `feeChargeId` 로 결제 행을 확인합니다. 없으면 `402 LISTING_FEE_REQUIRED`.
- 매칭 신청: 5개 메뉴 매칭 확정 경로가 `matchFeeChargeId`(또는 원글+신청자 조합)로 확인합니다. 없으면 `402 MATCH_FEE_REQUIRED`.
- **요금이 0원**이거나 아래 마이그레이션 전이면 게이트는 통과합니다(서비스 중단 방지).

### 환급

`POST /api/jobs/match-cancel`·`/api/{menu}/matches/cancel` 에서 **취소자 = 매칭 신청자 본인**일 때만 결제 합계를 포인트로 되돌립니다(응답에 `feeRefunded`·`feeRefundWon`). 등록자가 취소하면 환급하지 않습니다. 상태 전이는 조건부 UPDATE 라 동시 취소에도 1회만 환급됩니다.

### DB

`mobile/server/migrations/038_fee_charges_and_point_ledger.sql` 적용이 필요합니다.

- `mobile_fee_charges` — 결제/환급 1건 = 1행(멱등 키·`status`·공급가·부가세·합계·원글 id). 정산 집계 뷰 `mobile_fee_charge_daily_summary` 포함.
- `mobile_point_ledger` — 포인트 증감 원장(기존 JSON 원장은 읽기 호환용으로 유지).

## 변경 시 동기화

`LISTING_CATEGORY_KEYS` 배열을 바꾸면 **반드시** `@ilkkun/api` · Node/Java · PC 관리자 · 이 문서를 함께 수정하세요. 모노레포 루트에서 `npm run verify:contracts`(`verify:nvmrc` 선행) 로 계약 정렬을, `npm run verify:all` 로 계약 + 심부름 규칙 단위 테스트까지 자동 검증할 수 있습니다(`scripts/verify-listing-category-contract.mjs` 등). GitHub 루트 저장소에서는 Actions **`verify-all (dispatch)`**(`workflow_dispatch`)로 `verify:all` 과 동일 검증을 수동 실행할 수 있습니다.

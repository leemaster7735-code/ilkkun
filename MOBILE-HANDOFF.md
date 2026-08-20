# 모바일 팀 전달 요약 (API 레이어 정리 · 2026-05)

## 1. 공용 패키지 `@ilkkun/api` (`packages/ilkkun-api`)

| 구분 | 파일 | 역할 |
|------|------|------|
| 상수 | `constants.ts` | `ILKKUN_DEFAULT_PUBLIC_API_ORIGIN` |
| HTTP | `http/normalizeApiBase.ts` | `/api` 접미사 정규화 (`normalizeApiBaseUrl`) |
| HTTP | `http/collectPublicApiBases.ts` | 공개 GET 시 순차 시도할 베이스 목록 |
| 경로 | `endpoints.ts` | `API_PATHS` (공지·등록비·월정액 등 `/mobile/…` path) |
| 계약 | `contract/pageNotices.ts` | Node `pages` **표준 키** `PAGE_NOTICE_SERVER_KEYS` (서버 `PAGE_NOTICE_PAGE_KEYS` 와 일치) |
| 계약 | `contract/listingAndMonthlyPass.ts` | 모바일 등록비(카테고리별)·월정액 패스 JSON 타입·localStorage 키·`LISTING_CATEGORY_KEYS` (`ERRAND_CATEGORY_CANONICAL` 토큰은 `errandCanonical.ts` 참조) |
| 계약 | `contract/errandCanonical.ts` | `ERRAND_CATEGORY_CANONICAL` — 모바일 `services/errand/errandMatchHistoryRules.mjs` 와 동일 문자열 유지 |
| 패키지 | `package.json` | `verify:nvmrc`·`verify:contracts`·`verify:all`·`build:all:verify`(내부적으로 `verify:all`+빌드) 가 루트(`../..`) 스크립트로 위임 |
| 기능 | `features/pageNotices/index.ts` | 공지 기능 배럴 (`API_PATHS` 일부 포함; 전체 경로는 `endpoints.ts`) |

- **심부름 규칙(단일 런타임):** `mobile/services/errand/errandMatchHistoryRules.mjs` — Vite·Node·admin 이 동일 import(`@ilkkun/errand-rules` → `.ts` → 본 `.mjs`). `ERRAND_CATEGORY_CANONICAL` 은 `contract/errandCanonical.ts` 와 반드시 일치. 모노레포 루트 **`npm run verify:all`** 또는 **`npm run verify:contracts`** 로 검증.

의존성: 각 앱 `package.json` 의 `"@ilkkun/api": "file:../packages/ilkkun-api"` + Vite `alias` `@ilkkun/api` → 패키지 `src`.

## 2. 모바일 코드 변경 요약

- **`services/api/apiConfig.ts`**: `normalizeApiBaseUrl`, apex 상수는 **`@ilkkun/api`** 에서 import (중복 제거).
- **`services/api/publicApiFetch.ts`**: 베이스 목록 로직 제거 → **`collectPublicApiBases(getApiBaseUrl)`** 만 호출.
- **`services/pageNotices/pageNoticeStore.ts`**: 공지 경로에 **`API_PATHS.MOBILE_PAGE_NOTICES`** 사용.
- **`services/features/pageNotices/index.ts`** (신규): 공지 관련으로 외부에서 가져가기 좋은 **배럴** — `syncPageNoticesFromServer`, 타입, `API_PATHS`, `PAGE_NOTICE_SERVER_KEYS`.
- **등록비·월정액**: `API_PATHS.MOBILE_LISTING_CATEGORY_RULES`, `MOBILE_ME_MONTHLY_FLAT_PASS`, `MOBILE_ME_LISTING_PAYMENT_PREVIEW` 및 `contract/listingAndMonthlyPass` — 상세는 **`mobile/docs/MOBILE_LISTING_FEE_MONTHLY_PASS_API.md`**.

## 3. ESLint

- 모바일: `npm run lint` — **`exit 0` 기준**(레거시 호환으로 규칙 일부 완화). 미설치 플러그인 규칙명 주석(`react-hooks/…`)은 제거됨. `public/`·`deploy/` 제외.
- 경고만 많은 경우: CI에서 `--max-warnings 0` 은 나중에 점진 적용 권장.
- 관리자: 동일 + 화면에서 `getApiBaseUrl` 직접 import 시 **경고**(서비스 폴더는 예외).

## 4. 계약(표준 키)

`PAGE_NOTICE_SERVER_KEYS` 가 Node DB·GET/PUT 과 맞지 않으면 관리자·앱이 어긋납니다. 변경 시 **서버 `index.mjs` · `@ilkkun/api/contract/pageNotices.ts` · 관리자 `pageNoticeStore`** 를 함께 맞출 것.

### 서버 키 ≠ 모바일 내부(UI·저장소) 키

- **서버·DB·`GET/PUT` 응답의 `pages`**: 표준 한글 키 (`진행내역`, `상품경매`, `점포임대`, 심부름 표준 카테고리 문자열, `맛대맛` …) — `PAGE_NOTICE_SERVER_KEYS` (`ERRAND_CATEGORY_CANONICAL` / `contract/errandCanonical.ts` 와 동일 값).
- **모바일 앱 내부 `PageNoticePageKey`·localStorage**: 레거시 이름 (`매칭내역`, `폐업제품`, `상가임대` 등)을 유지하는 경우가 있음.
- **변환**: `services/pageNotices/pageNoticeStore.ts` 의 **`canonicalNoticePageKeyFromApi`** 가 API 원본 키 → 내부 슬롯으로 매핑합니다. 서버 키만 바꾸고 여기를 안 맞추면 공지가 빠집니다.

### 계약 자동 검증

저장소 **루트**에서 다음을 실행합니다.

```bash
npm run verify:contracts
```

동작: `verify:nvmrc`(루트·`admin/.nvmrc` 정렬) → `verify:page-notice-contract` + `verify:listing-category-contract` — 각각 `node scripts/…mjs` 를 호출합니다.

- **공지:** 서버 `PAGE_NOTICE_PAGE_KEYS` 와 패키지 `PAGE_NOTICE_SERVER_KEYS` 가 동일한지(순서·멤버).
- **등록 카테고리:** `LISTING_CATEGORY_KEYS` 가 의도한 순서·멤버인지(마지막 항은 `ERRAND_CATEGORY_CANONICAL` 로 해석).
- **심부름 표준 문자열:** `packages/ilkkun-api/src/contract/errandCanonical.ts` 와 `mobile/services/errand/errandMatchHistoryRules.mjs` 의 `ERRAND_CATEGORY_CANONICAL` 값이 같은지.

하나라도 어긋나면 비종료 코드 1.

개별만 돌리려면: `npm run verify:nvmrc` 또는 `npm run verify:page-notice-contract` 또는 `npm run verify:listing-category-contract`.

CI를 쓰는 경우: 모노레포를 통째로 checkout 하는 워크플로에서는 **`npm run build` 등보다 앞에** `npm run verify:all`(계약 + `mobile` 의 `npm run test`: 심부름 규칙·서버 PII 암호화 등)을 두는 것이 가장 안전합니다. 변경 범위가 좁고 계약 파일만 건드릴 때는 최소 **`npm run verify:contracts`** 만으로도 `.nvmrc` 정렬·공지·등록 키·`ERRAND_CATEGORY_CANONICAL` 정렬을 걸러낼 수 있습니다.

루트 레포용 워크플로는 **`.github/workflows/page-notice-contract.yml`**(PR + `main`/`master`/`develop` 푸시, 동일 `paths`)·**`mobile-errand-rules-test.yml`**(PR + 위 브랜치 푸시, `paths`) 가 트리거되며, 실제 검증 단계는 공용 **`.github/workflows/reusable-verify-all.yml`** (`workflow_call`) 한 곳에서 루트 `npm run verify:all` 을 실행합니다. **`verify-all-dispatch.yml`** 은 `paths` 없이 **`workflow_dispatch` 전용**으로 동일 검증만 제공합니다. 각 워크플로는 PR·브랜치별 `concurrency` 로 같은 워크플로의 이전 실행만 취소합니다(서로 다른 워크플로는 독립). `permissions: contents: read` 로 저장소 읽기만 허용합니다(검증 단계는 **`reusable-verify-all.yml`** 에 정의). 관련 파일만 바뀐 PR·보호 브랜치 직접 푸시에만 돌도록 `paths` 필터가 있는 경우가 있으며, 필터 밖 경로만 바뀐 PR·푸시에서는 Actions **`verify-all (dispatch)`**(또는 각 엔트리 워크플로의 `workflow_dispatch`)·로컬 `npm run verify:contracts` / `verify:all` 로 보완하면 됩니다. **`admin` 폴더만 단일 저장소**로 GitHub에 올라가 있는 동안에는 이 파일이 저장소에 없거나 동작하지 않으므로, 모노레포를 한 번에 올리거나 checkout 트리가 상위 `scripts/`·`packages/`·`mobile/server`·`mobile/services/errand` 를 포함할 때 적용하면 됩니다. (반대로 `admin` 단독 저장소일 때는 **`admin/.github/workflows/build.yml`** 만 돌고, 루트 `reusable-verify-all` 계약 CI는 해당 없습니다.)

공용 파서: `scripts/lib/contractArrayKeys.mjs`.

## 5. Nginx·배포·보안

- 패키지는 공개 GET 베이스 순회·경로 상수만 다룹니다. **HTTPS·업스트림·관리자 Bearer·DB**는 패키지 바깥 운영 설정입니다.
- **`GET /api/mobile-page-notices`** (및 관리자 `PUT/POST` 동일 경로)가 **Node(예: 8888)** 로 프록시되는지 Nginx에서 확인 (`location /api/` 등). 복붙용 절차·스니펫·스모크 스크립트는 **`deploy/BUILD-DEPLOY-PAGE-NOTICES-KO.md`** 를 참고합니다.
- 웹 번들 배포 후 앱은 기존 파이프라인(`npm run build` 등).

## 6. 마무리·운영 확인 (개발·저장소 작업 이외)

공지 API·`@ilkkun/api`·이 문서·로컬 `verify:contracts` / `verify:all`·워크플로(`page-notice-contract`, `mobile-errand-rules-test`, `verify-all-dispatch`, `reusable-verify-all`)·**`dependabot.yml`(Actions 주간 그룹 PR)** 까지는 **저장소 기준으로 마무리**로 보면 됩니다. “완전히 끝” 관점에서 환경만 각자 한 번씩 확인하면 됩니다.

- **GitHub Actions(모노레포 루트, 세부는 §4):** `page-notice-contract`·`mobile-errand-rules-test` 는 PR과 `main`·`master`·`develop` 푸시에서 각자 `paths` 가 맞을 때 → **`reusable-verify-all`** → 루트 `verify:all`; **`verify-all-dispatch`** 는 `workflow_dispatch` 전용 수동 엔트리입니다. Git 원격이 **`ilkkun` 모노레포 루트**가 아니면(예: **`admin` 단일 저장소**) 루트 `.github/workflows/` 는 Actions에 등록되지 않습니다.
- **운영 Nginx**: **`/api/mobile-page-notices`** 등이 Node 업스트림으로 나가는 설정이 **실제 서버에 반영됐는지** 한 번만 확인합니다 (위 5절과 동일 주제).
- **배포**: 모바일 웹·관리자는 **기존처럼 빌드 산출물만 올리면** 됩니다.

## 7. 등록비(카테고리별) · 월정액(무제한 등록)

- **계약 패키지**: `@ilkkun/api` 의 `LISTING_CATEGORY_KEYS`, `CategoryListingRule`, `MonthlyFlatPassRecord`, `API_PATHS` (`MOBILE_LISTING_CATEGORY_RULES` 등).
- **모바일 연동 문서**: 저장소 **`mobile/docs/MOBILE_LISTING_FEE_MONTHLY_PASS_API.md`** — REST 제안, `displayFeeWon`/`chargeFeeWon` 규칙(월회원 0원), 서버 재검증, localStorage 마이그레이션 키.
- **클라이언트 스텁**: `mobile/services/listingFee/` — 규칙 공개 GET 동기화·preview·`resolveListingChargeForNewPost` (`MobileApp`, `DailyJobRegisterModal` 연결).
- **앱 코드**: `LISTING_CATEGORY_KEYS` 는 `services/listingDuration/listingDurationStore.ts` 가 `@ilkkun/api` 에서 re-export 하므로, 카테고리 목록 변경 시 패키지 한 곳만 수정하면 됩니다.

## 8. 등록 데이터 PII(전화·주민번호 등) 암호화

- **구현:** `mobile/server/piiFieldCrypto.mjs` — Node 등록 JSON(`registrationApi.mjs`) 저장 시 암호화·읽기 시 복호화. 환경 변수 **`ILKKUN_PII_ENCRYPTION_KEY`** 는 `mobile/.env.example` 참고.
- **클라이언트:** `mobile/services/profile/memberProfileStore.ts` — localStorage 에는 주민번호 미저장·전화 마스킹 등(`scrubSensitiveForLocalStorage`).
- **운영 마이그레이션:** 백업 후 `mobile` 에서 `npm run migrate:registration-pii-pg` / `migrate:registration-pii-files`(기본 드라이런, 쓰기는 **`--apply`**).

## 5. 메뉴 100% 분리 — 완료 상태 (2026-07)

**현재 정책:** 8개 비즈니스 메뉴 + 커뮤니티·채팅·맛대맛은 **각 전용 PageMain·repo·MatchTab·ChatTab** 만 사용합니다. 통합 SubPage·`ProgressHistoryView`·`SubPageViewMatchHistory` 는 **삭제 완료**.

```mermaid
flowchart LR
    subgraph Home["홈 MobileDashboard"]
        H1[구인] --> GP[GuinPageMain]
        H2[구직] --> JP[GujikPageMain]
        H3[일당] --> DP[DailyPageMain]
        H4[아르바이트] --> AP[AlbaPageMain]
    end

    subgraph Shell["앱 셸 — 직접 import 금지"]
        REG1[menuTradeChatRegistry]
        REG2[menuHomeBadgeRegistry]
    end

    GP --> REG1
    JP --> REG1
```

### 앱 셸 레지스트리 (필수 패턴)

| 관심사 | bootstrap | registry | shell API |
|--------|-----------|----------|-----------|
| 매칭 채팅 | `menuTradeChatBootstrap.ts` | `menuTradeChatRegistry.ts` | `menuTradeChatShellApi.ts` |
| 홈 뱃지 | `menuHomeBadgeBootstrap.ts` | `menuHomeBadgeRegistry.ts` | `mobileHomeMenuCounts.ts` |

### 삭제된 레거시 (복구·import 금지)

- `ProgressHistoryView` · `ProgressHistoryFilter` · `ProgressHistoryListRow`
- `SubPageViewMatchHistory` · `MatchHistoryLegacyRedirect`
- `services/progress/progressHistory*` · `progressMatchHistory.ts`
- 통합 `match` 페이지 키 (`mobilePageRegistry`)

사이드 메뉴 `진행내역`/`매칭내역` 클릭 시 홈으로 안내 (`handleMenuClick`).

### 신규·수정 규칙

1. **활성 코드**는 `services/{guin|gujik|daily|alba|storeTransfer|auction|lease|errand}/` · `components/{menu}/` 만.
2. 앱 셸·`common/` 에서 타 메뉴 repo·store 직접 import 금지 — registry 등록.
3. `services/matchHistory/*` 는 **인프라 공유만**(SSE sync·portrait) — 통합 UI 용도 신규 import 금지.
4. 상세 다이어그램: **`docs/menu-isolation-architecture.md`**

### 자동 검증

```bash
# 모바일 (7종)
cd mobile && npm run verify:menu-isolation

# 루트 CI·ship:all 과 동일 계약에 포함
npm run verify:contracts   # verify:menu-isolation-extra 포함
npm run verify:all

# 커밋 차단 (1회)
npm run install:git-hooks

# ship:all:fast 도 배포 전 verify:menu-isolation 실행
```

### 성능 모니터링 · 운영 대시보드

- PC 관리자: **성능모니터링** 탭 · `#/perf-dashboard` (`PerfDashboardView`)
- 모듈: `repoAccess` · `sseEvent` · `render` — 임계치 50ms
- **운영 기본 OFF:** 모바일 빌드에 `VITE_MENU_PERF_REPORT=1` 일 때만 서버 샘플 전송
- **개발:** `import.meta.env.DEV` 에서만 콘솔 상세 로그 (`menuPerfMode.ts`)

### 한 번에 빌드·배포 (Web + APK + PC관리자)

PowerShell, 모노레포 루트 `c:\ilkkun`:

```powershell
cd C:\ilkkun
$env:DEPLOY_SSH_TARGET = "root@175.126.82.222"
$env:ILKKUN_DEPLOY_TARGET = $env:DEPLOY_SSH_TARGET
npm run ship:stack:fast
```

| 명령 | 내용 |
|------|------|
| `npm run ship:stack:fast` | 검증 생략 · **관리자 SPA + Node API + 모바일 Web + APK** (단, `verify:menu-isolation` 은 실행) |
| `npm run ship:stack` | 위 + 선행 `verify:all` |
| `npm run ship:all:fast` | 위 + DB 마이그레이션 + 헬스체크 (**`verify:menu-isolation` 필수**) |
| `npm run ship:all` | 전체 + `verify:all` |

APK: `mobile\android\app\build\outputs\apk\release\app-release.apk`  
배포 후 브라우저 **Ctrl+Shift+R**, 앱은 재실행.

---

## 빠른 확인

- 루트 `npm run install:all` (선택) 또는 `admin` / `mobile` 각각 `npm install`.
- `npm run build:all` (admin·mobile 각각 빌드) 성공 — **계약 + 심부름 규칙 테스트**까지 포함하려면 루트 `npm run build:all:verify`(`verify:all` 선행) 또는 `bash deploy/build-all.sh`(또는 PowerShell `.\deploy\build-all.ps1`). `mobile`/`admin`/`packages/ilkkun-api` 폴더에서도 `npm run build:all:verify` 가능(루트로 위임).
- (선택) 저장소 루트에서 `npm run verify:nvmrc`(`.nvmrc` 정렬만) 또는 `npm run verify:contracts` 또는 **`npm run verify:all`**(계약 + `mobile` 의 `npm run test`). (`mobile`/`admin`/`packages/ilkkun-api` 폴더에서도 동일 명령 — 루트로 위임).
- GitHub(모노레포 **루트** 저장소): Actions **`verify-all (dispatch)`** → `workflow_dispatch` 로 로컬 `verify:all` 과 동일 검증.

모노레포 전체를 수정할 때는 Cursor·IDE 워크스페이스를 **`ilkkun` 저장소 루트**로 여는 편이 `packages/`, `scripts/`, 각 앱을 한 번에 보기에 좋습니다.

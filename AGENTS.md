# Ilkkun 저장소

저장소 루트 **`README.md`** 에 모노레포 구조·빠른 시작·CI 표가 있습니다.

- **의존성:** `admin`·`mobile` 각각 폴더에서 `npm install` — `@ilkkun/api`는 `file:../packages/ilkkun-api` 로 링크됩니다. 로컬 Node는 루트 **`.nvmrc`(22)** 를 권장합니다(GitHub Actions와 동일). 모노레포에 **`admin/.nvmrc`** 가 함께 있으면 루트와 **동일 버전**을 유지하세요(관리자 단독 저장소 CI용).
- **REST 연동:** 가능하면 `packages/ilkkun-api/src`에 두고 화면에서는 `@ilkkun/api`만 import (`.cursor/rules` 참고).
- **폴더 구분:** 루트 `ilkkun-api/` = Java Maven. TypeScript 공용 = **`packages/ilkkun-api`** (`@ilkkun/api`). Java 에서도 한글 카테고리 등 표준 문자열을 쓰게 되면 `errandCanonical.ts`·`errandMatchHistoryRules.mjs` 와 맞추고 루트 **`npm run verify:contracts`** 또는 **`npm run verify:all`** 로 검증합니다.
- **전체 빌드(계약·심부름 테스트 포함):** 루트 `npm run build:all:verify` 또는 `bash deploy/build-all.sh` — 선행으로 `verify:all` 후 `admin`·`mobile` 빌드. `mobile`/`admin`/`packages/ilkkun-api`만 열려 있을 때도 동일 명령으로 루트 스크립트 실행 가능.
- **Lint:** `admin`·`mobile` 각각 `npm run lint` — 신규 코드가 서비스 레이어·`@ilkkun/api` 규칙을 따르는지 보조합니다.
- **계약 검증:** 저장소 **루트**에서 `npm run verify:contracts` — 먼저 **`verify:nvmrc`**(루트·`admin/.nvmrc` 첫 줄 일치) 후 페이지 공지 키(`pageNotices` ↔ `server/index.mjs`)·등록 카테고리 키(`LISTING_CATEGORY_KEYS`)·`ERRAND_CATEGORY_CANONICAL` 정렬(`packages/ilkkun-api` ↔ `mobile/services/errand/errandMatchHistoryRules.mjs`)·**`verify:four-recruit-menu-isolation`**·**`verify:runtime-menu-isolation`**(Wake Lock·SSE 폴링·nuclear bust·AI GPS 등 런타임 핫패스 회귀) 후 `verify:menu-isolation-extra`. IDE가 `mobile`/`admin`/`packages/ilkkun-api`만 열려 있을 때는 그 폴더에서도 동일하게 `npm run verify:nvmrc`·`npm run verify:contracts` 가능(루트 스크립트로 위임).
- **계약 + 모바일 `node:test`:** 루트 `npm run verify:all` — `verify:contracts` 후 `mobile` 의 `npm run test`(심부름 규칙 `services/errand/errandMatchHistoryRules.test.mjs`·등록 PII `server/piiFieldCrypto.test.mjs` 등). `verify:contracts` 안에 **`verify:menu-isolation`**(모바일 7종 격리 스크립트)이 포함됩니다.
- **로컬 커밋 차단(선택):** 루트 `npm run install:git-hooks` → pre-commit 에 `verify:menu-isolation` 자동 실행. `ship:all:fast` 도 배포 전 최소 격리 검증을 수행합니다.
- **GitHub Actions(모노레포 루트 저장소):** `.github/workflows/page-notice-contract.yml`·`mobile-errand-rules-test.yml` 은 PR·`main`·`master`·`develop` 푸시에서 각 워크플로가 정한 `paths` 가 맞을 때 트리거됩니다. 검증 job 은 공용 **`reusable-verify-all.yml`** (`workflow_call`) 한 곳에서 위 `verify:all` 을 실행합니다. **`verify-all-dispatch.yml`** 은 `workflow_dispatch` 만 있어 `paths` 와 무관하게 동일 검증을 수동 실행할 때 씁니다(워크플로 **`permissions: contents: read`**). **`.github/dependabot.yml`** 은 Actions(`checkout`·`setup-node` 등) 주간 업데이트를 **`groups` 로 한 PR**에 묶어 엽니다.
- **관리자 단독 저장소 CI:** `admin/.github/workflows/build.yml` 은 **`admin` 폴더만** 대상으로 `npm ci`·`vite build`·아티팩트 업로드만 합니다. Node 버전은 **`admin/.nvmrc`(22)** 와 `setup-node` 의 `node-version-file` 로 맞춥니다. 모노레포 **루트**의 계약·`verify:all` 워크플로와는 별개이며, 모노레포를 한 저장소로 쓸 때는 루트 `.github/workflows/` 가 계약 검증을 담당합니다.
- **모바일 인수인계:** `MOBILE-HANDOFF.md` 참고.
- **메뉴 격리 SSOT:** `mobile/.cursor/rules/menu-isolation.mdc` + `docs/menu-isolation-architecture.md` — 메뉴마다 DB·라우터·모바일 서비스를 전용으로 두고, 같은 규칙을 AGENTS.md 에 복제하지 않는다.

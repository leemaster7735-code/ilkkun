# Ilkkun 모노레포

`admin`(PC 관리자 SPA) · `mobile`(모바일 웹·Node `server/`) · `packages/ilkkun-api`(`@ilkkun/api` TypeScript 공용) · `ilkkun-api`(Java Maven, Spring) 가 한 저장소에 있습니다.

## 빠른 시작

1. `admin` / `mobile` 각 폴더에서 `npm install` — `@ilkkun/api` 는 `file:../packages/ilkkun-api` 로 링크됩니다.
2. 검증: 저장소 **루트**에서 `npm run verify:all`(계약 스크립트 + 심부름 `node:test`) 또는 최소 `npm run verify:contracts`(선행 **`verify:nvmrc`** 로 루트·`admin/.nvmrc` 정렬 포함). **`.nvmrc`만** 확인할 때는 `npm run verify:nvmrc` — `mobile` / `admin` / `packages/ilkkun-api` 폴더에서도 동일 스크립트명으로 루트에 위임됩니다.
3. 빌드: `npm run build:all` — 검증까지 포함하면 `npm run build:all:verify` 또는 `deploy/build-all.sh` / `deploy/build-all.ps1`.

규칙·REST·계약·CI 상세는 **`AGENTS.md`** 를, 모바일 팀 전달 요약은 **`MOBILE-HANDOFF.md`** 를 참고하세요.

**Node:** 저장소 루트 **`.nvmrc`** 는 CI와 동일하게 **22** (`nvm use` 등). `package.json` 의 `engines` 는 앱·패키지마다 **>=18** 입니다. 모노레포 한 트리 안에 **`admin/.nvmrc`**(관리자 단독 저장소용 CI)도 있으면, **루트 `.nvmrc`와 숫자를 맞춰** 두는 것이 좋습니다.

## CI (GitHub, 루트 저장소 기준)

| 구분 | 경로 |
|------|------|
| PR·푸시 `paths` 트리거 | `.github/workflows/page-notice-contract.yml`, `.github/workflows/mobile-errand-rules-test.yml` — 각각 PR 및 `main`·`master`·`develop` 푸시(워크플로마다 `paths` 상이) |
| 공용 검증 job | `.github/workflows/reusable-verify-all.yml` → 루트 `npm run verify:all` |
| 수동 전용 | `.github/workflows/verify-all-dispatch.yml` (`workflow_dispatch`) |
| Actions 버전 갱신 | `.github/dependabot.yml` (주간, `groups` 로 단일 PR) |

`admin` 폴더만 단독 Git 저장소로 둘 때는 `admin/.github/workflows/build.yml` 만 사용됩니다(루트 워크플로와 별개). 이 경우 Node 버전은 **`admin/.nvmrc`** 를 따릅니다.

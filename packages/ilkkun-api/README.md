# `@ilkkun/api` (TypeScript)

- **역할:** 모바일·PC 관리자 공용 — 경로·계약·`normalizeApiBaseUrl`·공개 GET 베이스 목록(`collectPublicApiBases`).
- **이름 주의:** 루트의 `ilkkun-api/` 디렉터리는 **Java Maven** 프로젝트입니다. 이 npm 패키지와 무관합니다.
- **연결:** `admin/package.json` · `mobile/package.json` 의 `"@ilkkun/api": "file:../packages/ilkkun-api"`.
- **개발:** 각 앱에서 `npm install` 후 `import { … } from '@ilkkun/api'` (Vite `alias` → `packages/ilkkun-api/src`).
- **구조:** `src/http/` 베이스 URL 유틸 · `src/contract/` 서버와 맞춘 키 목록 · `src/features/*/`.

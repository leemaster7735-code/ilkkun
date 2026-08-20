# 모바일 연동 — 한 장 요약

모바일 쪽 연동 작업 시 빠르게 맞춰 볼 체크리스트입니다. (소스·빌드·백업은 별도 디스크/폴더에 두어도 됩니다.) 연동은 **`services/api/apiConfig.ts` + `services/api/endpoints.ts`** 기준으로 맞췄는지부터 확인하면 됩니다.

---

## 1. API 베이스 (가장 중요)

- **빌드:** `VITE_CONFIG_API_BASE_URL` — 예: `https://ilkkun.store/api` (끝이 `/api`인지 확인. `getApiBaseUrl()`이 `/api` 없으면 붙입니다.)
- **실행 중 덮어쓰기(테스트용):** `localStorage` 키 `ilkkun_api_base` — `apiConfig.ts` 규칙 따름.
- **프로덕션 APK:** 빈 값이면 운영 도메인으로 안 갈 수 있음 — 반드시 env 또는 로컬스토리지로 고정 권장. (네이티브 프로덕션에서는 env 누락 시 코드상 `https://ilkkun.store` 기반으로 정규화되지만, 스테이징/자체 서버면 반드시 명시.)

---

## 2. 경로 규격 (`services/api/endpoints.ts` 와 동일)

| 구분 | 대표 경로 |
|------|-----------|
| 로그인/가입 | `/registrations/login`, `/registrations` |
| SMS / 아이디·비번 찾기 | `/registrations/phone/send`, `/registrations/phone/verify`, `/registrations/recovery/*` (+ 필요 시 `/auth/sms/*`) |
| 커뮤니티 | `/community/posts` 등 |
| 메인 광고 | `/mobile-banners`, `/mobile-banners/top`, `/mobile-banners/bottom` |
| 페이지별 광고 | `/mobile-page-banners` |
| 가입 통계(공개·Node) | `/stats/signups-by-region`, `/stats/signups-by-month?year=` |
| 채팅 동기화 | `/trade-chat/sync` |
| 지도 번들(PC 관제 연동 문서 참고) | `/admin/realtime-monitoring/map-bundle` |

실제 호출: `getApiBaseUrl()` + 위 경로 → 최종 예: `https://ilkkun.store/api/community/posts`.

---

## 3. 광고 링크(유입 표시)

`AdBanner`에서 외부 링크에 UTM + `ilkkun_inflow=1` + `ilkkun_channel=ad`가 붙습니다 — 상대 페이지에서 일꾼 유입 표시에 사용.

상세 스펙:

- [모바일 메인(상/하단) 광고 API 가이드](./MOBILE_MAIN_BANNERS_API_GUIDE.md)
- [모바일 페이지별 광고 API 가이드](./MOBILE_PAGE_BANNERS_API_GUIDE.md)

---

## 4. 운영과 맞출 것 (서버 쪽은 Node + Nginx 분기 전제)

- 위 `/api/registrations/*`, `/api/auth/sms/*`, `/api/community/*`, `/api/stats/*`(지역·월별 가입 집계), 배너 API가 **Nginx에서 Node(예: 8888)** 로 가는지 확인. `deploy/nginx-*example*.conf` 에서 **`location ^~ /api/stats/`** 가 빠지면 공개 통계가 Spring 으로 가 404·오류가 납니다.
- SMS: 알리고 `.env.aligo` 등이 서비스에 로드되어 있고 **재시작 후** 발송 테스트.

---

## 5. 레포 / Git (참고)

- `C:\ilkkun` 일대에 `.git`이 없을 수 있음 → 버전 관리할 **별도 디렉터리**에 clone 또는 `git init` 후 작업하면 됩니다.
- **`admin/docs`**와 **`mobile/docs`**의 `PC_ADMIN_MONITORING_INTEGRATION.md`는 두 벌 있을 수 있음 — 광고 허브(링크 모음)는 **모바일 `mobile/docs`** 쪽에 맞춰 두고, 필요 시 admin 문서에는 동일 섹션 복사 또는 원문 링크.

관제·지도 연동 맥락: [PC 관리자 · 실시간관제/지도 API 연동](./PC_ADMIN_MONITORING_INTEGRATION.md)

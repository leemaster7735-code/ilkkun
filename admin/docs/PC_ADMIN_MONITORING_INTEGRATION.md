# PC 관리자 · 실시간관제/지도 API 연동 자료

API·`map-bundle`·빠른 요약은 [PC_ADMIN_REALTIME_MONITORING_API.md](./PC_ADMIN_REALTIME_MONITORING_API.md)를 보세요. `npm run ship:web:ilkkun`, `npm run verify:api`, `node scripts/verify-api-health.mjs`는 **`C:\ilkkun\mobile`** 기준이며, PC 관리자(ilkkun-admin) 레포에는 **해당 스크립트가 없을 수 있습니다**. 외부에서 PC 관리자 프론트를 붙이거나 동일 API로 지도를 재구현할 때 필요한 최소 정보를 아래에 정리했습니다. **실제 토큰·비밀번호 값은 적지 마세요.** 헤더 이름과 형식만 기재합니다.

---

## 1. 소스 (가장 중요)

### 1.1 저장소

| 항목 | 내용 |
|------|------|
| 프로젝트 루트 | 본 워크스페이스: `ilkkun-admin` (Vite SPA) |
| Git URL | 사내 Git 주소가 있으면 그 URL을 별도로 전달 (본 문서에는 미기재) |
| 압축 배포 | `npm run build` 후 `dist/` 폴더 또는 저장소 전체 ZIP |

### 1.2 실시간관제 / 지도 관련 파일 (경로 기준: 저장소 루트)

| 역할 | 경로 |
|------|------|
| 관제 페이지(대시보드 탭) | `components/admin/views/AdminDashboard.tsx` (`state.activeTab === 'realtime_monitoring'`) |
| 지도 React 컴포넌트 | `components/admin/components/RealtimeMonitoringMap.tsx` |
| OSM(Leaflet) 마운트·뱃지·팝업 HTML | `components/admin/components/openStreetMonitoringMap.ts` |
| 관제 데이터 로딩(구인·구직·8분할 API·map-bundle) | `services/monitoring/realtimeMonitoringPayload.ts` |
| 관리자 관제 API 클라이언트 | `services/admin/monitorPostingsAdminApi.ts` |
| 지도 뷰포트·배지 스케일 유틸 | `services/map/monitorMapView.ts` |
| 네이버 지도 로더 / 지오코딩 | `services/map/naverMapsLoader.ts`, `services/map/naverGeocode.ts` |
| 지도 분리 팝업 라우트 | `components/admin/components/MonitorMapPopoutApp.tsx` |
| 지도 동기화 BroadcastChannel | `services/monitoring/monitorMapSyncChannel.ts` |
| 관리자 탭 키 | `components/admin/config/adminTabs.ts` (`realtime_monitoring`) |
| 사이드 메뉴 기본 항목 | `services/config/menuDefaults.ts` |
| API 폴링 주기 상수 | `services/admin/adminApiPollInterval.ts` (`ADMIN_API_POLL_MS`) |

---

## 2. 기술 정보

### 2.1 프론트 스택

| 항목 | 값 |
|------|-----|
| UI | **React 19** + **TypeScript** |
| 빌드 | **Vite 6** (`npm run dev` 기본 포트 **5174**) |
| 라우팅 | **react-router-dom** `HashRouter` — URL은 **`#/`** 해시 기반 |
| 차트 등 | recharts, lucide-react 등 (지도와 직접 무관 항목 생략 가능) |

### 2.2 지도 SDK

| 용도 | 기술 |
|------|------|
| 1순위 | **네이버 지도 JavaScript API** (클라이언트 키·`naver.maps` 로드 성공 시) |
| 폴백 | **Leaflet** + OpenStreetMap 타일 (`mountOpenStreetMap` in `openStreetMonitoringMap.ts`) |
| 주소 → 좌표 | 네이버 Geocode (`geocodeAddressToCoords`); 실패 시 시드 기반 근사 좌표 로직 있음 |

연동 시 **이미 네이버를 쓰고 있으면** 동일 스크립트 로드 방식을 맞추는 것이 가장 수월합니다.

### 2.3 API 베이스 URL (관리자가 호출하는 Origin)

우선순위는 코드상 다음과 같습니다. (`services/admin/memberSignupApi.ts`의 `getMemberAdminApiBase()`)

1. **`VITE_ADMIN_API_BASE_URL`** (빌드 시 env, **권장**)
2. 없으면 **`VITE_CONFIG_API_BASE_URL`**
3. 없으면 코드 기본값 **`https://ilkkun.store`** (상수 `ILKKUN_DEFAULT_ADMIN_API_ORIGIN`)

**요청 URL 형태**

- 베이스: `https://도메인` (끝의 `/api`는 **붙이지 않음**. 경로가 `/api/admin/...` 로 시작)
- 예: `GET https://ilkkun.store/api/admin/realtime-monitoring/map-bundle`

개발 예: `http://127.0.0.1:포트` — 실제 Node 리스닝 포트에 맞춤.

### 2.4 관리자 인증 방식

PC 관리자 SPA에서 관제·회원 등 **관리자 API** 호출 시:

| 항목 | 내용 |
|------|------|
| 헤더 | **`Authorization: Bearer <토큰>`** |
| env 이름 (프론트 빌드) | **`VITE_ADMIN_API_BEARER`** — 값이 있으면 위 Bearer로 전송 |
| 구현 위치 | `services/admin/memberSignupApi.ts`, `services/admin/monitorPostingsAdminApi.ts` 등 `buildHeaders()` 패턴 동일 |

**백엔드(Node `mobile/server/index.mjs`)**

- 환경변수 **`ILKKUN_ADMIN_TOKEN`** 이 비어 있으면: `requireAdminApi`는 **통과**(개발 편의).
- 값이 있으면: 다음 중 하나가 토큰과 일치해야 `next()`  
  - `Authorization: Bearer <ILKKUN_ADMIN_TOKEN>`  
  - 또는 헤더 **`x-ilkkun-admin`** / **`x-ilkkun-admin-token`** 에 동일 값

**민감 정보 기입 예시 (문서/메일용)**

```http
Authorization: Bearer <ILKKUN_ADMIN_TOKEN과 동일한 문자열>
```

실제 문자열은 별도 보안 채널로만 전달.

### 2.5 HTTP 클라이언트

관제·회원 API 모듈은 **`fetch`** 를 직접 사용합니다. (전역 axios 인스턴스 필수 아님.)  
다른 프로젝트에서 붙일 때는 동일 헤더로 `fetch`/`axios` 모두 가능합니다.

---

## 3. 동작·화면

### 3.1 지도 화면 “라우트” (Hash)

| 화면 | 해시 URL |
|------|-----------|
| 메인 관리자(로그인 후) | `#/` (또는 `#`) — 탭은 내부 state, URL path로 구분하지 않음 |
| 실시간관제 | 사이드바에서 **「실시간관제」** 클릭 → `activeTab === 'realtime_monitoring'` |
| 지도만 분리 창 | **`#/monitor-map-popout`** (`window.open(..., '#/monitor-map-popout')`) |

즉, **전통적인 `/admin/realtime-map` 형 path 라우트가 아니라**, SPA 내부 탭 + 해시 보조입니다.

### 3.2 지도에 표시되는 것

| 레이어 | 설명 |
|--------|------|
| 매칭 선 + 출발/도착 뱃지 | `MonitorMatchArrow[]` — 구인/구직/일당/알바/심부름 등 세그먼트별 색 |
| 거래·임대 핀 | `MonitorTradePin[]` — 부동산·폐업제품(상품경매)·점포임대 |
| 회원 핀 | `MonitorMemberPin[]` — 가입 회원 주소/좌표 + (옵션) map-bundle의 구직 핀 |
| 클러스터 | 현재 구현은 **마커 단위** 중심 (대량 클러스터 라이브러리는 미사용) |

데이터 소스 요약:

- Node **`readJobsFile()`** (`jobs.json` 또는 DB 동기화) + 8개 분할 GET + **`/api/admin/realtime-monitoring/map-bundle`**
- 관리자 API가 켜져 있으면 **로컬 목(mock) 구인/구직은 지도에 섞지 않음** (`realtimeMonitoringPayload.ts`)

### 3.3 폴링 주기

| 상수 | 값 |
|------|-----|
| `ADMIN_API_POLL_MS` | **5000** (5초) |

실시간매칭·회원 목록 등 관리자 자동 갱신과 동일 주기입니다. PC도 동일 유지가 기본값입니다.

---

## 4. 서버 (백엔드)

### 4.1 PC 관리자가 부르는 관제 API가 어디에 있나?

| 구분 | 내용 |
|------|------|
| 본 프로젝트 기준 | **Node** `mobile/server/index.mjs` 한 벌에 `/api/admin/realtime-monitoring/*` 구현 |
| Spring 등 다른 서버만 쓰는 경우 | 동일 경로·동일 응답 형태로 **프록시 또는 이식** 필요. 특히 **`map-bundle`** 이 없으면 프론트의 좌표 우선 로직이 약해질 수 있음 |

### 4.2 관제용 REST 목록 (모두 `GET`, `requireAdminApi`)

**세그먼트 8개** (응답: `{ postings?, seekers?, items?, segment?, serverTime? }` 형태 허용, 클라이언트는 `postings`/`seekers`/`items`/`jobs` 파싱)

| Path |
|------|
| `/api/admin/realtime-monitoring/recruit` |
| `/api/admin/realtime-monitoring/seeker` |
| `/api/admin/realtime-monitoring/daily` |
| `/api/admin/realtime-monitoring/alba` |
| `/api/admin/realtime-monitoring/store-transfer` |
| `/api/admin/realtime-monitoring/product-auction` |
| `/api/admin/realtime-monitoring/store-lease` |
| `/api/admin/realtime-monitoring/errand` |

**통합 번들 (좌표 기반 선 권장)**

| Path | 설명 |
|------|------|
| `/api/admin/realtime-monitoring/map-bundle` | `{ lines, stores, members, serverTime }` — 모바일 `jobs`와 동일 규칙으로 계산 |

**구버전 폴백 (클라이언트가 순차 시도)**

- `/api/admin/monitor-postings`
- `/api/admin/realtime-monitoring/postings`

### 4.3 `map-bundle` 응답 개요 (필드명)

```json
{
  "stores": [
    {
      "id": "…",
      "segment": "구인",
      "name": "…",
      "address": "…",
      "latitude": 37.5,
      "longitude": 127.0,
      "category": "…",
      "status": "…"
    }
  ],
  "members": [ { "id", "segment", "name", "address", "latitude", "longitude", … } ],
  "lines": [
    {
      "id": "errand_<jobId>" | "match_<postingId>_<seekerId>",
      "kind": "errand" | "match",
      "segment": "심부름" | "구인" | …,
      "from": { "lat": 0, "lng": 0 },
      "to": { "lat": 0, "lng": 0 }
    }
  ],
  "serverTime": "ISO-8601"
}
```

---

## 5. 빌드·배포 (참고)

Windows PowerShell 예:

```powershell
cd C:\ilkkun\admin
npm ci
npm run build
```

서버에 `dist` 반영 + Nginx + Node 갱신은 사내 스크립트 `scripts/deploy-admin-spa-and-node-api.ps1` 등 참고.

---

## 6. 체크리스트 (연동 담당자용)

- [ ] `VITE_ADMIN_API_BASE_URL` — 운영/개발 API Origin
- [ ] `VITE_ADMIN_API_BEARER` — Node에 `ILKKUN_ADMIN_TOKEN` 설정 시 **동일 값**
- [ ] CORS: 관리자 SPA Origin에서 `GET /api/admin/...` 허용 여부
- [ ] HTTPS 혼합 콘텐츠: 페이지가 HTTPS면 API도 HTTPS 권장
- [ ] `jobs` 데이터: `jobs.json`(또는 DB)에 실제 모바일 등록 건이 있는지, 데모 데이터 제거 여부

---

문서 버전: 저장소 기준 자동 생성 요약. 수정 시 이 파일만 갱신하면 됩니다.

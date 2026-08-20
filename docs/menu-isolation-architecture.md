# 메뉴별 독립 아키텍처 (Mobile · DB · PC Admin)

> **규칙 복제 금지:** 에이전트 가드레일은 `mobile/.cursor/rules/menu-isolation.mdc` 만 따른다. 이 문서는 구조 설명 SSOT 이다.

> **2026-07 기준:** 통합 `ProgressHistoryView`·`SubPageViewMatchHistory`·`MatchHistoryLegacyRedirect` 는 **완전 삭제**됨. 매칭 내역은 각 메뉴 `{Menu}MatchTab` 만 사용.

## 1. 모바일 앱 셸 — 레지스트리 패턴

앱 셸(`MobileApp`, `MobileDashboard`, `aggregateMenuTradeChat` 등)은 **개별 메뉴 store·repo를 직접 import 하지 않습니다.** 대신 bootstrap + registry + shell API 3단으로 격리합니다.

```mermaid
flowchart TB
    subgraph Shell["앱 셸 (공통)"]
        MA[MobileApp.tsx]
        MD[MobileDashboard.tsx]
        HMR[useMatchRealtime.ts]
    end

    subgraph Registries["레지스트리 (셸 API)"]
        R1[menuTradeChatRegistry + bootstrap]
        R2[menuHomeBadgeRegistry + bootstrap]
        R3[mobilePageRegistry]
    end

    subgraph Menus["메뉴 독립 영역"]
        G[guin/ · services/guin/]
        J[gujik/ · services/gujik/]
        D[daily/ · services/daily/]
        A[alba/ · services/alba/]
        S[store/ · services/storeTransfer/]
        AU[auction/ · services/auction/]
        L[lease/ · services/lease/]
        E[errand/ · services/errand/]
    end

    MA --> R1
    MA --> R2
    MA --> R3
    MD -->|onMouseEnter prefetch| Menus
    HMR -->|sseEvent per menuKey| Menus

    G -.->|register| R1
    J -.->|register| R1
    G -.->|register| R2
    J -.->|register| R2
```

| 레이어 | 경로 | 역할 |
|--------|------|------|
| 채팅 셸 | `services/menuIsolation/menuTradeChat*` | 메뉴별 `*ChatStore` 등록·목록·관리자 문의 |
| 홈 뱃지 | `services/menuIsolation/menuHomeBadge*` | 메뉴별 진행·등록 건수 (통합 MH peek **금지**) |
| 페이지 라우팅 | `components/mobile/registry/mobilePageRegistry.ts` | `구인`→`GuinPageMain` 등 — **`match` 통합 키 없음** |
| Repo 경계 | `services/{menu}/{menu}RepoAccess.ts` | 목록·MH 캐시 스코프 분리 |
| 성능 | `services/perf/menuPerfMode.ts` | `repoAccess` · `sseEvent` · `render` 샘플 (운영 opt-in) |

## 2. 삭제된 레거시 (복구 금지)

`npm run verify:progress-history-isolation` 이 아래 파일 **재생성을 차단**합니다.

| 삭제됨 | 대체 |
|--------|------|
| `ProgressHistoryView.tsx` 등 통합 진행내역 UI | 각 `{Menu}MatchTab` |
| `SubPageViewMatchHistory` · `MatchHistoryLegacyRedirect` | 사이드 메뉴 차단 + 홈 복귀 |
| `services/progress/progressHistory*` | 메뉴별 `*MatchTabPrep` |
| `matchHistory/compactMatchHistoryItems` | `menuHomeBadge*` per-menu |

**유지 (공용 유틸):** `services/progress/progressMatchTabDateFilter.ts` — closeout·심부름 매칭 탭 날짜 필터만.

## 3. 전체 스택 구조 (DB · 서버 · 관리자)

```mermaid
flowchart TB
    subgraph Mobile["📱 모바일"]
        M1["{Menu}PageMain\nReact.lazy + prefetch"]
        M2["{menu}RepoAccess"]
        M3["offline_jobs_live_{menu}"]
    end

    subgraph Server["🖥️ Node"]
        S1["/guin /gujik /daily /alba\n/store-transfer /lease /auction /errand"]
        S2["POST /api/menu-perf/samples"]
        S3["GET /api/admin/menu-perf/summary"]
    end

    subgraph DB[(PostgreSQL)]
        D1["mobile_jobs_guin … mobile_jobs_errand"]
    end

    subgraph Admin["💻 PC 관리자"]
        A1["PerfDashboardView\n#/perf-dashboard"]
        A2["perfMonitor.ts"]
    end

    M2 --> S1 --> DB
    M1 -->|VITE_MENU_PERF_REPORT=1| S2
    A2 --> S3
    A1 --> A2
```

## 4. 메뉴별 DB 테이블 매핑

| 메뉴 (UI) | id | 테이블 | 서버 라우트 |
|-----------|---------|--------|-------------|
| 구인 | `guin` | `mobile_jobs_guin` (레거시 `mobile_jobs_recruit`) | `GET /api/guin` |
| 구직 | `gujik` | `mobile_jobs_gujik` (레거시 `mobile_jobs_search`) | `GET /api/gujik` |
| 일당 | `daily` | `mobile_jobs_daily` | `GET /api/daily` |
| 아르바이트 | `alba` | `mobile_jobs_alba` | `GET /api/alba` |
| 부동산 | `store` | `mobile_jobs_store` (레거시 `mobile_jobs_store_transfer`) | `GET /api/store-transfer` · `/api/store` |
| 상품판매 | `auction` | `mobile_jobs_auction` (레거시 `mobile_jobs_closeout`) | `GET /api/auction` |
| 심부름 | `errand` | `mobile_jobs_errand` | `GET /api/errand` |

원글 등록/수정/삭제는 메뉴 전용 라우터 + `server/lib/<menu>/*OriginCrud` (구인은 `guinRoutes` 인라인). 삭제는 해당 메뉴 원글·MH 테이블만. 공용 `handlePostJobsCreate` 는 심부름 매칭내역 POST 만.

테이블 물리 rename 은 `039_canonical_menu_table_names.sql`. 적용 전에는 레거시 테이블을 읽고 씁니다.
~~통합 매칭내역 `match`~~ — **라우트 제거됨.**

## 5. 성능 모니터링

| 모듈 | 수집 위치 | DEV 콘솔 | 서버 샘플 |
|------|-----------|----------|-----------|
| `repoAccess` | `guinRepo`·`gujikRepo` `get*List` | ≥50ms `[menu-perf][ALERT]` | `VITE_MENU_PERF_REPORT=1` |
| `sseEvent` | `realtimeEventPerf.ts` | ≥6ms `[realtime-perf]` | 동일 |
| `render` | `recruitPerf.ts` (`measureRecruitOp`) | ≥8ms `[recruit-perf]` | 동일 |

- **관리자:** 사이드바 **성능모니터링** · `#/perf-dashboard` · 임계치 **50ms** 초과 시 모듈·연산 상세 표
- **운영:** 기본 OFF — 스테이징/진단 시에만 `VITE_MENU_PERF_REPORT=1` 빌드

## 6. 자동 검증 (CI · 커밋 · 배포)

```bash
# 모바일 7종 격리 스크립트
cd mobile && npm run verify:menu-isolation

# 루트 계약 검증에 포함됨
npm run verify:contracts   # → verify:menu-isolation-extra
npm run verify:all

# Git pre-commit (1회 설치)
npm run install:git-hooks

# 빠른 배포도 최소 격리 검증 수행
npm run ship:all:fast
```

| 스크립트 | 검사 내용 |
|----------|-----------|
| `verify-errand-menu-isolation` | 심부름 ↔ 타 메뉴 import 금지 |
| `verify-closeout-menu-isolation` | 상점·경매·임대 MenuPage* 레거시 금지 |
| `verify-trade-chat-scope` | TradeChatView = 운영 문의만 |
| `verify-progress-history-isolation` | ProgressHistory* 파일 재생성 금지 |
| `verify-menu-trade-chat-shell` | 셸이 개별 ChatStore 직접 import 금지 |
| `verify-menu-home-badge-isolation` | 홈 뱃지 registry 외 cross-menu 금지 |

## 7. 인증(Auth) — 메뉴 공통 (의도적)

로그인·Bearer·`assertJobWriteAllowed` 는 메뉴와 무관하게 **공통**. 데이터 저장소만 메뉴별 테이블로 분리합니다. (상세는 이전 §6 Auth 절과 동일.)

## 8. Deprecated 서버 함수

| 함수 | 대체 |
|------|------|
| `readJobsFromPostgres()` | `readJobsListNarrow(menuKey, wantType)` |
| `writeJobsToPostgres(list)` | `upsertJobToPostgres(job)` |

---

**신규 협업자 체크리스트**

1. 메뉴 기능은 `components/{menu}/` + `services/{menu}/` 에만 추가
2. 셸·common 에서 타 메뉴 repo/store import 금지 → registry 등록
3. 커밋 전 `npm run verify:menu-isolation` (또는 `install:git-hooks`)
4. 운영 perf 는 `VITE_MENU_PERF_REPORT` 로만 켜기

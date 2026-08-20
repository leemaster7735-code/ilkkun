# 구인 — PC 관리자 「실시간완료」 연동 (구현됨)

모바일 구인 라이브 목록에서 내려간 뒤 PC 관리자에 노출·저장되는 규칙입니다.  
Node `server/lib/guinListingLifecycle.mjs` · `GET /api/admin/jobs/realtime-complete` · Admin `live_completed` 가 아래 필드·상태와 맞춰져 있습니다.

## 라이브 목록 유지 (구인 탭)

- `type`: `posting`
- `matchSourcePage` / `page`: `구인`
- `recruitTotal`: 1~5
- `recruitCompletedCount` &lt; `recruitTotal` (N명 모두 매칭완료 전까지 유지)
- `adEndDate` 가 오늘 이전이 **아님**

## 라이브에서 제거 → 실시간완료 (저장)

**조건 (하나라도 해당):**

1. `recruitCompletedCount >= recruitTotal` (모집 정원 전원 매칭완료), **또는**
2. `adEndDate` 종료 **이후**이고 `recruitCompletedCount >= 1` (기간 내 최소 1건 매칭완료)

**권장 JSONB / 컬럼:**

| 필드 | 값 |
|------|-----|
| `guinListPhase` | `admin_realtime_complete` |
| `archivedToAdminRealtime` | `true` |
| `archivedAt` | ISO timestamp |
| `hideFromGuinList` | `true` |

**관리자 API (구현됨 — `mobile/server/index.mjs`):**

- `GET /api/admin/jobs/realtime-complete?matchSourcePage=구인`
  - 응답: `{ postings: LiveMatchingAdminRow[], matchSourcePage, serverTime }`
  - `archivedToAdminRealtime` 또는 `guinListPhase=admin_realtime_complete` 인 구인 원글만
  - **등록자(왼쪽)**: 원글 `tradeName`·`storeName` 등 기업명 우선
  - **신청자(오른쪽 `target`)**: 동일 원글의 완료 MH(`구인확정`·`matchCompletedAt`) 조인 — 원글 finalize 시 `matchRequester*` 가 비워지므로 MH에서 복원
  - 모집 N명·완료 M건이면 완료 MH마다 카드 1행 (`id`: `원글id::MHid`)

**서버 자동 처리 (구현됨):**

- `PATCH /api/jobs/:id` · `POST /api/jobs/match-confirm` 직후 `applyGuinLifecycleAfterOriginUpsert`
- `expireStaleLiveMatches` tick 에 `expireGuinListingLifecycle` (광고 종료 분)

## 라이브에서 제거 → 완전 삭제 (미저장)

**조건:** `adEndDate` 종료 **이후**이고 `recruitCompletedCount === 0`

- Soft delete (`isDeleted: true`) 또는 hard purge
- PC 실시간완료·영구 저장 **하지 않음**

## 매칭내역 (MH)

- 신청자 1인당 MH 행 1건 (`isMatchHistory: true`, `matchOriginId` = 원글 id)
- 모집 3명·신청 2명 → 등록자 매칭내역(구인 필터)에 **카드 2개**
- 상태: `구인매칭진행` + `matchWindowExpiresAt` (30분)

## 상세 열람 (모바일)

| 역할 | 타인 구인 원글 상세 |
|------|---------------------|
| 등록자(본인) | 가능 (수정·삭제) |
| 다른 기업회원 | **불가** |
| 개인회원(일꾼) | 가능 (매칭 신청) |

구현: `services/recruitMenuRules/recruitPageRules.ts` → `canOpenDetail`

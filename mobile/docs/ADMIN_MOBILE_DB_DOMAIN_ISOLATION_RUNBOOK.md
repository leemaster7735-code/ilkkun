# PC 관리자·모바일 DB 도메인 분리 런북

## 1) 목적

- 공통 데이터는 최소화하고, 모바일 메뉴 데이터는 물리 테이블로 분리합니다.
- 기존 API JSON 계약은 유지하면서 DB 저장소만 점진적으로 전환합니다.

## 2) 적용 파일

- `server/migrations/009_admin_mobile_domain_isolation.sql`
- `server/index.mjs` (jobs read-switch + dual-write)
- `server/scripts/migrate-mobile-jobs-by-menu-to-isolated.mjs`
- `server/scripts/verify-mobile-jobs-isolation.mjs`

## 3) 마이그레이션 적용

```bash
cd /var/www/ilkkun-mobile
psql -v ON_ERROR_STOP=1 -d "$ILKKUN_DB_NAME" -f server/migrations/009_admin_mobile_domain_isolation.sql
```

## 4) 데이터 이관 (먼저 dry-run)

```bash
cd /var/www/ilkkun-mobile
DRY_RUN=1 node server/scripts/migrate-mobile-jobs-by-menu-to-isolated.mjs
DRY_RUN=0 node server/scripts/migrate-mobile-jobs-by-menu-to-isolated.mjs
```

## 5) 일치 검증

```bash
cd /var/www/ilkkun-mobile
node server/scripts/verify-mobile-jobs-isolation.mjs
```

## 6) 회귀 점검

- `GET /api/jobs` 응답 정상
- 관리자에서 jobs 관련 저장/수정 동작 정상
- 모바일 목록 조회 정상
- 광고 API(`mobile-banners`, `mobile-page-banners`) 정상

## 7) 롤백

- 코드 롤백: `server/index.mjs` 이전 버전으로 복귀
- DB는 확장형(신규 테이블 추가)이라 즉시 DROP하지 않고 유지

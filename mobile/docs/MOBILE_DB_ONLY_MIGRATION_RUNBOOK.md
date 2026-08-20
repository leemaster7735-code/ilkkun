# 모바일 DB 전용 전환 + 전체 데이터 정리 실행 가이드

## 1) 사전 점검 (운영 DB 실측)

```bash
cd /var/www/ilkkun-mobile
node server/scripts/inspect-live-db-schema.mjs > /tmp/inspect-live-db-schema.json
```

확인 포인트:
- `missingTables` 가 비어 있는지
- `jobs` 컬럼에 `id/body/updated_at`이 존재하는지
- `mobile_banner_docs` 제약이 `page:<slot>`을 허용하는지

## 2) DB 정합 패치 적용

```bash
psql -v ON_ERROR_STOP=1 -d "$ILKKUN_DB_NAME" -f deploy/postgresql/05-db-align-mobile-db-only.sql
```

## 3) 서버 코드 배포 + 재기동

```bash
sudo systemctl restart ilkkun-node
sudo systemctl status ilkkun-node --no-pager
```

## 4) 데이터 전체 정리 Dry-run

### A. DB 직접 스크립트

```bash
cd /var/www/ilkkun-mobile
DRY_RUN=1 INCLUDE_REGISTRATIONS=1 node server/scripts/purge-mobile-all-data.mjs
```

### B. 관리자 API

```bash
curl -sS -X POST "http://127.0.0.1:8888/api/admin/data/purge-mobile-all" \
  -H "Authorization: Bearer <ILKKUN_ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"dryRun":true,"includeRegistrations":true}'
```

## 5) 실제 정리 실행

```bash
cd /var/www/ilkkun-mobile
DRY_RUN=0 INCLUDE_REGISTRATIONS=1 node server/scripts/purge-mobile-all-data.mjs
```

또는:

```bash
curl -sS -X POST "http://127.0.0.1:8888/api/admin/data/purge-mobile-all" \
  -H "Authorization: Bearer <ILKKUN_ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"dryRun":false,"includeRegistrations":true}'
```

## 6) 검증 체크리스트

- `GET /api/jobs` 결과 0건
- `GET /api/community/posts` 결과 0건
- `GET /api/mobile-banners` 결과 빈 배열
- `GET /api/mobile-page-banners` 모든 슬롯 빈 배열
- `GET /api/notifications` 인증 계정에서 빈 목록(또는 기본값) 응답
- PC 관리자 배너 저장/조회 정상
- 모바일 등록/수정/삭제 재동작 확인

## 7) 장애 시 로그 확인

```bash
journalctl -u ilkkun-node -f | grep -E "db-only|403-debug|job-auth|purge mobile all"
```


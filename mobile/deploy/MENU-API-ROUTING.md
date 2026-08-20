# 메뉴 ↔ API ↔ Nginx (운영 기준)

| 메뉴·기능 | 모바일 API | Nginx | upstream |
|-----------|------------|-------|----------|
| 로그인·가입 | `/api/registrations/*`, `/api/auth/*` | registrations, auth/sms | **Node** 8888 |
| 구인·구직·일당 **목록**(운영 기본) | **`GET /api/guin`**, **`/guin/seekers`** | `^~ /api/guin` | **Node** 8888 |
| 구인·구직 **목록**(레거시) | `GET /api/jobs?type=posting\|seeker` | `^~ /api/jobs` | **Spring** 9090 |
| 아르바이트·부동산·임대 **목록** | **`GET /api/alba`**, **`/store-transfer`**, **`/lease`** | 각 `^~` location | **Node** 8888 |
| 구인·구직 **등록·수정·삭제** | `POST/PATCH/DELETE /api/guin` | `^~ /api/guin` | **Node** 8888 |
| 상품경매 **목록** | `GET /api/jobs?type=posting` + 경매 필터 | `^~ /api/jobs` | **Spring** |
| 상품경매 **CRUD** | `/api/auction` | `^~ /api/auction` | **Node** |
| 심부름 | `/api/errand` | `^~ /api/errand` | **Node** |
| 매칭내역 | **`GET /api/jobs/matches`** | `^~ /api/jobs/matches` (**`/api/jobs` 보다 위**) | **Node** |
| 매칭 요청 | `/api/match/*`, `/api/jobs/matches/*` | match, jobs/matches | **Node** |
| 실시간 SSE | `/api/jobs/events/stream` | `^~ /api/jobs/events/` | **Node** |
| 커뮤니티 | `/api/community/` | `^~ /api/community/` | **Node** |
| 메인 배너 | `/api/mobile-banners/top`, `bottom` | `^~ /api/mobile-banners` | **Node** |
| 페이지 광고·공지 | `/api/mobile-page-banners`, notices | 각 location | **Node** |

## 502가 날 때 (로그인 직후 matches·배너·notifications 등)

1. **`location ^~ /api/jobs` 가 `/api/jobs/matches` 보다 위에 있으면** 매칭내역·SSE가 Spring(9090)으로 가 502 — `nginx-ilkkun-site.conf` 에 `jobs/matches`·`jobs/events` 블록이 **jobs 보다 위**인지 확인.
2. Spring(9090)·Node(8888) 프로세스: `ss -tlnp | grep -E '9090|8888'`
3. `curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8888/api/jobs/matches`
4. Nginx 반영 후 모바일 `npm run build` 배포·브라우저 강력 새로고침.

## 404가 날 때

1. **`/api/alba`, `/api/store-transfer`, `/api/lease` 는 쓰지 않습니다.** (Spring에 없음 → 404 정상)
2. 모바일 빌드가 **`/api/jobs`** 를 호출하는지 Network 탭에서 확인.
3. Nginx: `grep 'location \^~ /api/jobs' /etc/nginx/sites-enabled/ilkkun` → `ilkkun_spring_api` 인지 확인.
4. Spring: `curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:9090/api/jobs?type=posting`

## 서버 반영

```bash
sudo cp /var/www/ilkkun-mobile/deploy/nginx-ilkkun-site.conf /etc/nginx/sites-available/ilkkun
sudo ln -sf /etc/nginx/sites-available/ilkkun /etc/nginx/sites-enabled/ilkkun
sudo nginx -t && sudo systemctl reload nginx
```

웹: `npm run build` 후 `/var/www/ilkkun-web/mobile/` 배포.

## Node 분리 API (운영 기본)

프로덕션 빌드는 **`VITE_USE_NODE_SPLIT_JOBS_API=1`** (또는 미설정 시 `jobsListRouting` 이 PROD 에서 Node 분리 기본).
Spring `GET /api/jobs` 만 쓰려면 빌드 시 `VITE_USE_NODE_SPLIT_JOBS_API=0`.

통합 점검: `node scripts/verify-production-integration.mjs`

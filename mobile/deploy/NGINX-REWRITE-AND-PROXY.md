# Nginx `rewrite` + `proxy_pass` (일꾼 ilkkun)

## 역할

| 지시어 | 역할 |
|--------|------|
| **`proxy_pass`** | 클라이언트 요청을 **백엔드 upstream**(Spring 9090 / Node 8888)으로 **전달**합니다. Host·X-Forwarded-* 헤더와 함께 URI를 넘깁니다. |
| **`rewrite … break`** | upstream으로 보내기 **직전**에 URI를 **바꿉니다**. `^/api/(.*)$` → `/$1` 이면 `/api/jobs` → `/jobs`. `break`는 이 location 안에서 더 이상 location 재매칭하지 않습니다. |

## 이 프로젝트에서 rewrite가 필요한 경우 / 아닌 경우

- **Spring** (`ilkkun-api`): `server.servlet.context-path=/api`  
  - 컨트롤러 `@GetMapping("/jobs")` → 실제 URL **`/api/jobs`**  
  - 이 경우 Nginx는 URI를 **그대로** 넘기면 됩니다. **`rewrite`로 `/api`를 제거하면 404**가 납니다.
- **Node** (`server/index.mjs`): 라우트가 `app.get('/api/jobs', …)` 형태 → 역시 **`/api` 유지**가 맞습니다.

`rewrite ^/api/(.*)$ /$1 break` 는 Spring/Node가 **루트(`/`)에서 `/jobs`만** 듣도록 배포했을 때(즉 `context-path` 없음) 쓰는 패턴입니다.

## 운영 권장 (하이브리드)

| 경로 | upstream | rewrite |
|------|----------|---------|
| `/api/jobs` (GET 목록 `?type=` 만) | Spring | **없음** |
| `/api/jobs/matches`, `/api/jobs/events/` | Node | **없음** |
| `/api/match`, `/api/matches` | Node | **없음** |
| `/api/guin`, `/api/auction`, `/api/errand` (레거시) | Spring | **없음** |
| `/api/community`, `/api/mobile-banners`, `/api/registrations`, … | Node | **없음** |

전부 Spring으로 옮기려면 해당 API를 Spring에 **구현한 뒤** location만 바꿉니다. rewrite만 추가해서는 Node 전용 API가 동작하지 않습니다.

## 일괄 패치 스크립트

- **운영 안전(구인 계열만 Spring)**: `apply-nginx-jobs-spring-only.sh`
- **실험용(모든 node → spring + rewrite)**: `patch-nginx-all-node-to-spring-rewrite.sh` — Spring에 `context-path`가 있으면 **사용 금지**

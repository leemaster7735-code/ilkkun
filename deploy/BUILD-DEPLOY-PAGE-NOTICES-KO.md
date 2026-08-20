# 페이지 공지 연동 — 빌드 · 배포 · Nginx 반영 (복붙용)

공지 API(`GET/PUT /api/mobile-page-notices`)는 **Node(`mobile/server`, 예: `127.0.0.1:8888`)** 에서 처리합니다. Nginx에서 **`location /api/` 가 Spring으로만 가도록만 두면** 공지 경로가 Spring으로 떨어져 **502·404**가 납니다. 아래 **우선 매칭(`^~`) 블록**을 **`location /api/ {` 보다 위**에 두세요.

---

## 0. (선택) 계약 검증

저장소 루트 (`ilkkun`):

```powershell
cd C:\ilkkun
npm run verify:contracts
```

(공지 키·등록 카테고리 키·`ERRAND_CATEGORY_CANONICAL` 정렬을 한 번에 검사합니다. `verify:contracts` 는 선행으로 `verify:nvmrc`(루트·`admin/.nvmrc`)를 포함합니다. 공지만 보려면 `npm run verify:page-notice-contract`. 심부름 규칙 `node:test`까지 포함하려면 `npm run verify:all`. 모노레포를 GitHub 루트로 쓸 때는 Actions **`verify-all (dispatch)`** 워크플로에서 `workflow_dispatch` 로 동일하게 `verify:all` 검증을 돌릴 수 있습니다.)

---

## 1. 로컬 빌드 (관리자 + 모바일 웹)

저장소 루트:

```powershell
cd C:\ilkkun
npm run build:all:verify
```

(계약 검증 + 심부름 `node:test`인 `verify:all` 후 `build:all`.) 검증 없이 빌드만 하려면 `npm run build:all` 또는 `bash deploy/build-all.sh --skip-verify` / `.\deploy\build-all.ps1 -SkipVerify`.

또는 각각:

```powershell
cd C:\ilkkun\admin
npm run build

cd C:\ilkkun\mobile
npm run build
```

관리자·모바일의 **실제 업로드 경로·zip·scp**는 기존 배포 문서를 따릅니다.

| 앱 | 상세 문서·스크립트 |
|----|-------------------|
| 모바일 웹 정적 | `mobile/deploy/BUILD-AND-DEPLOY-WEB-KO.txt`, `npm run deploy:web -- -Target user@호스트` |
| 관리자 SPA | `admin/package.json` 의 `deploy:*`, `admin/deploy/` 스크립트 |

---

## 2. Nginx — Node로 보내는 조각 (필수)

`upstream ilkkun_node_api { server 127.0.0.1:8888; }` 가 없으면 `proxy_pass` 를 **`http://127.0.0.1:8888`** 로 바꿉니다.

**`443` 의 `server { ... }` 안**, **`location /api/ {` 바로 위**에 붙입니다:

```nginx
    # 페이지별 상단 공지 — Node (이 블록 없으면 /api/ 가 Spring 으로 가서 실패)
    location ^~ /api/mobile-page-notices {
        proxy_pass http://ilkkun_node_api;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
        client_max_body_size 5m;
    }
```

저장소에 같은 내용을 파일로 두었습니다.

- **통째 덮어쓰기(편집기 불필요)**: `deploy/nginx-ilkkun-site-OVERWRITE.conf` — 상단 주석에 `scp` → `cp` → `nginx -t` 순서 적음.
- 전체 사이트 예시: `admin/deploy/nginx-ilkkun-store-full-replace.conf`, `mobile/deploy/nginx-ilkkun-site.conf`
- 스니펫만: `deploy/nginx-snippet-api-mobile-page-notices.conf`

서버에서 설정 반영:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 3. 반영 확인

서버에서 (로컬 Node 듣는 경우):

```bash
curl -sS -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:8888/api/mobile-page-notices"
```

공개 도메인(예시):

```bash
curl -sS -o /dev/null -w "%{http_code}\n" "https://ilkkun.store/api/mobile-page-notices"
```

**200** 또는 본문이 비어 있어도 Node가 직접 응답하는 정상 패턴이면 됩니다. **502**이면 Nginx 업스트림·Node 기동을 확인합니다.

스크립트: 저장소 루트에서 `bash deploy/smoke-page-notices-api.sh` (환경 변수로 URL 지정 가능).

---

## 4. Node(8888) 기동

운영은 `mobile/deploy/` 의 systemd·PM2 예시, `00-SERVER-WORK-ORDER.md` 등 기존 절차를 따릅니다. 공지 저장은 관리자가 Bearer로 `PUT` 하므로 **`ILKKUN_ADMIN_TOKEN`** 등 서버 환경 변수는 기존과 동일해야 합니다.

# Firebase Android 클라이언트 설정 (FCM 필수)

앱 패키지명: `com.ilkkun.urban.connection`

## 왜 직접 만들 수 없는가

`google-services.json` 안의 `project_number` · `mobilesdk_app_id` · `api_key` 는
**Firebase 콘솔이 발급하는 비밀값**입니다. 임의로 채우면:

- Firebase 초기화 실패 → `fcmTokens=0` 지속
- 또는 빌드가 FCM 켜진 줄 알고 `register()` 후 **앱 강제 종료**

AI가 유효한 JSON을 “생성”하는 것은 불가능합니다. 콘솔에서 받은 파일만 유효합니다.

## 받는 방법 (5분)

1. https://console.firebase.google.com/ 접속
2. 일꾼 프로젝트 선택 (없으면 새 프로젝트 생성)
3. **프로젝트 설정** → **내 앱** → Android 앱 추가  
   - 패키지 이름: `com.ilkkun.urban.connection`
4. **google-services.json 다운로드**
5. 아래 **둘 중 하나**에 저장:

```text
mobile/secrets/google-services.json          ← 권장 (gitignore)
mobile/android/app/google-services.json
```

또는 PowerShell에서 파일 내용을 환경변수로:

```powershell
$env:ILKKUN_GOOGLE_SERVICES_JSON = Get-Content -Raw "C:\path\to\google-services.json"
```

6. 재빌드·배포:

```powershell
cd C:\ilkkun
$env:DEPLOY_SSH_TARGET = "root@175.126.82.222"
$env:ILKKUN_DEPLOY_TARGET = $env:DEPLOY_SSH_TARGET
npm run ship:mobile:web-apk
```

빌드 로그에 `google-services.json OK → VITE_FCM_ENABLED=1` 이 보이면 성공입니다.
AI ON 후 `fcmTokens=1` 알림이 떠야 합니다.

## 템플릿

구조만 보려면 `google-services.json.example` 참고.
**example 을 그대로 `google-services.json` 으로 복사해 쓰지 마세요.**

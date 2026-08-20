# 모바일 앱(안드로이드/iOS) 빠른 시작

## 1) 공통 준비

- Node.js 20+ 권장
- 루트: `c:\ilkkun\mobile`
- API 주소 확인: `VITE_CONFIG_API_BASE_URL=https://ilkkun.store/api`

## 2) 웹 번들 + 네이티브 동기화

```powershell
npm install
npm run mobile:sync
```

- `mobile:sync`는 `build` 후 `npx cap sync`를 실행합니다.
- `capacitor.config.ts`의 `webDir`는 `dist`를 사용합니다.

## 3) 안드로이드 실행

```powershell
npm run android:open
```

- Android Studio에서 `Run` 실행
- 디버그 APK 자동 빌드: `npm run android:apk:debug`

## 4) iOS 실행 (macOS 필요)

```powershell
npm run ios:open
```

- Xcode에서 팀/서명 설정 후 실행
- iOS 빌드/배포는 macOS + Xcode 환경에서만 가능합니다.

## 5) 라이브 개발 모드(선택)

```powershell
npm run dev:alt
npm run android:live:sync
```

- 같은 Wi-Fi에서 모바일 기기가 PC 개발 서버에 접근 가능해야 합니다.
- 라이브 모드 해제 후에는 다시 `npm run mobile:sync`로 번들 반영하세요.

## 6) 푸시 알림 (로컬 · FCM)

- **알림 동의 창**: 로그인 후 Capacitor `requestPermissions()` — Firebase 없이도 표시됩니다.
- **앱이 켜져 있거나 백그라운드(프로세스 생존)**: 로컬 알림 + Message11 알림음(폴링). `VITE_FCM_ENABLED` 불필요.
- **앱 완전 종료(kill) 푸시**: 아래 둘 다 있어야 합니다.
  1. `mobile/android/app/google-services.json` (Firebase 콘솔에서 다운로드)
  2. `.env` / 빌드 환경에 `VITE_FCM_ENABLED=1` 후 `npm run ship:production` 등으로 재빌드
- `VITE_FCM_ENABLED≠1` 이면 `PushNotifications.register()` 를 호출하지 않습니다(미설정 시 Android 강제 종료 방지).

## 7) 체크 포인트

- 로그인/회원가입/커뮤니티/채팅/광고 페이지에서 가로 스크롤이 없어야 함
- 노치/홈 인디케이터 영역에서 버튼이 가려지지 않아야 함
- Android 뒤로가기 이벤트(`ilkkun-android-back`)가 화면 전환과 충돌하지 않아야 함

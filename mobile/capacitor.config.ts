import type { CapacitorConfig } from '@capacitor/cli';

/**
 * 오프라인 번들: `npm run build` 후 postbuild 가 `npx cap copy`로 dist → android/ios 의 public 을 갱신합니다.
 * 라이브(브라우저와 동일): CAPACITOR_SERVER_URL=http://PC_LAN_IP:5180
 * → cap sync 시 WebView가 Vite 개발 서버를 로드합니다. 번들만 쓸 때는 환경 변수를 비우고 sync 하세요.
 *
 * 플랫폼: Android(`android/`) + iOS(`ios/`). iOS 빌드·서명·스토어 제출은 macOS + Xcode에서 진행합니다.
 */
const liveUrl = (process.env.CAPACITOR_SERVER_URL || '').trim();

const config: CapacitorConfig = {
  appId: 'com.ilkkun.urban.connection',
  appName: '일꾼',
  webDir: 'dist',
  android: {
    /** background-geolocation — 5분 후 WebView 위치/HTTP 스로틀 방지 */
    useLegacyBridge: true,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
  server: liveUrl
    ? {
        url: liveUrl,
        cleartext: true,
        androidScheme: 'http',
      }
    : {
      /**
       * WebView 가상 오리진 호스트는 API 실제 호스트(ilkkun.store)와 같으면 안 됨.
       * Android WebViewLocalServer 는 같은 호스트의 모든 URL( /api 포함)을 로컬 에셋으로 가로채
       * → fetch(https://ilkkun.store/api/…) 가 네트워크로 안 나가 TypeError(\"네트워크 요청에 실패\") 가 난다.
       *
       * 네이버 지도(NCP): 콘솔 「Application」→「Web 서비스 URL」에 현재 앱 페이지 오리진과 동일하게 등록.
       * 예: 이 설정이면 안드로이드 WebView 출처는 보통 https://localhost ― iOS 는 capacitor://localhost 일 수 있으니 각각 등록하거나 디바이스에서 window.location.origin 으로 확인.
       */
      hostname: 'localhost',
      androidScheme: 'https',
    },
};

export default config;
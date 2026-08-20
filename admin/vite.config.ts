import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig(({
  mode
}) => {
  const env = loadEnv(mode, process.cwd(), '');
  /** PC 관리자: `.env` 에 `VITE_ADMIN_API_BEARER` 없이 `ILKKUN_ADMIN_TOKEN` 만 있어도 번들에 포함되도록(서버와 동일 변수명 혼동 방지) */
  const adminBearerForClient = String(env.VITE_ADMIN_API_BEARER || env.ILKKUN_ADMIN_TOKEN || '').trim();
  const naverMapClientId = (env.VITE_NAVER_MAP_NCP_CLIENT_ID || '').trim();
  const devProxyNode =
    (env.VITE_DEV_PROXY_NODE_ORIGIN || '').trim().replace(/\/$/, '') || 'http://127.0.0.1:8888';

  return {
    plugins: [
      react(),
      /**
       * Tailwind v4 + Vite plugin (PostCSS 자동 처리).
       *
       *   ⚠️ 이전에는 `<script src="https://cdn.tailwindcss.com">` (runtime JIT) 를 썼지만,
       *      Chrome/Edge 처리 타이밍 차이로 *FOUC* + *번짐* 의 잠재적 원인이었습니다.
       *      이제 모바일과 동일하게 빌드 타임 PostCSS 로 모든 utility 를 *고정 CSS* 로
       *      뽑아내므로 두 브라우저가 *완전히 동일한 픽셀* 로 그립니다.
       */
      tailwindcss(),
      {
        name: 'ilkkun-admin-module-script-onerror',
        apply: 'build',
        transformIndexHtml(html) {
          /* 번들 404 시 빈 화면 대신 즉시 힌트 (일부 브라우저에서만 onerror 동작) */
          return html.replace(
            /<script type="module" crossorigin src="(\/assets\/[^"]+\.js)"><\/script>/,
            (_m, src) =>
              `<script type="module" crossorigin src="${src}" onerror="(function(){var r=document.getElementById('root');if(r&&!r.innerHTML.trim()){r.innerHTML='<div style=\\'min-height:100vh;padding:16px;font:14px monospace;white-space:pre-wrap;background:#1a1d24;color:#c8d0dc\\'>MODULE BUNDLE FAILED TO LOAD ❌\\\\n\\\\n${src} (404 또는 차단)\\\\n\\\\n dist 전체 배포·nginx root 확인</div>';}})()"><\/script>`,
          );
        },
      },
      {
        name: 'inject-admin-api-bearer-meta',
        transformIndexHtml(html) {
          if (!adminBearerForClient) return html;
          const safe = adminBearerForClient.replace(/"/g, '&quot;');
          return html.replace(
            /<meta name="ilkkun-admin-api-bearer" content="[^"]*"\s*\/?>/,
            `<meta name="ilkkun-admin-api-bearer" content="${safe}" />`,
          );
        },
      },
      {
        name: 'inject-naver-maps-sdk-html',
        transformIndexHtml(html) {
          if (!naverMapClientId) {
            return html.replace(
              '<!--__VITE_INJECT_NAVER_MAPS__-->',
              '<!-- Naver Maps SDK: VITE_NAVER_MAP_NCP_CLIENT_ID empty — OpenStreetMap fallback only -->',
            );
          }
          const idJson = JSON.stringify(naverMapClientId);
          /** Web 서비스 URL에 배포 도메인 등록 필수: https://admin.ilkkun.store/ , http://localhost:5174/ 등 */
          const src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpClientId=${encodeURIComponent(naverMapClientId)}&submodules=geocoder`;
          return html.replace(
            '<!--__VITE_INJECT_NAVER_MAPS__-->',
            `<!-- NCP Maps: 콘솔 Application > Web 서비스 URL에 admin 호스트를 추가하세요 -->\n` +
              `<script>window.__ILKKUN_NAVER_MAP_NCP_CLIENT_ID__=${idJson};</script>\n` +
              `<script type="text/javascript" charset="utf-8" src="${src}"></script>`,
          );
        },
      },
    ],
    define: {
      /** Vite 기본 env 와 병합: 빌드 시 `ILKKUN_ADMIN_TOKEN` 단독 설정 시에도 관리자 API Bearer 포함 */
      'import.meta.env.VITE_ADMIN_API_BEARER': JSON.stringify(adminBearerForClient),
      'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || ''),
      'process.env.USE_MOCK': JSON.stringify(env.VITE_USE_MOCK || env.USE_MOCK || 'false'),
      'process.env.GEMINI_NEXT_GEN_API_BASE_URL': JSON.stringify(env.GEMINI_NEXT_GEN_API_BASE_URL || ''),
      'process.env.GEMINI_NEXT_GEN_API_LOG': JSON.stringify(env.GEMINI_NEXT_GEN_API_LOG || ''),
      'process.env.IS_RR_BUILD_REQUEST': JSON.stringify(''),
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        react: path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
        '@': path.resolve(__dirname, './'),
        '@/': path.resolve(__dirname, './'),
        '@ilkkun/api': path.resolve(__dirname, '../packages/ilkkun-api/src'),
        '@ilkkun/rocket-brand': path.resolve(__dirname, '../packages/ilkkun-rocket-brand/src'),
        '@google/genai': path.resolve(__dirname, 'node_modules/@google/genai/dist/web/index.mjs'),
        '@ilkkun/errand-rules': path.resolve(__dirname, '../mobile/services/errand/errandMatchHistoryRules.ts'),
        '@ilkkun/geocode-normalize': path.resolve(__dirname, '../mobile/services/map/geocodeNormalize.ts'),
        '@ilkkun/map-markers': path.resolve(__dirname, '../mobile/services/map/futureBalloonMapMarker.mjs'),
      },
    },
    server: {
      fs: {
        allow: [path.resolve(__dirname, '..')],
      },
      // 127.0.0.1만 바인딩하면 Windows에서 브라우저가 localhost→IPv6(::1)로 붙을 때 연결 실패할 수 있음
      host: true,
      port: 5174,
      // 포트가 이미 쓰이면 다른 포트로 조용히 바뀌어 주소를 착각하기 쉬움 → 실패로 알림
      strictPort: true,
      open: true,
      /** 로그인 OTP(`/api/admin/pc-2fa/*`), SMS(`/api/auth/sms/*`) 등 — 로컬 Node(기본 8888) */
      proxy: {
        '/api': {
          target: devProxyNode,
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: true,
      // mobile 프로젝트 preview(4173)와 동시 실행 시 충돌 방지
      port: 4174,
      strictPort: true,
      open: true,
    },
  };
});

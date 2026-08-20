import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig(({
  mode
}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawBase = (env.VITE_BASE || '').trim();
  // 서브경로(/mobile/) 배포: VITE_BASE 미설정 시 프로덕션은 상대 경로(./)로 묶어 JS/CSS가 현재 문서 기준으로 로드됨.
  // base:'/' 로 빌드하면 브라우저가 /assets/... 를 루트에서 찾아 404 → 백지. Capacitor(webDir 루트)도 ./ 가 안전함.
  const base =
    rawBase === '' || rawBase === '/'
      ? mode === 'production'
        ? './'
        : '/'
      : rawBase.endsWith('/')
        ? rawBase
        : `${rawBase}/`;

  const geminiKey = (env.VITE_GEMINI_API_KEY || '').trim();
  const naverMapNcpClientId = (env.VITE_NAVER_MAP_NCP_CLIENT_ID || '').trim();

  return {
    base,
    /** 항상 프로젝트 루트 기준 dist (다른 cwd에서 vite를 돌려도 경로가 흔들리지 않게) */
    build: {
      outDir: path.resolve(__dirname, 'dist'),
      emptyOutDir: true,
      rollupOptions: {
        external: ['@capacitor-community/keep-awake'],
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('react-dom') || /[/\\]react[/\\]/.test(id)) return 'vendor-react';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('@ilkkun/')) return 'vendor-ilkkun';
          },
        },
      },
    },
    plugins: [
      react(),
      /** Tailwind v4 — 빌드 타임 utility CSS (cdn.tailwindcss.com runtime JIT 제거) */
      tailwindcss(),
      {
        name: 'ilkkun-build-stamp-in-html',
        transformIndexHtml(html) {
          if (html.includes('__ILKKUN_BUILD__')) return html;
          const stamp = new Date().toISOString();
          const tag = `<script>window.__ILKKUN_BUILD__=${JSON.stringify(stamp)}</script>`;
          return html.replace(/<head[^>]*>/i, (open) => `${open}\n    ${tag}`);
        },
      },
      {
        name: 'ilkkun-css-cache-bust',
        transformIndexHtml(html) {
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          return html.replace(
            /href="(\.\/)?styles\/(mobile\.(?:base|theme)\.css)"/g,
            (_m, prefix = '', file) => `href="${prefix || ''}styles/${file}?v=${stamp}"`,
          );
        },
      },
      {
        /** View-source hint: nginx /mobile/ must alias the same dir as ship:web -RemotePath (see deploy/MOBILE-DEPLOY-PATH.txt). */
        name: 'ilkkun-deploy-path-hint-in-html',
        transformIndexHtml(html) {
          if (html.includes('ilkkun-nginx-mobile-hint')) return html;
          const hint =
            '<!-- ilkkun-nginx-mobile-hint: /mobile/ is served from /var/www/ilkkun-mobile (alias) OR /var/www/ilkkun-web/mobile (try_files); ship:web updates BOTH by default (deploy/MOBILE-DEPLOY-PATH.txt) -->';
          return html.replace(/<head[^>]*>/i, (open) => `${open}\n    ${hint}`);
        },
      },
      {
        name: 'ilkkun-runtime-keys-in-html',
        transformIndexHtml(html) {
          const htmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');
          const parts: string[] = [];
          if (geminiKey && !htmlNoComments.includes('__ILKKUN_GEMINI_API_KEY__')) {
            parts.push(`window.__ILKKUN_GEMINI_API_KEY__=${JSON.stringify(geminiKey)}`);
          }
          if (naverMapNcpClientId && !htmlNoComments.includes('__ILKKUN_NAVER_MAP_NCP_CLIENT_ID__')) {
            parts.push(`window.__ILKKUN_NAVER_MAP_NCP_CLIENT_ID__=${JSON.stringify(naverMapNcpClientId)}`);
          }
          if (!parts.length) return html;
          const tag = `<script>${parts.join(';')}</script>`;
          return html.replace(/<head[^>]*>/i, (open) => `${open}\n    ${tag}`);
        },
      },
    ],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        react: path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
        '@': path.resolve(__dirname, './'),
        '@/': path.resolve(__dirname, './'),
        '@ilkkun/api': path.resolve(__dirname, '../packages/ilkkun-api/src'),
        '@ilkkun/rocket-brand': path.resolve(__dirname, '../packages/ilkkun-rocket-brand/src'),
        /** 심부름 MH 공개 출력 규칙 — Node `server/index.mjs`와 동일 파일 */
        '@ilkkun/errand-rules': path.resolve(__dirname, 'services/errand/errandMatchHistoryRules.ts'),
      },
    },
    define: {
      /** loadEnv + 빌드 시 항상 번들에 박힘(import.meta 외 이중 경로) */
      __ILKKUN_NAVER_MAP_CLIENT_ID_BUILD__: JSON.stringify(naverMapNcpClientId),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || ''),
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || ''),
      'process.env.GEMINI_NEXT_GEN_API_BASE_URL': JSON.stringify(env.GEMINI_NEXT_GEN_API_BASE_URL || ''),
      'process.env.GEMINI_NEXT_GEN_API_LOG': JSON.stringify(env.GEMINI_NEXT_GEN_API_LOG || ''),
      'process.env.USE_MOCK': JSON.stringify(env.VITE_USE_MOCK || env.USE_MOCK || 'true'),
      // 비우면 런타임(브라우저 오리진 / Capacitor는 import.meta·localStorage)에서 결정
      'process.env.API_BASE_URL': JSON.stringify(env.VITE_CONFIG_API_BASE_URL || ''),
      'process.env.IS_RR_BUILD_REQUEST': JSON.stringify(''),
      'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
      /** build-debug-apk 가 ILKKUN_APK_USE_LAN_API 로 빌드할 때만 '1' — 네이티브에서 사설 API 유지 허용 */
      'import.meta.env.VITE_ILKKUN_CAPACITOR_LAN_BUNDLE': JSON.stringify(
        String(process.env.VITE_ILKKUN_CAPACITOR_LAN_BUNDLE || '').trim() === '1' ? '1' : '',
      ),
    },
    server: {
      fs: {
        allow: [path.resolve(__dirname, '..')],
      },
      // true: LAN IP(예: 192.168.x.x)로 휴대폰 접속 가능. CLI --host 가 우선합니다.
      host: true,
      port: 5173,
      // admin(5174)과 동시에 dev 띄울 때 포트 혼동 방지 — 5173 고정
      strictPort: true,
      open: true,
      // LAN IP·호스트명 모두 허용(미설정 시 일부 Vite 버전에서 IP 접속 403)
      allowedHosts: true,
      // 휴대폰/LAN 접속 시 프론트에서 /api로 호출하면 PC의 8888 서버로 프록시
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8888',
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: true,
      port: 4173,
      strictPort: true,
      open: true,
      /** dev server와 동일 — preview에서도 /api 가 Node(8888)로 전달되도록 */
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8888',
          changeOrigin: true,
        },
      },
    },
  };
});

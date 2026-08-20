/**
 * Vite 빌드(dist) 후 Capacitor 웹 자산만 네이티브 프로젝트로 복사합니다.
 * android/app/src/main/assets/public 등에 오래된 index-*.js 가 남으면
 * 모바일(WebView)에서 코드 변경이 반영되지 않은 것처럼 보입니다.
 *
 * postbuild 에서 호출됩니다. android/ 또는 ios/ 가 없으면 스킵합니다.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const hasAndroid = existsSync(path.join(root, 'android'));
const hasIos = existsSync(path.join(root, 'ios'));

if (!hasAndroid && !hasIos) {
  process.exit(0);
}

/** APK 스크립트(build-*-apk.mjs)가 곧 cap sync 를 돌릴 때 postbuild cap copy 와 겹치면 Windows 에서 capacitor.settings.gradle 잠금 오류가 납니다. */
if (String(process.env.ILKKUN_SKIP_POSTBUILD_CAP_COPY || '').trim() === '1') {
  process.exit(0);
}

/**
 * Windows: npx.cmd 직접 spawn 이 실패하는 환경이 있어 cmd.exe 한 줄 실행(PATH 동일).
 * shell:true + args 배열(DEP0190) 대신 shell:false + cmd /c 만 사용.
 */
const isWin = process.platform === 'win32';
const env = { ...process.env };
const r = isWin
  ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'npx cap copy'], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
      env,
    })
  : spawnSync('npx', ['cap', 'copy'], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
      env,
    });

if ((r.status ?? 1) !== 0) {
  console.error('[cap-copy-after-web-build] npx cap copy 실패 — 모바일 폴더가 있으면 수동: npx cap copy');
  process.exit(r.status ?? 1);
}

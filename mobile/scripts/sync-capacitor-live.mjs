/**
 * 브라우저에서 열 때와 같이, APK/WebView가 PC의 Vite 개발 서버를 직접 로드하도록 동기화합니다.
 *
 * 사용 전: PC에서 npm run dev:alt (또는 --host 0.0.0.0 + 사용 중인 포트) 실행
 *
 * 실행: npm run android:live:sync
 * 이후: Android Studio / Xcode에서 Run(▶) 또는 APK/IPA 재설치
 *
 * 포트가 5173이면: set ILKKUN_DEV_PORT=5173&& npm run android:live:sync
 */
import { spawnSync } from 'child_process';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';

function pickLanIPv4() {
  const nets = os.networkInterfaces();
  const scored = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (String(net.family) !== 'IPv4' || net.internal) continue;
      const a = net.address;
      let rank = 99;
      if (a.startsWith('192.168.')) rank = 1;
      else if (a.startsWith('10.')) rank = 2;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(a)) rank = 3;
      scored.push({ a, rank });
    }
  }
  scored.sort((x, y) => x.rank - y.rank);
  return scored[0]?.a ?? null;
}

const port = String(process.env.ILKKUN_DEV_PORT || '5180').trim();
const manual = (process.env.CAPACITOR_SERVER_URL || '').trim();
const ip = manual ? null : pickLanIPv4();

const url =
  manual ||
  (ip ? `http://${ip}:${port}` : '');

if (!url) {
  console.error(
    'LAN IP를 찾지 못했습니다. 수동으로:\n' +
      '  set CAPACITOR_SERVER_URL=http://192.168.x.x:' +
      port +
      '\n  npm run android:live:sync\n'
  );
  process.exit(1);
}

process.env.CAPACITOR_SERVER_URL = url;

console.log('');
console.log('  [일꾼] Capacitor 라이브 서버 모드');
console.log('  WebView가 브라우저와 동일하게 이 주소를 엽니다:');
console.log(`    ${url}`);
console.log('');
console.log('  필수: PC에서 이미 실행 중이어야 합니다 → npm run dev:alt');
console.log('  같은 Wi-Fi의 휴대폰이어야 합니다.');
console.log('');

const env = { ...process.env, CAPACITOR_SERVER_URL: url };
const r = isWin
  ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'npx cap sync'], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
      env,
    })
  : spawnSync('npx', ['cap', 'sync'], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
      env,
    });

if ((r.status ?? 0) !== 0) process.exit(r.status ?? 1);

console.log('');
console.log('  다음: Android Studio / Xcode에서 앱 Run(▶) 또는 디바이스에 설치.');
console.log('  번들(오프라인) 모드로 되돌리려면 CAPACITOR_SERVER_URL 없이: npm run mobile:sync');
console.log('');

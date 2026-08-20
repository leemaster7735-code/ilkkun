/**
 * 웹 빌드 → Capacitor 동기화 → Android debug APK 생성
 *
 * 필요: JDK 17+ (JAVA_HOME), Android SDK (Android Studio 설치 시 자동)
 *
 * 실행: npm run android:apk:debug
 * PC LAN 의 Node API만 쓰는 디버그: ILKKUN_APK_USE_LAN_API=1 (기본은 운영 ilkkun.store API 번들)
 *
 * 생성 파일: android/app/build/outputs/apk/debug/app-debug.apk
 * 휴대폰: USB로 복사 후 설치하거나, USB 디버깅 허용 후 adb install
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { runCapSyncAndroid } from './run-cap-sync-android.mjs';
import { ensureGoogleServicesJson } from './ensure-google-services.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const isWin = process.platform === 'win32';

function javaBinary(javaHome) {
  return path.join(javaHome, 'bin', isWin ? 'java.exe' : 'java');
}

function isValidJavaHome(dir) {
  return dir && fs.existsSync(javaBinary(dir));
}

/** Windows: Android Studio 번들 JBR 경로 자동 탐색 */
function findAndroidStudioJbrWin() {
  const baseDirs = [
    process.env['ProgramFiles'],
    process.env['ProgramFiles(x86)'],
    'C:\\Program Files',
    'C:\\Program Files (x86)',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
  ].filter(Boolean);

  const subpaths = [
    ['Android', 'Android Studio', 'jbr'],
    ['Android', 'Android Studio', 'jre'],
    ['Android Studio', 'jbr'],
    ['JetBrains', 'AndroidStudio', 'jbr'],
  ];

  const seen = new Set();
  for (const base of baseDirs) {
    for (const parts of subpaths) {
      const p = path.join(base, ...parts);
      if (seen.has(p)) continue;
      seen.add(p);
      if (isValidJavaHome(p)) return p;
    }
  }
  return null;
}

/** Windows: Android SDK 기본 설치 경로 */
function findAndroidSdkWin() {
  const fromEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (fromEnv && fs.existsSync(path.join(fromEnv, 'platform-tools'))) {
    return fromEnv;
  }
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const sdk = path.join(localAppData, 'Android', 'Sdk');
    if (fs.existsSync(path.join(sdk, 'platform-tools'))) return sdk;
  }
  const userProfile = process.env.USERPROFILE;
  if (userProfile) {
    const sdk = path.join(userProfile, 'AppData', 'Local', 'Android', 'Sdk');
    if (fs.existsSync(path.join(sdk, 'platform-tools'))) return sdk;
  }
  return null;
}

/** Gradle이 SDK를 찾도록 local.properties 보장 */
function ensureLocalProperties() {
  const localProps = path.join(androidDir, 'local.properties');
  if (fs.existsSync(localProps)) {
    const text = fs.readFileSync(localProps, 'utf8');
    if (/sdk\.dir\s*=/.test(text)) return;
  }
  let sdkDir = null;
  if (isWin) {
    sdkDir = findAndroidSdkWin();
  } else {
    const fromEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
    if (fromEnv && fs.existsSync(path.join(fromEnv, 'platform-tools'))) {
      sdkDir = fromEnv;
    } else {
      const home = process.env.HOME;
      if (home) {
        const c = path.join(home, 'Android', 'Sdk');
        if (fs.existsSync(path.join(c, 'platform-tools'))) sdkDir = c;
      }
    }
  }
  if (!sdkDir) {
    console.error(
      '\nAndroid SDK 경로를 찾지 못했습니다.\n\n' +
        '  1) Android Studio → More Actions → SDK Manager → Android SDK 위치 확인\n' +
        '  2) 보통 Windows: %LOCALAPPDATA%\\Android\\Sdk\n' +
        '  3) 환경 변수 ANDROID_HOME을 그 SDK 폴더로 설정한 뒤 다시 실행\n' +
        '  또는 android/local.properties 에 한 줄 추가:\n' +
        '    sdk.dir=C\\:\\\\Users\\\\이름\\\\AppData\\\\Local\\\\Android\\\\Sdk\n'
    );
    process.exit(1);
  }
  const line = `sdk.dir=${sdkDir.replace(/\\/g, '/')}\n`;
  const prev = fs.existsSync(localProps) ? fs.readFileSync(localProps, 'utf8') : '';
  fs.writeFileSync(localProps, prev + line, 'utf8');
  console.log(`[자동] android/local.properties 에 sdk.dir 추가:\n    ${sdkDir}\n`);
}

/** Gradle 실행 전 JAVA_HOME 보장 */
function ensureJavaHome() {
  if (isValidJavaHome(process.env.JAVA_HOME)) {
    return process.env.JAVA_HOME;
  }
  if (isWin) {
    const jbr = findAndroidStudioJbrWin();
    if (jbr) {
      process.env.JAVA_HOME = jbr;
      console.log(`[자동] JAVA_HOME 없음 → Android Studio JBR 사용:\n    ${jbr}\n`);
      return jbr;
    }
  }
  console.error(
    '\nJAVA_HOME이 없고, Android Studio 번들 JDK(jbr)도 찾지 못했습니다.\n\n' +
      '아래 중 하나를 수행하세요:\n' +
      '  1) Android Studio 설치 후 다시: npm run android:apk:debug\n' +
      '  2) 수동 설정 (관리자 PowerShell 또는 “환경 변수” UI):\n' +
      '     setx JAVA_HOME "C:\\Program Files\\Android\\Android Studio\\jbr"\n' +
      '     (실제 설치 경로의 jbr 폴더로 바꿔 주세요. 새 터미널을 연 뒤 다시 실행)\n'
  );
  process.exit(1);
}

function resolveCmd(cmd) {
  if (!isWin) return cmd;
  if (cmd === 'npm') return 'npm.cmd';
  if (cmd === 'npx') return 'npx.cmd';
  return cmd;
}

function run(label, cmd, args, cwd = root) {
  const env = { ...process.env };
  /** Windows: gradlew.bat 직접 spawn 시 종료 코드가 null 로 오는 경우가 있어 오탐 실패 처리됨 → cmd /c + cwd(안드로이드 루트) */
  const isGradleBat = isWin && String(cmd).replace(/\\/g, '/').toLowerCase().endsWith('/gradlew.bat');
  const r = isGradleBat
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', ['gradlew.bat', ...args].join(' ')], {
        cwd,
        stdio: 'inherit',
        shell: false,
        env,
      })
    : isWin && (cmd === 'npm' || cmd === 'npx')
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', `${cmd} ${args.join(' ')}`], {
          cwd,
          stdio: 'inherit',
          shell: false,
          env,
        })
      : spawnSync(resolveCmd(cmd), args, {
          cwd,
          stdio: 'inherit',
          shell: false,
          env,
        });
  const code = r.status;
  if (r.error) {
    console.error(`\n[실패] ${label}: ${r.error.message}\n`);
    process.exit(1);
  }
  if (typeof code === 'number' && code !== 0) {
    console.error(`\n[실패] ${label} (exit ${code})\n`);
    if (label.includes('Gradle') && !isValidJavaHome(process.env.JAVA_HOME)) {
      console.error(
        'JAVA_HOME 확인: Android Studio의 jbr 폴더를 가리키는지 확인하세요.\n'
      );
    }
    process.exit(code);
  }
  if (code == null && r.signal) {
    console.error(`\n[실패] ${label} (signal ${r.signal})\n`);
    process.exit(1);
  }
}

/** APK가 휴대폰에서 같은 Wi-Fi의 PC API로 붙도록 LAN IP를 빌드에 삽입 */
function pickLanIPv4ForApi() {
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

const apiPort = process.env.ILKKUN_API_PORT || '8888';
/** 기본값: LAN 자동 주입 안 함 → 번들은 ilkkun.store API(getApiBaseUrl 네이티브 분기). PC Node만 쓰려면 명시적으로 켬. */
const useLanApi =
  String(process.env.ILKKUN_APK_USE_LAN_API || '').trim() === '1' ||
  String(process.env.ILKKUN_ANDROID_USE_LAN_API || '').trim() === '1';
if (
  useLanApi &&
  !String(process.env.VITE_CONFIG_API_BASE_URL || '').trim()
) {
  const ip = pickLanIPv4ForApi();
  if (ip) {
    process.env.VITE_CONFIG_API_BASE_URL = `http://${ip}:${apiPort}/api`;
    process.env.VITE_ILKKUN_CAPACITOR_LAN_BUNDLE = '1';
    console.log('\n[APK] ILKKUN_APK_USE_LAN_API=1 → 빌드에 PC LAN API 를 넣습니다:');
    console.log(`      ${process.env.VITE_CONFIG_API_BASE_URL}`);
    console.log(
      '      같은 Wi-Fi에서 PC 에서 `npm run server` 필요. 운영 API APK 는 이 변수 없이 빌드하세요.\n',
    );
  } else {
    console.warn(
      '\n[경고] LAN IP를 찾지 못했습니다. 예시:\n' +
        `  set ILKKUN_APK_USE_LAN_API=1\n` +
        `  set VITE_CONFIG_API_BASE_URL=http://192.168.0.10:${apiPort}/api\n` +
        '  npm run android:apk:debug\n',
    );
  }
} else if (String(process.env.VITE_CONFIG_API_BASE_URL || '').trim()) {
  console.log(`\n[APK] VITE_CONFIG_API_BASE_URL=${process.env.VITE_CONFIG_API_BASE_URL}\n`);
} else {
  console.log(
    '\n[APK] 운영 API 기준 빌드(사설 LAN 자동 미주입). `getApiBaseUrl` 이 네이티브에서 https://ilkkun.store/api 를 씁니다.\n',
  );
}

process.env.ILKKUN_SKIP_POSTBUILD_CAP_COPY = '1';

{
  const gs = ensureGoogleServicesJson(root);
  const fcmRaw = String(process.env.VITE_FCM_ENABLED || '').trim();
  if (fcmRaw === '0' || fcmRaw.toLowerCase() === 'false') {
    process.env.VITE_FCM_ENABLED = '0';
    console.log('[APK] VITE_FCM_ENABLED=0 — FCM register 비활성\n');
  } else if (gs.ok) {
    process.env.VITE_FCM_ENABLED = '1';
    console.log(`[APK] google-services.json OK (${gs.source}) → VITE_FCM_ENABLED=1\n`);
  } else {
    process.env.VITE_FCM_ENABLED = '0';
    console.warn(
      '[APK] android/app/google-services.json 없음 → VITE_FCM_ENABLED=0 (fcmTokens=0).\n',
    );
  }
}

console.log('\n[1/3] vite build …\n');
run('vite build', 'npm', ['run', 'build'], root);

console.log('\n[2/3] cap sync android …\n');
runCapSyncAndroid(root);

console.log('\n[3/3] Gradle assembleDebug …\n');
ensureJavaHome();
ensureLocalProperties();
const gradleCmd = isWin ? path.join(androidDir, 'gradlew.bat') : path.join(androidDir, 'gradlew');
const gradleArgs = isWin ? ['assembleDebug'] : ['assembleDebug'];
run('Gradle', gradleCmd, gradleArgs, androidDir);

const apkPath = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
console.log('\n──────── Debug APK ────────');
if (fs.existsSync(apkPath)) {
  console.log(apkPath);
  console.log('\n휴대폰에 복사 후 탭하여 설치 (출처 불명 앱 허용 필요할 수 있음)\n');
} else {
  console.log('예상 경로:', apkPath);
  console.log('파일이 없으면 Android Studio에서 Sync Project 후 다시 시도하세요.\n');
}

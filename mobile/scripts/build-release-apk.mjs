/**
 * 웹 빌드 → Capacitor 동기화 → Android *Release* APK 생성
 *
 * 디버그 APK 와의 차이:
 *   - Gradle `assembleRelease` 로 빌드(코드 압축은 minifyEnabled=false 로 비활성, ProGuard 규칙은 적용).
 *   - 서명 키: 환경변수 `ILKKUN_RELEASE_*` 또는 `android/gradle.properties` 에 키스토어 설정 시 그 키로 서명.
 *     키스토어가 없으면 *debug 키로 폴백 서명* 하여 사이드로드(직접 설치) 테스트는 가능.
 *   - 결과 파일: android/app/build/outputs/apk/release/app-release.apk
 *     (성공 시 동일 파일을 releases/ilkkun-<versionName>.apk 로도 복사 — 폴더는 .gitignore)
 *
 * 필요: JDK 17+ (JAVA_HOME), Android SDK (Android Studio 설치 시 자동)
 *
 * 실행: npm run android:apk:release
 *
 * Play Store · 사내 정식 배포용 키스토어 설정 (한 번만):
 *   PowerShell —
 *     setx ILKKUN_RELEASE_STORE_FILE     "C:\\ilkkun\\secrets\\ilkkun-release.jks"
 *     setx ILKKUN_RELEASE_STORE_PASSWORD "<store password>"
 *     setx ILKKUN_RELEASE_KEY_ALIAS      "<alias>"
 *     setx ILKKUN_RELEASE_KEY_PASSWORD   "<key password>"
 *   또는 android/gradle.properties 에 같은 키로 줄 추가.
 *   미설정 시: 자동으로 debug 키로 서명되어 「테스트 설치만」 가능합니다(스토어 업로드 불가).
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

/** 크로스플랫폼: Android SDK 경로 탐색(설치 단계에서 adb 위치 확보용) */
function findAndroidSdk() {
  if (isWin) return findAndroidSdkWin();
  const fromEnv = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (fromEnv && fs.existsSync(path.join(fromEnv, 'platform-tools'))) return fromEnv;
  const home = process.env.HOME;
  if (home) {
    const c = path.join(home, 'Library', 'Android', 'sdk');
    if (fs.existsSync(path.join(c, 'platform-tools'))) return c;
    const l = path.join(home, 'Android', 'Sdk');
    if (fs.existsSync(path.join(l, 'platform-tools'))) return l;
  }
  return null;
}

/** SDK 안의 adb 실행파일 경로(전역 PATH 에 adb 가 없어도 동작) */
function resolveAdb() {
  const sdk = findAndroidSdk();
  if (!sdk) return null;
  const adb = path.join(sdk, 'platform-tools', isWin ? 'adb.exe' : 'adb');
  return fs.existsSync(adb) ? adb : null;
}

/** 연결된 기기에 APK 자동 설치(베스트에포트 — 실패해도 빌드 자체는 성공으로 둔다) */
function installApkToDevice(apkPath) {
  const adb = resolveAdb();
  if (!adb) {
    console.log(
      '[설치] SDK 에서 adb 를 찾지 못해 자동 설치를 건너뜁니다.\n' +
        '       APK 를 USB 로 휴대폰에 복사해 직접 설치하세요.\n',
    );
    return;
  }
  const list = spawnSync(adb, ['devices'], { encoding: 'utf8' });
  const lines = String(list.stdout || '')
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && /\tdevice$/.test(l));
  if (lines.length === 0) {
    console.log(
      '[설치] 연결된 기기가 없습니다(USB 디버깅 ON + 케이블 연결 확인). 자동 설치 건너뜀.\n' +
        `       수동 설치: "${adb}" install -r "${apkPath}"\n`,
    );
    return;
  }
  console.log(`[설치] adb 발견 → 기기 ${lines.length}대에 설치합니다.\n    ${adb}\n`);
  const r = spawnSync(adb, ['install', '-r', '-d', apkPath], { stdio: 'inherit' });
  if (r.status === 0) {
    console.log('\n[설치 완료] 새 APK 가 기기에 설치되었습니다. 앱을 다시 실행하세요.\n');
  } else {
    console.log(
      '\n[설치 실패] 서명 불일치면 기기에서 기존 앱 삭제 후 재시도:\n' +
        `    "${adb}" uninstall com.ilkkun.urban.connection\n` +
        `    "${adb}" install "${apkPath}"\n`,
    );
  }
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
      '  1) Android Studio 설치 후 다시: npm run android:apk:release\n' +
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

/** Release APK 는 운영 ilkkun.store API 기준이 정상. LAN 주입은 디버그 전용. */
if (String(process.env.VITE_CONFIG_API_BASE_URL || '').trim()) {
  console.log(`\n[APK] VITE_CONFIG_API_BASE_URL=${process.env.VITE_CONFIG_API_BASE_URL}\n`);
  console.log(
    '[주의] Release APK 에 운영 외 API 가 들어가면 스토어/사용자 단말에서 동작하지 않을 수 있습니다.\n',
  );
} else {
  console.log(
    '\n[APK] 운영 API 기준 빌드(`getApiBaseUrl` 이 네이티브에서 https://ilkkun.store/api 를 씁니다).\n',
  );
}

/**
 * AI Data-only FCM — google-services.json 확보 후 VITE_FCM_ENABLED=1.
 */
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
      '[APK] google-services.json 없음 → VITE_FCM_ENABLED=0 (fcmTokens=0).\n' +
        '      Firebase 콘솔에서 받아 mobile/secrets/google-services.json 또는 android/app/ 에 두고 재빌드.\n' +
        '      안내: mobile/secrets/README-FCM.md\n',
    );
  }
}

/** 키스토어 설정 여부 안내 */
const keystorePath =
  process.env.ILKKUN_RELEASE_STORE_FILE ||
  /* gradle.properties 도 빌드 시 적용되니 안내만 */
  '';
const keystoreOk =
  !!keystorePath &&
  !!process.env.ILKKUN_RELEASE_STORE_PASSWORD &&
  !!process.env.ILKKUN_RELEASE_KEY_ALIAS &&
  !!process.env.ILKKUN_RELEASE_KEY_PASSWORD &&
  fs.existsSync(keystorePath);

if (keystoreOk) {
  console.log(`[키스토어] 운영 release 키로 서명합니다:\n    ${keystorePath}\n`);
} else {
  console.log(
    '[키스토어] ILKKUN_RELEASE_* 환경변수가 비어 있어 *debug 키로 폴백 서명*합니다.\n' +
      '          → 스토어 업로드 불가, 사이드로드 테스트만 가능.\n' +
      '          운영 서명: setx ILKKUN_RELEASE_STORE_FILE / _STORE_PASSWORD / _KEY_ALIAS / _KEY_PASSWORD 후 새 터미널에서 재실행.\n',
  );
}

process.env.ILKKUN_SKIP_POSTBUILD_CAP_COPY = '1';

const skipVite =
  process.env.ILKKUN_APK_SKIP_VITE_BUILD === '1' ||
  process.argv.includes('--skip-vite-build');
const distIndex = path.join(root, 'dist', 'index.html');
if (skipVite && fs.existsSync(distIndex)) {
  console.log('\n[1/3] vite build 생략 (ILKKUN_APK_SKIP_VITE_BUILD / --skip-vite-build, dist 재사용)\n');
} else {
  console.log('\n[1/3] vite build …\n');
  run('vite build', 'npm', ['run', 'build'], root);
}

console.log('\n[2/3] cap sync android …\n');
runCapSyncAndroid(root);

console.log('\n[2.5/3] 네이티브 플러그인 호환 패치 …\n');
run('patch-native-plugins', 'node', ['scripts/patch-native-plugins.mjs'], root);

console.log('\n[3/3] Gradle assembleRelease …\n');
ensureJavaHome();
ensureLocalProperties();
const gradleCmd = isWin ? path.join(androidDir, 'gradlew.bat') : path.join(androidDir, 'gradlew');

/** Windows: 이전 ship/Android Studio daemon·잠긴 APK 때문에 간헐 실패 → stop 후 1회 재시도 */
function runGradleAssembleRelease() {
  try {
    spawnSync(
      isWin ? 'cmd.exe' : gradleCmd,
      isWin
        ? ['/d', '/s', '/c', 'gradlew.bat --stop']
        : ['--stop'],
      { cwd: androidDir, stdio: 'ignore', shell: false, env: { ...process.env } },
    );
  } catch {
    /* ignore */
  }
  const apkOut = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  try {
    if (fs.existsSync(apkOut)) fs.unlinkSync(apkOut);
  } catch {
    console.warn(
      '[경고] 기존 app-release.apk 삭제 실패(다른 프로그램이 파일을 열고 있을 수 있음). 탐색기/에뮬레이터에서 APK를 닫은 뒤 재시도하세요.\n',
    );
  }
  const first = spawnGradle(['assembleRelease']);
  if (first === 0) return;
  console.error('\n[재시도] Gradle assembleRelease (이전 실패 · stacktrace)…\n');
  const second = spawnGradle(['assembleRelease', '--stacktrace', '--info']);
  if (second !== 0) {
    console.error(
      '\n[실패] Gradle (exit ' +
        second +
        ')\n' +
        '  ↑ 로그에서 "FAILURE:" / "What went wrong" / "Execution failed" 줄을 확인하세요.\n' +
        '  "Deprecated Gradle features" 문구는 경고이며 실패 원인이 아닙니다.\n',
    );
    process.exit(second);
  }
}

function spawnGradle(args) {
  const env = { ...process.env };
  const r = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', ['gradlew.bat', ...args].join(' ')], {
        cwd: androidDir,
        stdio: 'inherit',
        shell: false,
        env,
      })
    : spawnSync(gradleCmd, args, {
        cwd: androidDir,
        stdio: 'inherit',
        shell: false,
        env,
      });
  if (r.error) {
    console.error(`\n[실패] Gradle: ${r.error.message}\n`);
    return 1;
  }
  if (typeof r.status === 'number') return r.status;
  if (r.signal) {
    console.error(`\n[실패] Gradle (signal ${r.signal})\n`);
    return 1;
  }
  return 0;
}

runGradleAssembleRelease();

const apkDir = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release');
const apkSigned = path.join(apkDir, 'app-release.apk');
const apkUnsigned = path.join(apkDir, 'app-release-unsigned.apk');

console.log('\n──────── Release APK ────────');
if (fs.existsSync(apkSigned)) {
  const stat = fs.statSync(apkSigned);
  const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
  console.log(apkSigned);
  console.log(`  size:  ${sizeMb} MB`);
  console.log(`  mtime: ${stat.mtime.toLocaleString('ko-KR')}\n`);
  if (!keystoreOk) {
    console.log(
      '※ debug 키 폴백 서명입니다. Google Play 업로드 전에 반드시 운영 키스토어로 재서명/재빌드 하세요.\n',
    );
  }
  console.log('휴대폰 설치: USB 로 복사 후 탭하여 설치 (출처 불명 앱 허용 필요할 수 있음)\n');
  try {
    const gradlePath = path.join(androidDir, 'app', 'build.gradle');
    const gradleText = fs.readFileSync(gradlePath, 'utf8');
    const vm = gradleText.match(/versionName\s*=\s*"([^"]+)"/) || gradleText.match(/versionName\s+"([^"]+)"/);
    const versionName = vm ? vm[1] : 'unknown';
    const outDir = path.join(root, 'releases');
    fs.mkdirSync(outDir, { recursive: true });
    const named = path.join(outDir, `ilkkun-${versionName}.apk`);
    fs.copyFileSync(apkSigned, named);
    console.log(`[복사] 동일 APK → ${named}\n`);
    console.log(`[버전] versionName=${versionName} — 휴대폰 「설정 → 앱 → 일꾼」에서 이 버전이 보이면 최신 빌드입니다.\n`);
  } catch (e) {
    console.log(`[복사] releases/ 생략: ${e && e.message ? e.message : String(e)}\n`);
  }
  /** 연결된 기기에 자동 설치 — `--install` 인자 또는 ILKKUN_APK_INSTALL=1 일 때만.
   *  (이전에 bare `adb` 가 PATH 에 없어 설치가 실패 → 구버전 APK 로 테스트되던 문제 해결) */
  const wantInstall =
    process.argv.includes('--install') ||
    String(process.env.ILKKUN_APK_INSTALL || '').trim() === '1';
  if (wantInstall) {
    console.log('\n──────── APK 자동 설치 ────────');
    installApkToDevice(apkSigned);
  } else {
    console.log(
      '※ 기기 자동 설치를 원하면: npm run android:build:install (USB 디버깅 ON + 케이블 연결)\n',
    );
  }
} else if (fs.existsSync(apkUnsigned)) {
  console.log('⚠ 서명되지 않은 APK 만 생성됨:');
  console.log(`  ${apkUnsigned}`);
  console.log(
    '  → android/app/build.gradle 의 `signingConfigs.release` 가 비어 있는 상태입니다.\n' +
      '  ILKKUN_RELEASE_* 환경변수를 설정하거나 gradle.properties 에 키스토어를 등록하세요.\n',
  );
} else {
  console.log('예상 경로:', apkSigned);
  console.log('파일이 없으면 Android Studio 에서 Sync Project 후 다시 시도하세요.\n');
}

/**
 * `npx cap sync android` — Windows 에서 Capacitor 자동 생성 gradle 파일 잠금으로
 * 간헐 실패할 수 있어 Gradle 중지·파일 정리·재시도합니다.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const isWin = process.platform === 'win32';

/** Capacitor update 가 매번 다시 씀 — 잠금 시 삭제 후 sync */
const CAPACITOR_GENERATED_REL = [
  'android/capacitor.settings.gradle',
  'android/app/capacitor.build.gradle',
];

function sleepMs(ms) {
  if (ms <= 0) return;
  if (isWin) {
    spawnSync('powershell', ['-NoProfile', '-Command', `Start-Sleep -Milliseconds ${ms}`], {
      stdio: 'ignore',
      shell: false,
    });
  } else {
    spawnSync('sleep', [String(Math.max(1, Math.ceil(ms / 1000)))], { stdio: 'ignore', shell: false });
  }
}

function unlinkWithRetry(absPath, maxAttempts = 10) {
  if (!fs.existsSync(absPath)) return;
  let lastErr;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      fs.unlinkSync(absPath);
      return;
    } catch (e) {
      lastErr = e;
      sleepMs(150 * (i + 1));
    }
  }
  if (lastErr && lastErr.code !== 'ENOENT') {
    console.warn(
      `[cap sync] 생성 파일 삭제 스킵(잠금): ${path.basename(absPath)} — sync 재시도로 계속`,
    );
  }
}

function stopGradleDaemon(mobileRoot) {
  const androidDir = path.join(mobileRoot, 'android');
  const gradlew = path.join(androidDir, isWin ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gradlew)) return;
  if (isWin) {
    spawnSync('cmd.exe', ['/d', '/s', '/c', 'gradlew.bat --stop'], {
      cwd: androidDir,
      stdio: 'ignore',
      shell: false,
    });
  } else {
    spawnSync(gradlew, ['--stop'], { cwd: androidDir, stdio: 'ignore', shell: false });
  }
  sleepMs(isWin ? 400 : 200);
}

function prepareCapSync(mobileRoot) {
  stopGradleDaemon(mobileRoot);
  for (const rel of CAPACITOR_GENERATED_REL) {
    unlinkWithRetry(path.join(mobileRoot, rel));
  }
  sleepMs(isWin ? 200 : 100);
}

function spawnCapSync(cwd) {
  const env = { ...process.env };
  if (isWin) {
    return spawnSync('cmd.exe', ['/d', '/s', '/c', 'npx cap sync android'], {
      cwd,
      stdio: 'inherit',
      shell: false,
      env,
    });
  }
  return spawnSync('npx', ['cap', 'sync', 'android'], { cwd, stdio: 'inherit', shell: false, env });
}

/** @param {string} cwd mobile 프로젝트 루트 */
export function runCapSyncAndroid(cwd) {
  const maxAttempts = isWin ? 8 : 3;
  prepareCapSync(cwd);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt > 1) {
      const delayMs = Math.min(400 * 2 ** (attempt - 2), 4000);
      console.log(
        `\n[cap sync 재시도 ${attempt}/${maxAttempts}] Gradle 중지·파일 정리 후 ${delayMs}ms 대기 …\n`,
      );
      sleepMs(delayMs);
      prepareCapSync(cwd);
    }
    const r = spawnCapSync(cwd);
    const code = r.status;
    if (r.error) {
      console.error(`\n[실패] cap sync: ${r.error.message}\n`);
      if (attempt === maxAttempts) process.exit(1);
      continue;
    }
    if (typeof code === 'number' && code === 0) {
      // 네이티브 플러그인 호환 패치(예: speech-recognition proguard) — gradle 빌드 전 적용
      try {
        const patch = spawnSync(
          isWin ? 'cmd.exe' : 'node',
          isWin
            ? ['/d', '/s', '/c', 'node scripts/patch-native-plugins.mjs']
            : ['scripts/patch-native-plugins.mjs'],
          { cwd, stdio: 'inherit', shell: false },
        );
        if (patch.status !== 0) {
          console.warn('[cap sync] 네이티브 플러그인 패치 경고 — 계속 진행');
        }
      } catch (e) {
        console.warn(`[cap sync] 네이티브 플러그인 패치 스킵: ${e?.message || e}`);
      }
      return;
    }
    if (attempt === maxAttempts) {
      console.error(`\n[실패] cap sync (exit ${code ?? 'null'})\n`);
      console.error(
        '수동 복구:\n' +
          '  1) Android Studio·에뮬레이터 종료\n' +
          '  2) cd android && .\\gradlew.bat --stop\n' +
          '  3) npm run android:cap-sync-fix\n' +
          '  4) npm run android:apk:release\n',
      );
      process.exit(code ?? 1);
    }
  }
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  runCapSyncAndroid(root);
}

/**
 * 네이티브(Capacitor) 플러그인 호환 패치.
 *
 * - @capacitor-community/background-geolocation@1.2.x — 동일 proguard 호환 패치(Phase 1 FGS GPS).
 *   `getDefaultProguardFile('proguard-android.txt')` 를 쓰는데, Capacitor 8 의 최신 AGP/R8 은
 *   이 파일(-dontoptimize 포함)을 더 이상 허용하지 않아 Gradle 평가에서 빌드가 실패한다.
 *   → `proguard-android-optimize.txt` 로 교체.
 *
 * npm install(postinstall) 과 APK 빌드(cap sync) 직후 모두 실행되어 멱등하게 적용된다.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

/** @type {{ file: string; from: RegExp; to: string; label: string }[]} */
const PATCHES = [
  {
    file: 'node_modules/@capacitor-community/speech-recognition/android/build.gradle',
    from: /getDefaultProguardFile\(\s*['"]proguard-android\.txt['"]\s*\)/g,
    to: "getDefaultProguardFile('proguard-android-optimize.txt')",
    label: 'speech-recognition proguard (AGP8/R8 호환)',
  },
  {
    file: 'node_modules/@capacitor-community/background-geolocation/android/build.gradle',
    from: /getDefaultProguardFile\(\s*['"]proguard-android\.txt['"]\s*\)/g,
    to: "getDefaultProguardFile('proguard-android-optimize.txt')",
    label: 'background-geolocation proguard (AGP9/R8 호환)',
  },
];

let applied = 0;
for (const p of PATCHES) {
  const abs = path.join(root, p.file);
  try {
    if (!fs.existsSync(abs)) continue;
    const original = fs.readFileSync(abs, 'utf8');
    if (!p.from.test(original)) continue; // 이미 패치됨 또는 해당 없음
    const next = original.replace(p.from, p.to);
    if (next !== original) {
      fs.writeFileSync(abs, next, 'utf8');
      applied += 1;
      console.log(`[patch-native-plugins] 적용: ${p.label}`);
    }
  } catch (e) {
    console.warn(`[patch-native-plugins] 스킵(${p.label}): ${e?.message || e}`);
  }
}

if (applied === 0) {
  console.log('[patch-native-plugins] 적용할 패치 없음(이미 최신).');
}

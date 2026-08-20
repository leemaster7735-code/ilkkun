/**
 * android/app/build.gradle → versionName · versionCode (JSON stdout)
 * 사용: node scripts/read-android-app-version.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gradlePath = path.join(root, 'android', 'app', 'build.gradle');

if (!fs.existsSync(gradlePath)) {
  console.error(`[read-android-app-version] missing: ${gradlePath}`);
  process.exit(1);
}

const text = fs.readFileSync(gradlePath, 'utf8');
/** Groovy DSL: `versionCode 4` 또는 Gradle 10 대비 `versionCode = 4` */
const versionCodeMatch = text.match(/versionCode\s*=?\s*(\d+)/);
const versionNameMatch = text.match(/versionName\s*=?\s*"([^"]+)"/);

const versionCode = versionCodeMatch ? Number(versionCodeMatch[1]) : NaN;
const versionName = versionNameMatch ? String(versionNameMatch[1]).trim() : '';

if (!versionName || !Number.isFinite(versionCode)) {
  console.error('[read-android-app-version] could not parse versionCode/versionName from build.gradle');
  process.exit(1);
}

console.log(
  JSON.stringify({
    versionName,
    versionCode,
    androidPackageId: 'com.ilkkun.urban.connection',
  }),
);

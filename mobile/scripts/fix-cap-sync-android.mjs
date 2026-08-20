/**
 * Windows cap sync 잠금 수동 복구 — Gradle 중지 → 생성 gradle 삭제 → cap sync
 *
 *   npm run android:cap-sync-fix
 */
import path from 'path';
import { fileURLToPath } from 'url';
import { runCapSyncAndroid } from './run-cap-sync-android.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
console.log('\n[fix-cap-sync] Gradle 중지 · capacitor.*.gradle 정리 · cap sync android\n');
runCapSyncAndroid(root);
console.log('\n[fix-cap-sync] 완료\n');

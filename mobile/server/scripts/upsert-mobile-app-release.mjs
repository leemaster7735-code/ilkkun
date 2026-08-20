/**
 * 운영 서버(APP_ROOT)에서 실행 — mobile.appRelease config + .env ILKKUN_APP_* 동기화
 *
 *   node server/scripts/upsert-mobile-app-release.mjs 1.0.3 4
 *   node server/scripts/upsert-mobile-app-release.mjs 1.0.3 4 --set-min
 */
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import {
  loadAllRemoteConfigFromPostgres,
  persistRemoteConfigDoc,
} from '../lib/remoteConfigDbOps.mjs';
import {
  MOBILE_APP_RELEASE_DOC_ID,
  defaultMobileAppReleasePayload,
} from '../lib/mobileAppRelease.mjs';

const root = process.cwd();
dotenv.config({ path: path.join(root, '.env') });

function upsertEnvLines(envPath, pairs) {
  let text = '';
  try {
    text = fs.readFileSync(envPath, 'utf8');
  } catch (e) {
    if (e?.code !== 'ENOENT') throw e;
  }
  const lines = text.length ? text.replace(/\r\n/g, '\n').split('\n') : [];
  for (const [key, value] of Object.entries(pairs)) {
    const line = `${key}=${value}`;
    const idx = lines.findIndex((l) => l.startsWith(`${key}=`));
    if (idx >= 0) lines[idx] = line;
    else lines.push(line);
  }
  const out = lines.join('\n').replace(/\n+$/, '') + '\n';
  fs.writeFileSync(envPath, out, 'utf8');
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const setMin = process.argv.includes('--set-min');
  const versionName = String(args[0] || process.env.ILKKUN_APP_VERSION_NAME || '').trim();
  const versionCode = Number(args[1] || process.env.ILKKUN_APP_VERSION_CODE || NaN);

  if (!versionName || !Number.isFinite(versionCode)) {
    console.error(
      'Usage: node server/scripts/upsert-mobile-app-release.mjs <versionName> <versionCode> [--set-min]',
    );
    process.exit(1);
  }

  const map = new Map();
  await loadAllRemoteConfigFromPostgres(map);
  const existing = map.get(MOBILE_APP_RELEASE_DOC_ID);
  const base = defaultMobileAppReleasePayload();
  const prevData =
    existing?.data && typeof existing.data === 'object' ? existing.data : {};

  const minVersionCode = setMin
    ? versionCode
    : Number(
        process.env.ILKKUN_APP_MIN_VERSION_CODE ||
          prevData.minVersionCode ||
          base.minVersionCode,
      );

  const data = {
    ...base,
    ...prevData,
    latestVersionName: versionName,
    latestVersionCode: versionCode,
    minVersionCode: Number.isFinite(minVersionCode) ? Math.floor(minVersionCode) : base.minVersionCode,
    forceBelowMinVersion:
      typeof prevData.forceBelowMinVersion === 'boolean'
        ? prevData.forceBelowMinVersion
        : base.forceBelowMinVersion,
  };

  const envelope = {
    id: MOBILE_APP_RELEASE_DOC_ID,
    version: Number(existing?.version || 0) + 1,
    updatedAt: Date.now(),
    data,
  };

  await persistRemoteConfigDoc(MOBILE_APP_RELEASE_DOC_ID, envelope);

  const envPath = path.join(root, '.env');
  upsertEnvLines(envPath, {
    ILKKUN_APP_VERSION_NAME: versionName,
    ILKKUN_APP_VERSION_CODE: String(versionCode),
    ILKKUN_APP_MIN_VERSION_CODE: String(data.minVersionCode),
  });

  console.log(
    JSON.stringify({
      ok: true,
      docId: MOBILE_APP_RELEASE_DOC_ID,
      latestVersionName: data.latestVersionName,
      latestVersionCode: data.latestVersionCode,
      minVersionCode: data.minVersionCode,
      envPath,
    }),
  );
}

main().catch((e) => {
  console.error('[upsert-mobile-app-release]', e?.message || e);
  process.exit(1);
});

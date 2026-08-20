/**
 * google-services.json 확보 — FCM 토큰 발급에 필수.
 * 우선순위: 이미 app 경로 존재 → ILKKUN_GOOGLE_SERVICES_JSON env → secrets/google-services.json
 * @returns {{ ok: boolean, path: string, source: string }}
 */
import fs from 'node:fs';
import path from 'node:path';

/** Firebase 콘솔 실값이 아닌 자리표시자/더미면 FCM 켜지 않음 */
function isUsableGoogleServices(raw) {
  const text = String(raw || '');
  if (text.trim().length < 120) return false;
  if (
    /PASTE_FROM_FIREBASE|REPLACE_WITH_|REPLACE:|"1:PASTE:android:PASTE"|DummyKey|AIzaSyDummy|PLACEHOLDER/i.test(
      text,
    )
  ) {
    return false;
  }
  try {
    const j = JSON.parse(text);
    const pkg = j?.client?.[0]?.client_info?.android_client_info?.package_name;
    const key = String(j?.client?.[0]?.api_key?.[0]?.current_key || '');
    const appId = String(j?.client?.[0]?.client_info?.mobilesdk_app_id || '');
    const projectId = String(j?.project_info?.project_id || '');
    const projectNumber = String(j?.project_info?.project_number || '');
    if (!pkg || pkg !== 'com.ilkkun.urban.connection') return false;
    /** 실제 Android API 키는 보통 AIzaSy… 39자 전후 */
    if (!key.startsWith('AIza') || key.length < 35 || /dummy|paste|replace|test|fake/i.test(key)) {
      return false;
    }
    if (!/^1:\d{6,}:android:[a-f0-9]{8,}$/i.test(appId)) return false;
    if (/PASTE|REPLACE|dummy|test/i.test(projectId) || projectId.length < 4) return false;
    /** 흔한 더미 번호 */
    if (!/^\d{6,}$/.test(projectNumber) || projectNumber === '123456789012') return false;
    return true;
  } catch {
    return false;
  }
}

export function ensureGoogleServicesJson(mobileRoot) {
  const dest = path.join(mobileRoot, 'android', 'app', 'google-services.json');
  const secrets = path.join(mobileRoot, 'secrets', 'google-services.json');

  if (fs.existsSync(dest)) {
    const raw = fs.readFileSync(dest, 'utf8');
    if (isUsableGoogleServices(raw)) {
      return { ok: true, path: dest, source: 'android/app/google-services.json' };
    }
    /** 더미가 app 에 남아 있으면 Firebase 가 뜨고 getToken 만 실패 → 제거 */
    try {
      const bad = `${dest}.rejected`;
      fs.renameSync(dest, bad);
      console.warn(`[FCM] removed unusable android/app/google-services.json → ${path.basename(bad)}`);
    } catch (e) {
      console.warn('[FCM] could not quarantine bad android/app/google-services.json', e?.message || e);
    }
  }

  const fromEnv = String(process.env.ILKKUN_GOOGLE_SERVICES_JSON || '').trim();
  if (fromEnv) {
    try {
      if (!isUsableGoogleServices(fromEnv)) {
        console.warn('[FCM] ILKKUN_GOOGLE_SERVICES_JSON is placeholder / invalid — ignored');
      } else {
        const parsed = JSON.parse(fromEnv);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, JSON.stringify(parsed, null, 2), 'utf8');
        return { ok: true, path: dest, source: 'ILKKUN_GOOGLE_SERVICES_JSON' };
      }
    } catch (e) {
      console.warn('[FCM] ILKKUN_GOOGLE_SERVICES_JSON parse failed', e?.message || e);
    }
  }

  if (fs.existsSync(secrets)) {
    const raw = fs.readFileSync(secrets, 'utf8');
    if (isUsableGoogleServices(raw)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(secrets, dest);
      return { ok: true, path: dest, source: 'secrets/google-services.json' };
    }
    console.warn(
      '[FCM] secrets/google-services.json 은 더미/자리표시자입니다. Firebase 콘솔 실값으로 교체하세요.',
    );
  }

  return { ok: false, path: dest, source: 'missing' };
}

/**
 * 관리자가 JSON 으로 올린 data:image 배너를 디스크 URL 로 바꿔
 * - API 응답·localStorage 용량·모바일 동기화 안정성 개선
 */
import fs from 'fs/promises';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
export const MOBILE_ADS_UPLOAD_DIR = path.join(DATA_DIR, 'uploads', 'mobile-ads');

const DATA_URL_RX = /^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/s;

export function isBannerDataUrl(raw) {
  return DATA_URL_RX.test(String(raw || '').trim());
}

function bannerImageRaw(b) {
  const o = b && typeof b === 'object' ? b : {};
  return String(o.image ?? o.imageUrl ?? o.image_url ?? '').trim();
}

function extFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m === 'jpeg' || m === 'jpg') return 'jpg';
  if (m === 'png') return 'png';
  if (m === 'webp') return 'webp';
  if (m === 'gif') return 'gif';
  return 'bin';
}

function isPublicImagePath(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (DATA_URL_RX.test(s)) return false;
  return (
    s.startsWith('/api/uploads/mobile-ads/') ||
    s.startsWith('/uploads/mobile-ads/') ||
    s.startsWith('/banners/') ||
    /^https?:\/\//i.test(s)
  );
}

/**
 * data URL → `/uploads/mobile-ads/{tag}-{id}.{ext}` (이미 URL 이면 그대로)
 */
export async function materializeBannerImageIfDataUrl(banner, tag = 'ad') {
  const b = banner && typeof banner === 'object' ? banner : {};
  const img = String(b.image ?? b.imageUrl ?? '').trim();
  if (!img || isPublicImagePath(img)) return b;
  const m = img.match(DATA_URL_RX);
  if (!m) return b;
  const id = Number(b.id);
  const safeId = Number.isFinite(id) && id > 0 ? Math.floor(id) : Date.now();
  const ext = extFromMime(m[1]);
  const fileName = `${String(tag || 'ad').replace(/[^a-zA-Z0-9_-]/g, '')}-${safeId}.${ext}`;
  const rel = `/api/uploads/mobile-ads/${fileName}`;
  try {
    await fs.mkdir(MOBILE_ADS_UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(MOBILE_ADS_UPLOAD_DIR, fileName), Buffer.from(m[2], 'base64'));
    return { ...b, image: rel };
  } catch (e) {
    console.warn('[bannerImageFiles] materialize failed:', e?.message || e);
    return b;
  }
}

export async function materializeBannerListForPublicApi(banners, tag = 'ad') {
  const list = Array.isArray(banners) ? banners : [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    out.push(await materializeBannerImageForPublicApi(list[i], `${tag}-${i + 1}`));
  }
  return out;
}

/** API 응답용 — data URL 은 디스크 파일이 있을 때만 URL 로, 없으면 data URL 그대로(모바일 즉시 표시) */
export async function materializeBannerImageForPublicApi(banner, tag = 'ad') {
  const b = banner && typeof banner === 'object' ? { ...banner } : {};
  const current = bannerImageRaw(b);
  if (!current) return b;
  if (isBannerDataUrl(current)) {
    const mat = await materializeBannerImageIfDataUrl(b, tag);
    if (mat.image && (await mobileAdUploadFileExists(mat.image))) return mat;
    return { ...b, image: current };
  }
  if (await mobileAdUploadFileExists(current)) return b;
  return b;
}

export function mobileAdUploadAbsPath(publicUrlOrName) {
  const raw = String(publicUrlOrName || '').trim();
  const base = raw.startsWith('/api/uploads/mobile-ads/')
    ? path.basename(raw)
    : path.basename(raw.replace(/^\/uploads\/mobile-ads\//, ''));
  return path.join(MOBILE_ADS_UPLOAD_DIR, base);
}

export async function mobileAdUploadFileExists(publicUrlOrName) {
  const abs = mobileAdUploadAbsPath(publicUrlOrName);
  if (!abs || abs === MOBILE_ADS_UPLOAD_DIR) return false;
  try {
    await fs.access(abs);
    return true;
  } catch {
    return false;
  }
}

/** `main_top-1-10001.png` → { tag: 'main_top-1', id: 10001 } */
export function parseMobileAdUploadFileName(fileName) {
  const base = path.basename(String(fileName || ''));
  const m = base.match(/^(.+)-(\d+)\.(png|jpe?g|webp|gif|bin)$/i);
  if (!m) return null;
  const id = Number(m[2]);
  if (!Number.isFinite(id) || id <= 0) return null;
  return { tag: m[1], id, fileName: base };
}

/** docs 백업·관리자 원본 data URL 후보 */
export function pickBannerImageDataUrlCandidate(banner, backup) {
  const candidates = [
    backup?.imageSourceDataUrl,
    backup?.image_source_data_url,
    backup?.image,
    backup?.imageUrl,
    banner?.imageSourceDataUrl,
    banner?.image_source_data_url,
    banner?.image,
    banner?.imageUrl,
  ];
  for (const raw of candidates) {
    const s = String(raw ?? '').trim();
    if (isBannerDataUrl(s)) return s;
  }
  return '';
}

/** data URL → { contentType, buffer } (PNG/JPEG 등 바로 응답용) */
export function decodeBannerDataUrlBuffer(dataUrl) {
  const s = String(dataUrl ?? '').trim();
  const m = s.match(DATA_URL_RX);
  if (!m) return null;
  const mime = String(m[1] || 'png').toLowerCase();
  const contentType = mime === 'jpg' ? 'image/jpeg' : `image/${mime}`;
  try {
    return { contentType, buffer: Buffer.from(m[2], 'base64') };
  } catch {
    return null;
  }
}

/**
 * 디스크 URL 은 있으나 파일이 없을 때 docs·data URL 백업으로 재생성.
 * (배포 후 uploads 디렉터리 유실 시 모바일·관리자 미리보기 복구)
 */
export async function repairBannerImageIfMissingFile(banner, tag = 'ad', backup) {
  const b = banner && typeof banner === 'object' ? { ...banner } : {};
  const current = bannerImageRaw(b);
  if (!current) return b;
  if (isBannerDataUrl(current)) {
    return materializeBannerImageIfDataUrl(b, tag);
  }
  if (!current.startsWith('/api/uploads/mobile-ads/') && !current.startsWith('/uploads/mobile-ads/')) {
    return b;
  }
  if (await mobileAdUploadFileExists(current)) return b;
  const dataUrl = pickBannerImageDataUrlCandidate(b, backup);
  if (!dataUrl) return b;
  const repaired = await materializeBannerImageIfDataUrl({ ...b, image: dataUrl }, tag);
  if (await mobileAdUploadFileExists(repaired.image)) {
    return repaired;
  }
  /** uploads 디렉터리 유실·쓰기 실패 — 모바일 API·img src 가 data URL 로 즉시 표시 */
  return { ...b, image: dataUrl };
}

export async function repairBannerListForPublicApi(banners, tag = 'ad', docBackup) {
  const list = Array.isArray(banners) ? banners : [];
  const backups = Array.isArray(docBackup) ? docBackup : [];
  const backupById = new Map();
  for (const row of backups) {
    const id = Number(row?.id);
    if (Number.isFinite(id) && id > 0) backupById.set(id, row);
  }
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    const id = Number(b?.id);
    const backup = Number.isFinite(id) ? backupById.get(id) : undefined;
    out.push(await repairBannerImageIfMissingFile(b, `${tag}-${i + 1}`, backup));
  }
  return out;
}

/**
 * 부동산·점포 등록 data:image → `/api/uploads/job-listings/...` (목록 API base64 strip 대응)
 */
import fs from 'fs/promises';
import path from 'path';

const DATA_URL_RX = /^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/s;

export const JOB_LISTINGS_UPLOAD_DIR = path.resolve(
  process.cwd(),
  'server',
  'data',
  'uploads',
  'job-listings',
);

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
    s.startsWith('/api/uploads/job-listings/') ||
    s.startsWith('/uploads/job-listings/') ||
    s.startsWith('/api/uploads/mobile-ads/') ||
    s.startsWith('/uploads/mobile-ads/') ||
    s.startsWith('/banners/') ||
    /^https?:\/\//i.test(s)
  );
}

function safeJobFileStem(jobId, suffix) {
  const id = String(jobId || 'job')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  const suf = String(suffix || 'main')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 24);
  return `${id || 'job'}-${suf || 'main'}`;
}

async function materializeDataUrlIfNeeded(raw, fileStem) {
  const s = String(raw ?? '').trim();
  if (!s || isPublicImagePath(s)) return s;
  const m = s.match(DATA_URL_RX);
  if (!m) return s;
  const ext = extFromMime(m[1]);
  const fileName = `${fileStem}.${ext}`;
  const rel = `/api/uploads/job-listings/${fileName}`;
  try {
    await fs.mkdir(JOB_LISTINGS_UPLOAD_DIR, { recursive: true });
    await fs.writeFile(path.join(JOB_LISTINGS_UPLOAD_DIR, fileName), Buffer.from(m[2], 'base64'));
    return rel;
  } catch (e) {
    console.warn('[jobListingImageFiles] materialize failed:', e?.message || e);
    return s;
  }
}

/**
 * @param {Record<string, unknown>} job
 * @returns {Promise<{ row: Record<string, unknown>; changed: boolean }>}
 */
export async function materializeJobListingMedia(job) {
  if (!job || typeof job !== 'object') return { row: job ?? {}, changed: false };
  const id = String(job.id || '').trim() || `job_${Date.now()}`;
  /** @type {Record<string, unknown>} */
  const next = { ...job };
  let changed = false;

  for (const key of ['storeMainPhoto', 'image']) {
    if (!(key in next)) continue;
    const before = String(next[key] ?? '').trim();
    if (!before) continue;
    const after = await materializeDataUrlIfNeeded(before, safeJobFileStem(id, key));
    if (after !== before) {
      next[key] = after;
      changed = true;
    }
  }

  if (Array.isArray(next.storeExtraPhotos)) {
    const extras = [];
    for (let i = 0; i < next.storeExtraPhotos.length; i++) {
      const before = String(next.storeExtraPhotos[i] ?? '').trim();
      if (!before) {
        extras.push('');
        continue;
      }
      const after = await materializeDataUrlIfNeeded(before, safeJobFileStem(id, `extra-${i + 1}`));
      if (after !== before) changed = true;
      extras.push(after);
    }
    next.storeExtraPhotos = extras;
  }

  return { row: next, changed };
}

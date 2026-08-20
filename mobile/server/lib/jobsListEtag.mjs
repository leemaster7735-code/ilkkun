/**
 * 목록 GET — X-List-Sig(listSigV1) 와 동일 값을 표준 ETag 로 노출.
 */

/**
 * @param {string | null | undefined} raw
 */
export function normalizeEtagToken(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  s = s.replace(/^W\//i, '').trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * @param {string} sig listSigV1
 */
export function formatListEtag(sig) {
  const s = String(sig || '').trim();
  if (!s) return '';
  return `"${s.replace(/"/g, '')}"`;
}

/**
 * @param {import('express').Request} req
 * @returns {{ ifSig: string, ifNoneMatch: string[] }}
 */
export function parseListConditionals(req) {
  const ifSig = String(req.query?.ifSig ?? req.query?.ifsig ?? '').trim();
  const raw = req.headers['if-none-match'];
  const header = Array.isArray(raw) ? raw.join(',') : String(raw ?? '').trim();
  const ifNoneMatch = header
    ? header
        .split(',')
        .map((t) => normalizeEtagToken(t))
        .filter(Boolean)
    : [];
  return { ifSig, ifNoneMatch };
}

/**
 * @param {string} sig
 * @param {{ ifSig?: string, ifNoneMatch?: string[] }} cond
 */
export function listSigMatchesCondition(sig, cond) {
  const s = String(sig || '').trim();
  if (!s) return false;
  const ifSig = String(cond?.ifSig || '').trim();
  if (ifSig && ifSig === s) return true;
  const tokens = cond?.ifNoneMatch || [];
  if (tokens.includes('*')) return true;
  return tokens.some((t) => t === s);
}

/**
 * @param {import('express').Response} res
 * @param {string} sig
 */
export function setListSigAndEtag(res, sig) {
  const s = String(sig || '').trim();
  res.set('X-List-Sig', s);
  const etag = formatListEtag(s);
  if (etag) res.set('ETag', etag);
}

function webview304Supported() {
  return String(process.env.ILKKUN_JOBS_LIST_WEBVIEW_304 || '0').trim() === '1';
}

/**
 * @param {import('express').Response} res
 * @param {string} sig
 * @returns {boolean}
 */
export function finishListUnchanged(res, sig) {
  setListSigAndEtag(res, sig);
  if (webview304Supported()) {
    res.status(304).end();
    return true;
  }
  res.status(200).json({ unchanged: true });
  return true;
}

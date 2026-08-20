import { adminAlert } from './adminDialog';

const POSTCODE_SCRIPT = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';

let scriptPromise: Promise<void> | null = null;

function loadPostcodeScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.daum?.Postcode) {
    return Promise.resolve();
  }
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = POSTCODE_SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('postcode script'));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export type DaumPostcodeResult = {
  zonecode: string;
  roadAddress: string;
};

/** Daum 우편번호 — 도로명 주소 검색 팝업 */
export async function openDaumPostcodeSearch(): Promise<DaumPostcodeResult | null> {
  try {
    await loadPostcodeScript();
    if (!window.daum?.Postcode) {
      await adminAlert('주소 검색 스크립트를 불러오지 못했습니다. 네트워크를 확인해 주세요.', 'error');
      return null;
    }
    return await new Promise((resolve) => {
      new window.daum.Postcode({
        oncomplete(data: {
          address: string;
          roadAddress?: string;
          buildingName?: string;
          zonecode?: string;
        }) {
          const zone = String(data.zonecode || '').trim();
          const road = (data.roadAddress || data.address || '').trim();
          const extra = data.buildingName ? ` (${data.buildingName})` : '';
          resolve({ zonecode: zone, roadAddress: `${road}${extra}`.trim() });
        },
        onclose(state: string) {
          if (state === 'FORCE_CLOSE') resolve(null);
        },
      }).open();
    });
  } catch {
    await adminAlert('주소 검색을 열 수 없습니다.', 'error');
    return null;
  }
}

declare global {
  interface Window {
    daum?: {
      Postcode: new (opts: {
        oncomplete: (data: {
          address: string;
          roadAddress?: string;
          buildingName?: string;
          zonecode?: string;
        }) => void;
        onclose?: (state: string) => void;
      }) => { open: () => void };
    };
  }
}

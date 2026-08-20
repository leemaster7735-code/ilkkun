export const DOCUMENT_SCAN_KEYS = ['alien', 'license', 'healthCert', 'businessReg'] as const;

export type DocumentScanKey = (typeof DOCUMENT_SCAN_KEYS)[number];

export type DocumentScanStage = 'detecting' | 'enhancing' | 'quality';

export type DocumentScanResult = {
  dataUrl: string;
  width: number;
  height: number;
  autoCropped: boolean;
};

export function isDocumentScanKey(key: string): key is DocumentScanKey {
  return (DOCUMENT_SCAN_KEYS as readonly string[]).includes(key);
}

function readImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('사진 파일을 읽을 수 없습니다.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('사진을 열 수 없습니다.'));
      image.onload = () => resolve(image);
      image.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

type Bounds = { left: number; top: number; right: number; bottom: number };

/**
 * 밝은 문서가 어두운 배경보다 넓게 찍힌 경우의 안전한 자동 트리밍.
 * 문서 경계 신뢰도가 낮으면 원본을 보존해 글자·번호가 잘리지 않게 한다.
 */
function detectDocumentBounds(ctx: CanvasRenderingContext2D, width: number, height: number): Bounds | null {
  const sampleW = Math.min(360, width);
  const sampleH = Math.max(1, Math.round((height / width) * sampleW));
  const sample = document.createElement('canvas');
  sample.width = sampleW;
  sample.height = sampleH;
  const sampleCtx = sample.getContext('2d', { willReadFrequently: true });
  if (!sampleCtx) return null;
  sampleCtx.drawImage(ctx.canvas, 0, 0, sampleW, sampleH);
  const pixels = sampleCtx.getImageData(0, 0, sampleW, sampleH).data;

  let minX = sampleW;
  let minY = sampleH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < sampleH; y += 2) {
    for (let x = 0; x < sampleW; x += 2) {
      const i = (y * sampleW + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      // 대부분의 서류는 밝고 색 편차가 낮다. 너무 보수적으로 잡아 문자 영역을 보존한다.
      if (luminance > 132 && chroma < 105) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return null;

  const detectedArea = ((maxX - minX) * (maxY - minY)) / (sampleW * sampleH);
  if (detectedArea < 0.22 || detectedArea > 0.96) return null;

  const scaleX = width / sampleW;
  const scaleY = height / sampleH;
  const padding = Math.round(Math.min(width, height) * 0.035);
  return {
    left: Math.max(0, Math.round(minX * scaleX) - padding),
    top: Math.max(0, Math.round(minY * scaleY) - padding),
    right: Math.min(width, Math.round(maxX * scaleX) + padding),
    bottom: Math.min(height, Math.round(maxY * scaleY) + padding),
  };
}

function renderEnhancedDocument(
  source: HTMLImageElement,
  bounds: Bounds | null,
): { canvas: HTMLCanvasElement; autoCropped: boolean } {
  const sourceW = source.naturalWidth || source.width;
  const sourceH = source.naturalHeight || source.height;
  const crop = bounds || { left: 0, top: 0, right: sourceW, bottom: sourceH };
  const cropW = Math.max(1, crop.right - crop.left);
  const cropH = Math.max(1, crop.bottom - crop.top);
  const scale = Math.min(1, 2048 / Math.max(cropW, cropH));
  const width = Math.max(1, Math.round(cropW * scale));
  const height = Math.max(1, Math.round(cropH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('서류 보정용 캔버스를 준비할 수 없습니다.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Canvas filter는 지원되지 않는 WebView에서 무시되므로 원본 표시를 훼손하지 않는다.
  ctx.filter = 'contrast(1.08) brightness(1.025) saturate(0.94)';
  ctx.drawImage(source, crop.left, crop.top, cropW, cropH, 0, 0, width, height);
  ctx.filter = 'none';
  return { canvas, autoCropped: Boolean(bounds) };
}

/**
 * 가입 서류 전용: EXIF를 해석하는 브라우저 이미지 디코더를 이용해 회전을 바로잡고,
 * 안전한 범위에서 배경을 자동 트리밍한 뒤 밝기·대비를 보정한다.
 * 경계 검출이 확실하지 않으면 원본 전체를 사용해 중요 문구가 잘리는 일을 막는다.
 */
export async function scanDocumentImage(
  file: File,
  onStage?: (stage: Exclude<DocumentScanStage, 'quality'>) => void,
): Promise<DocumentScanResult> {
  onStage?.('detecting');
  const image = await readImage(file);
  const sourceW = image.naturalWidth || image.width;
  const sourceH = image.naturalHeight || image.height;
  if (!sourceW || !sourceH) throw new Error('사진 크기를 확인할 수 없습니다.');

  const analysisScale = Math.min(1, 2048 / Math.max(sourceW, sourceH));
  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = Math.max(1, Math.round(sourceW * analysisScale));
  analysisCanvas.height = Math.max(1, Math.round(sourceH * analysisScale));
  const analysisCtx = analysisCanvas.getContext('2d', { willReadFrequently: true });
  if (!analysisCtx) throw new Error('서류 분석을 시작할 수 없습니다.');
  analysisCtx.drawImage(image, 0, 0, analysisCanvas.width, analysisCanvas.height);
  const detectedAtAnalysisSize = detectDocumentBounds(analysisCtx, analysisCanvas.width, analysisCanvas.height);
  const detected = detectedAtAnalysisSize
    ? {
        left: Math.round(detectedAtAnalysisSize.left / analysisScale),
        top: Math.round(detectedAtAnalysisSize.top / analysisScale),
        right: Math.round(detectedAtAnalysisSize.right / analysisScale),
        bottom: Math.round(detectedAtAnalysisSize.bottom / analysisScale),
      }
    : null;

  onStage?.('enhancing');
  const { canvas, autoCropped } = renderEnhancedDocument(image, detected);
  let dataUrl = canvas.toDataURL('image/webp', 0.9);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  }
  return { dataUrl, width: canvas.width, height: canvas.height, autoCropped };
}

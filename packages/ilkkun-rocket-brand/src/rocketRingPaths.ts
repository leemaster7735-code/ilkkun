/**
 * 256 viewBox — 4색(파·흰·빨·금) 도넛 호.
 *
 * 새 브랜드 이미지(2026-06) 기준: 대각선 위치(NW 파랑·NE 흰색·SE 빨강·SW 금색)에
 * 넓은 호를 두고, 정상(N)·우(E)·하(S)·좌(W) 4곳은 얇은 흑색 구분선만 남긴다.
 * 회전(시계방향)은 CSS 가 담당하므로 시작 각도는 시각적 기준일 뿐이다.
 */
const CX = 128;
const CY = 128;
/** 금색 외곽 림 안쪽 ~ 중앙 다크 원 바깥쪽 사이의 도넛 영역 */
const R_OUT = 118;
const R_IN = 80;
/** 흑색 구분선(정상·우·하·좌) 반각(°) — 값이 클수록 흑색 분리선이 넓어진다 */
const GAP_DEG = 12;

function polar(r: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

function donutArc(startDeg: number, endDeg: number): string {
  const large = endDeg - startDeg > 180 ? 1 : 0;
  const [x1o, y1o] = polar(R_OUT, startDeg);
  const [x2o, y2o] = polar(R_OUT, endDeg);
  const [x2i, y2i] = polar(R_IN, endDeg);
  const [x1i, y1i] = polar(R_IN, startDeg);
  return [
    `M ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
    `A ${R_OUT} ${R_OUT} 0 ${large} 1 ${x2o.toFixed(2)} ${y2o.toFixed(2)}`,
    `L ${x2i.toFixed(2)} ${y2i.toFixed(2)}`,
    `A ${R_IN} ${R_IN} 0 ${large} 0 ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const g = GAP_DEG;

/** NE=흰, SE=빨, SW=금, NW=파 (대각선 중심) */
export const ROCKET_RING_SEGMENTS = [
  { fill: '#f1f5f9', d: donutArc(0 + g, 90 - g) }, // NE 흰색
  { fill: '#dc2626', d: donutArc(90 + g, 180 - g) }, // SE 빨강
  { fill: '#d4af37', d: donutArc(180 + g, 270 - g) }, // SW 금색
  { fill: '#2563eb', d: donutArc(270 + g, 360 - g) }, // NW 파랑
] as const;

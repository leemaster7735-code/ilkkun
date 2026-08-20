/** Toggle ON/OFF · Host GPS 심박이 공유하는 마지막 좌표 (OFF 시 offline POST용) */
let lastErrandAiGps: { lat: number; lng: number } | null = null;

export function rememberErrandAiGps(pos: { lat: number; lng: number } | null | undefined): void {
  const lat = Number(pos?.lat);
  const lng = Number(pos?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  lastErrandAiGps = { lat, lng };
}

export function readLastErrandAiGps(): { lat: number; lng: number } | null {
  return lastErrandAiGps;
}

export function clearLastErrandAiGps(): void {
  lastErrandAiGps = null;
}

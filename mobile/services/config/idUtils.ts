export function newId(prefix: string): string {
  // crypto.randomUUID is supported in modern browsers
  const uid = (globalThis.crypto && 'randomUUID' in globalThis.crypto)
    ? (globalThis.crypto as any).randomUUID()
    : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}${uid.replace(/-/g, '').slice(0, 12)}`;
}

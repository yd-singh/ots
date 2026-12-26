export const MAX_BYTES = 8192;
export const DURATIONS = [600, 1800, 3600, 86400];
export const ID = /^[0-9a-f]{32}$/;

export function encode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

export function decode(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding');
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0)
  );
  if (encode(bytes) !== value) throw new Error('Non-canonical encoding');
  return bytes;
}

import { decode, encode, ID, MAX_BYTES } from './format.ts';

const utf8 = new TextEncoder();
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const aes = (raw: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function wrappingKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

// The API receives only payload. The key or its passphrase-protected envelope stays in the fragment.
export async function seal(text: string, password = '') {
  const bytes = utf8.encode(text);
  if (!text.trim() || bytes.length > MAX_BYTES) throw new Error('Invalid message size');
  if (password && password.trim().length < 12) throw new Error('Passphrase too short');
  const raw = random(32);
  const iv = random(12);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(raw), bytes);
  const payload = encode(new Uint8Array([...iv, ...new Uint8Array(ciphertext)]));
  if (!password) return { payload, envelope: encode(raw) };
  const salt = random(16);
  const nonce = random(12);
  const wrapped = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce },
    await wrappingKey(password, salt),
    raw
  );
  return { payload, envelope: encode(new Uint8Array([...salt, ...nonce, ...new Uint8Array(wrapped)])) };
}

export function parseLink(hash: string) {
  const parts = hash.split('.');
  if (hash.length > 140 || parts.length !== 3 || parts[0] !== '#v1' || !ID.test(parts[1])) {
    throw new Error('Invalid link');
  }
  const envelope = decode(parts[2]);
  if (![32, 76].includes(envelope.length)) throw new Error('Invalid link');
  return { id: parts[1], envelope, protected: envelope.length === 76 };
}

// Authenticate the passphrase locally BEFORE consuming the single-use API response.
export async function unlock(envelope: Uint8Array<ArrayBuffer>, password: string) {
  if (envelope.length === 32) return aes(envelope);
  const key = await wrappingKey(password, envelope.slice(0, 16));
  const raw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: envelope.slice(16, 28) },
    key,
    envelope.slice(28)
  );
  return aes(new Uint8Array(raw));
}

export async function openSecret(payload: string, key: CryptoKey) {
  const packed = decode(payload);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: packed.slice(0, 12) },
    key,
    packed.slice(12)
  );
  return new TextDecoder('utf-8', { fatal: true }).decode(plain);
}

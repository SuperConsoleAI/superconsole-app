/**
 * Deterministic HKDF-SHA256 Scoped Key Derivation for Cloudflare Workers
 * Unified across Rust (`crypto.rs`), Relay (`superconsole-relay/src/crypto.ts`),
 * and Web (`superconsole-web/src/server/crypto.ts`).
 */

import { Buffer } from "node:buffer";

export const HKDF_SALT_SCOPED = "superconsole-scoped-keys-v1";

async function hkdfKey(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
}

/** Decrypt a base64(nonce[12]||ct+tag) blob with an AES-GCM CryptoKey. */
async function aesGcmDecrypt(key: CryptoKey, encoded: string): Promise<string | null> {
  let raw: Uint8Array;
  try {
    raw = new Uint8Array(Buffer.from(encoded, "base64"));
  } catch { return null; }
  if (raw.length < 12 + 16) return null;
  const nonce = raw.slice(0, 12);
  const ct    = raw.slice(12);
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ct);
    return new TextDecoder().decode(pt);
  } catch { return null; }
}

/**
 * Decrypt a userdb token_encrypted blob using the unified account-scoped key:
 * IKM = password, Salt = HKDF_SALT_SCOPED, Info = "account:" + userId.
 */
export async function decryptUserdbToken(
  password: string,
  userId: string,
  encoded: string,
  oldPassword?: string
): Promise<string | null> {
  const enc = new TextEncoder();
  const salt = enc.encode(HKDF_SALT_SCOPED);
  const info = enc.encode(`account:${userId}`);

  const key = await hkdfKey(enc.encode(password), salt, info).catch(() => null);
  if (key) {
    const pt = await aesGcmDecrypt(key, encoded);
    if (pt !== null) return pt;
  }

  if (oldPassword) {
    const oldKey = await hkdfKey(enc.encode(oldPassword), salt, info).catch(() => null);
    if (oldKey) {
      const pt = await aesGcmDecrypt(oldKey, encoded);
      if (pt !== null) return pt;
    }
  }

  return null;
}

/**
 * Derives a 32-byte AES-256-GCM key scoped to "{scope}:{scopeId}".
 * Returns raw Uint8Array (32 bytes).
 */
export async function deriveScopedKeyRaw(
  cookiePassword: string,
  scope: string,
  scopeId: string
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const ikm = enc.encode(cookiePassword);
  const salt = enc.encode(HKDF_SALT_SCOPED);
  const info = enc.encode(`${scope}:${scopeId}`);

  const baseKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const derivedBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    baseKey,
    256 // 32 bytes
  );

  return new Uint8Array(derivedBits);
}

/**
 * Derives a 32-byte AES key and returns it as a base64 string.
 */
export async function deriveScopedKeyBase64(
  cookiePassword: string,
  scope: string,
  scopeId: string
): Promise<string> {
  const raw = await deriveScopedKeyRaw(cookiePassword, scope, scopeId);
  return Buffer.from(raw).toString("base64");
}

/**
 * Derives a 32-byte AES key with an optional key_version (e.g. for rotated org keys).
 */
export async function deriveVersionedScopedKeyBase64(
  cookiePassword: string,
  scope: string,
  scopeId: string,
  version: number = 1
): Promise<string> {
  if (version <= 1) {
    return deriveScopedKeyBase64(cookiePassword, scope, scopeId);
  }
  const enc = new TextEncoder();
  const ikm = enc.encode(cookiePassword);
  const salt = enc.encode(HKDF_SALT_SCOPED);
  const info = enc.encode(`${scope}:${scopeId}:v${version}`);

  const baseKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const derivedBits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    baseKey,
    256
  );

  return Buffer.from(new Uint8Array(derivedBits)).toString("base64");
}

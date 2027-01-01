import { env } from "cloudflare:workers";

// Unified AES-256-GCM scoped encryption matching superconsole-relay and Rust crypto.rs.
// HKDF-SHA256:
//   ikm  = WORKOS_COOKIE_PASSWORD
//   salt = "superconsole-scoped-keys-v1"
//   info = `${scope}:${scopeId}`
//
// Scoped secret format: base64(nonce[12] || ciphertext || tag[16])
// Scoped env_var format: "enc:v1:" || base64(nonce[12] || ciphertext || tag[16]) with AAD = `${scope}|${scopeId}|${key}`
const HKDF_SALT_SCOPED = new TextEncoder().encode("superconsole-scoped-keys-v1");
export const ENV_VAR_PREFIX = "enc:v1:";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function deriveScopedKeyWithPassword(
  cookiePassword: string,
  scope: string,
  scopeId: string,
): Promise<CryptoKey> {
  const password = new TextEncoder().encode(cookiePassword);
  const info = new TextEncoder().encode(`${scope}:${scopeId}`);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    password,
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: HKDF_SALT_SCOPED, info },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function deriveScopedKey(scope: string, scopeId: string): Promise<CryptoKey> {
  return deriveScopedKeyWithPassword(env.WORKOS_COOKIE_PASSWORD, scope, scopeId);
}

export async function encryptScopedWithPassword(
  plaintext: string,
  scope: string,
  scopeId: string,
  cookiePassword: string,
  testNonce?: Uint8Array,
): Promise<string> {
  const key = await deriveScopedKeyWithPassword(cookiePassword, scope, scopeId);
  const nonce = testNonce ?? crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      key,
      new TextEncoder().encode(plaintext),
    ),
  );
  const out = new Uint8Array(nonce.length + ct.length);
  out.set(nonce, 0);
  out.set(ct, nonce.length);
  return toBase64(out);
}

export async function decryptScopedWithPassword(
  encoded: string,
  scope: string,
  scopeId: string,
  cookiePassword: string,
): Promise<string> {
  const key = await deriveScopedKeyWithPassword(cookiePassword, scope, scopeId);
  const raw = fromBase64(encoded);
  const nonce = raw.slice(0, 12);
  const ct = raw.slice(12);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonce },
    key,
    ct,
  );
  return new TextDecoder().decode(pt);
}

export async function encryptScoped(
  plaintext: string,
  scope: string,
  scopeId: string,
): Promise<string> {
  return encryptScopedWithPassword(plaintext, scope, scopeId, env.WORKOS_COOKIE_PASSWORD);
}

export async function decryptScoped(
  encoded: string,
  scope: string,
  scopeId: string,
): Promise<string> {
  return decryptScopedWithPassword(encoded, scope, scopeId, env.WORKOS_COOKIE_PASSWORD);
}

// ── Scoped Environment Variables Encryption (A1) ─────────────────────────────

export async function deriveEnvVarKey(scope: string, scopeId: string): Promise<CryptoKey> {
  return deriveScopedKey(scope, scopeId);
}

export async function encryptEnvVar(plaintext: string, scope: string, scopeId: string, key: string): Promise<string> {
  const encKey = await deriveEnvVarKey(scope, scopeId);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(`${scope}|${scopeId}|${key}`);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, additionalData: aad },
      encKey,
      new TextEncoder().encode(plaintext),
    ),
  );
  const out = new Uint8Array(nonce.length + ct.length);
  out.set(nonce, 0);
  out.set(ct, nonce.length);
  return `${ENV_VAR_PREFIX}${toBase64(out)}`;
}

export async function decryptEnvVar(storedValue: string, scope: string, scopeId: string, key: string): Promise<string> {
  if (!storedValue.startsWith(ENV_VAR_PREFIX)) return storedValue;
  const encKey = await deriveEnvVarKey(scope, scopeId);
  const raw = fromBase64(storedValue.slice(ENV_VAR_PREFIX.length));
  const nonce = raw.slice(0, 12);
  const ct = raw.slice(12);
  const aad = new TextEncoder().encode(`${scope}|${scopeId}|${key}`);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: nonce, additionalData: aad },
    encKey,
    ct,
  );
  return new TextDecoder().decode(pt);
}


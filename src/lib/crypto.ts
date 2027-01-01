import crypto from "node:crypto";

export const ENV_VAR_PREFIX = "enc:v1:";
export const HKDF_SALT_SCOPED = "superconsole-scoped-keys-v1";

// ── Node.js / Server-Side Crypto (Used by server-ipc.ts) ──────────────────────

/**
 * Derives a 32-byte AES-256-GCM key scoped to "{scope}:{scopeId}" using HKDF-SHA256.
 * Matches Rust/Relay/Web unified HKDF derivation byte-for-byte.
 */
export function deriveEnvVarKey(
  scope: string,
  scopeId: string,
  cookiePassword: string
): Buffer {
  const ikm = cookiePassword;
  const salt = Buffer.from(HKDF_SALT_SCOPED);
  const info = Buffer.from(`${scope}:${scopeId}`);
  return Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, 32));
}

/**
 * Encrypts plaintext using AES-256-GCM with scope/key AAD.
 *
 * NOTE: `_testNonce` is strictly optional and intended ONLY for test vectors.
 * In production calls, omit `_testNonce` to always generate a cryptographically
 * secure random 12-byte nonce via `crypto.randomBytes(12)`.
 */
export function encryptEnvVar(
  plaintext: string,
  scope: string,
  scopeId: string,
  key: string,
  cookiePassword: string,
  _testNonce?: Uint8Array | Buffer
): string | null {
  try {
    const derivedKey = deriveEnvVarKey(scope, scopeId, cookiePassword);
    const nonce = _testNonce ? Buffer.from(_testNonce) : crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", derivedKey, nonce);
    const aad = `${scope}|${scopeId}|${key}`;
    cipher.setAAD(Buffer.from(aad));
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${ENV_VAR_PREFIX}${Buffer.concat([nonce, ciphertext, tag]).toString("base64")}`;
  } catch (err) {
    console.warn("[Crypto] Encrypt env_var error:", err);
    return null;
  }
}

/**
 * Decrypts an `enc:v1:...` ciphertext string using AES-256-GCM and scope/key AAD.
 * Returns plaintext or null if decryption/authentication fails.
 */
export function decryptEnvVar(
  storedValue: string,
  scope: string,
  scopeId: string,
  key: string,
  cookiePassword: string
): string | null {
  if (!storedValue.startsWith(ENV_VAR_PREFIX)) return storedValue;
  try {
    const raw = Buffer.from(storedValue.slice(ENV_VAR_PREFIX.length), "base64");
    if (raw.length < 12 + 16) return null;
    const nonce = raw.subarray(0, 12);
    const tag = raw.subarray(raw.length - 16);
    const ciphertext = raw.subarray(12, raw.length - 16);
    const derivedKey = deriveEnvVarKey(scope, scopeId, cookiePassword);
    const decipher = crypto.createDecipheriv("aes-256-gcm", derivedKey, nonce);
    const aad = `${scope}|${scopeId}|${key}`;
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(tag);
    let dec = decipher.update(ciphertext, undefined, "utf8");
    dec += decipher.final("utf8");
    return dec;
  } catch (err) {
    console.warn("[Crypto] Decrypt env_var error:", err);
    return null;
  }
}

// ── WebCrypto / Browser Standards Implementation ──────────────────────────────

/**
 * Derives a CryptoKey for AES-256-GCM using standard WebCrypto (crypto.subtle).
 */
export async function webDeriveEnvVarKey(
  scope: string,
  scopeId: string,
  cookiePassword: string
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const ikm = enc.encode(cookiePassword);
  const salt = enc.encode(HKDF_SALT_SCOPED);
  const info = enc.encode(`${scope}:${scopeId}`);

  const baseKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveKey"]);
  const derived = await crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  return derived as unknown as CryptoKey;
}

/**
 * Encrypts plaintext using WebCrypto AES-GCM with scope/key AAD.
 * Nonce is random by default; `_testNonce` is strictly optional for test vectors.
 */
export async function webEncryptEnvVar(
  plaintext: string,
  scope: string,
  scopeId: string,
  key: string,
  cookiePassword: string,
  _testNonce?: Uint8Array
): Promise<string> {
  const derivedKey = await webDeriveEnvVarKey(scope, scopeId, cookiePassword);
  const nonce = _testNonce ?? crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  const aad = enc.encode(`${scope}|${scopeId}|${key}`);

  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: aad, tagLength: 128 },
    derivedKey,
    enc.encode(plaintext)
  );

  const fullBytes = new Uint8Array(nonce.length + ciphertextBuffer.byteLength);
  fullBytes.set(nonce, 0);
  fullBytes.set(new Uint8Array(ciphertextBuffer), nonce.length);
  return `${ENV_VAR_PREFIX}${Buffer.from(fullBytes).toString("base64")}`;
}

/**
 * Decrypts ciphertext using WebCrypto AES-GCM with scope/key AAD.
 */
export async function webDecryptEnvVar(
  storedValue: string,
  scope: string,
  scopeId: string,
  key: string,
  cookiePassword: string
): Promise<string | null> {
  if (!storedValue.startsWith(ENV_VAR_PREFIX)) return storedValue;
  try {
    const rawBytes = Buffer.from(storedValue.slice(ENV_VAR_PREFIX.length), "base64");
    if (rawBytes.length < 12 + 16) return null;
    const nonce = rawBytes.subarray(0, 12);
    const ciphertextWithTag = rawBytes.subarray(12);

    const derivedKey = await webDeriveEnvVarKey(scope, scopeId, cookiePassword);
    const enc = new TextEncoder();
    const aad = enc.encode(`${scope}|${scopeId}|${key}`);

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce, additionalData: aad, tagLength: 128 },
      derivedKey,
      ciphertextWithTag
    );
    return new TextDecoder().decode(decryptedBuffer);
  } catch (err) {
    console.warn("[Crypto] WebCrypto decrypt error:", err);
    return null;
  }
}

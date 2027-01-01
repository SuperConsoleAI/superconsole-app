import { test } from "node:test";
import assert from "node:assert";
import { webcrypto } from "node:crypto";
import {
  deriveScopedKeyRaw,
  deriveScopedKeyBase64,
  decryptUserdbToken,
} from "../src/crypto.ts";

test("Worker HKDF key derivation matches shared cross-language vector", async () => {
  const password = "test-workos-cookie-password-32bytes!";
  const scope = "project";
  const scopeId = "proj_12345";
  const key = "OPENAI_API_KEY";
  const plaintext = "sk-proj-test1234567890abcdef";
  const nonce = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const expectedEnv =
    "enc:v1:AQIDBAUGBwgJCgsMsjMizoJoNtCBmVuW/mssaj8O1SOTuHenjr2UDtLL8M9YGkKj/G98UcXTK+k=";

  const rawKey = await deriveScopedKeyRaw(password, scope, scopeId);
  assert.strictEqual(rawKey.length, 32, "Key must be exactly 32 bytes");

  const b64Key = await deriveScopedKeyBase64(password, scope, scopeId);
  assert.strictEqual(typeof b64Key, "string");
  assert.strictEqual(Buffer.from(b64Key, "base64").length, 32);

  // Verify exact AES-GCM ciphertext matches Rust/Node shared vector byte-for-byte
  const aesKey = await webcrypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const aad = new TextEncoder().encode(`${scope}|${scopeId}|${key}`);
  const ct = new Uint8Array(
    await webcrypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce, additionalData: aad },
      aesKey,
      new TextEncoder().encode(plaintext)
    )
  );
  const out = new Uint8Array(nonce.length + ct.length);
  out.set(nonce, 0);
  out.set(ct, nonce.length);
  const encoded = `enc:v1:${Buffer.from(out).toString("base64")}`;
  assert.strictEqual(
    encoded,
    expectedEnv,
    "Relay HKDF key must produce the exact shared cross-language vector"
  );

  // Verify account-scoped decryptUserdbToken uses the same unified HKDF
  const userId = "usr_12345";
  const accountRaw = await deriveScopedKeyRaw(password, "account", userId);
  const accountAes = await webcrypto.subtle.importKey(
    "raw",
    accountRaw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const tokenCt = new Uint8Array(
    await webcrypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      accountAes,
      new TextEncoder().encode("turso-token-abc")
    )
  );
  const tokenOut = new Uint8Array(nonce.length + tokenCt.length);
  tokenOut.set(nonce, 0);
  tokenOut.set(tokenCt, nonce.length);
  const decToken = await decryptUserdbToken(
    password,
    userId,
    Buffer.from(tokenOut).toString("base64")
  );
  assert.strictEqual(decToken, "turso-token-abc");
  // Wrong user fails closed
  assert.strictEqual(
    await decryptUserdbToken(password, "usr_other", Buffer.from(tokenOut).toString("base64")),
    null
  );

  console.log("✓ Worker crypto matches cross-language HKDF vector and UserDB token test");
});

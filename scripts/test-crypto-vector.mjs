import assert from 'node:assert';
import {
  deriveEnvVarKey,
  encryptEnvVar,
  decryptEnvVar,
  webEncryptEnvVar,
  webDecryptEnvVar,
  ENV_VAR_PREFIX,
} from '../src/lib/crypto.ts';
import {
  deriveEnvVarKey as ipcDeriveKey,
  encryptEnvVar as ipcEncrypt,
  decryptEnvVar as ipcDecrypt,
} from '../src/lib/server-ipc.ts';

// Shared cross-language test vector (matches test_cross_language_shared_vector in src-tauri/src/crypto.rs)
const PASSWORD = 'test-workos-cookie-password-32bytes!';
const SCOPE = 'project';
const SCOPE_ID = 'proj_12345';
const KEY = 'OPENAI_API_KEY';
const PLAINTEXT = 'sk-proj-test1234567890abcdef';
const FIXED_TEST_NONCE = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
const EXPECTED_CIPHERTEXT = 'enc:v1:AQIDBAUGBwgJCgsMsjMizoJoNtCBmVuW/mssaj8O1SOTuHenjr2UDtLL8M9YGkKj/G98UcXTK+k=';

console.log('Testing cross-language crypto vector using REAL imports from src/lib/crypto.ts and src/lib/server-ipc.ts...');

// ── 1. Test Real server-ipc.ts Exports ─────────────────────────────────────────
console.log('1. Testing server-ipc.ts exported helpers:');
const ipcKey = ipcDeriveKey(SCOPE, SCOPE_ID, PASSWORD);
assert.strictEqual(ipcKey.length, 32, 'Derived key must be 32 bytes');

// Test decryption of the shared vector
const ipcDecrypted = ipcDecrypt(EXPECTED_CIPHERTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
assert.strictEqual(ipcDecrypted, PLAINTEXT, 'server-ipc.ts decryptEnvVar must match original plaintext');

// Verify production calls use random nonces (calling twice produces different ciphertexts)
const prodEnc1 = ipcEncrypt(PLAINTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
const prodEnc2 = ipcEncrypt(PLAINTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
assert.notStrictEqual(prodEnc1, prodEnc2, 'Production encryptEnvVar must use random nonces');
assert.strictEqual(ipcDecrypt(prodEnc1, SCOPE, SCOPE_ID, KEY, PASSWORD), PLAINTEXT);
assert.strictEqual(ipcDecrypt(prodEnc2, SCOPE, SCOPE_ID, KEY, PASSWORD), PLAINTEXT);
console.log('   ✓ server-ipc.ts functions verified and enforce random nonces in production.');

// ── 2. Test Real src/lib/crypto.ts Node Implementation ─────────────────────────
console.log('2. Testing src/lib/crypto.ts Node implementation:');
// Fixed-nonce test path (only used when _testNonce argument is explicitly passed)
const nodeEncWithTestNonce = encryptEnvVar(
  PLAINTEXT,
  SCOPE,
  SCOPE_ID,
  KEY,
  PASSWORD,
  FIXED_TEST_NONCE
);
assert.strictEqual(
  nodeEncWithTestNonce,
  EXPECTED_CIPHERTEXT,
  'Node encryptEnvVar with test nonce must match Rust shared vector byte-for-byte'
);

const nodeDecrypted = decryptEnvVar(EXPECTED_CIPHERTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
assert.strictEqual(nodeDecrypted, PLAINTEXT, 'Node decryptEnvVar must recover original plaintext');
console.log('   ✓ Node.js crypto.ts matches Rust test vector byte-for-byte.');

// ── 3. Test Real src/lib/crypto.ts WebCrypto Implementation ────────────────────
console.log('3. Testing src/lib/crypto.ts WebCrypto (crypto.subtle) implementation:');
const webEncWithTestNonce = await webEncryptEnvVar(
  PLAINTEXT,
  SCOPE,
  SCOPE_ID,
  KEY,
  PASSWORD,
  FIXED_TEST_NONCE
);
assert.strictEqual(
  webEncWithTestNonce,
  EXPECTED_CIPHERTEXT,
  'WebCrypto webEncryptEnvVar with test nonce must match Rust shared vector byte-for-byte'
);

const webDecrypted = await webDecryptEnvVar(EXPECTED_CIPHERTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
assert.strictEqual(webDecrypted, PLAINTEXT, 'WebCrypto webDecryptEnvVar must recover original plaintext');

// Verify WebCrypto production calls also use random nonces
const webProd1 = await webEncryptEnvVar(PLAINTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
const webProd2 = await webEncryptEnvVar(PLAINTEXT, SCOPE, SCOPE_ID, KEY, PASSWORD);
assert.notStrictEqual(webProd1, webProd2, 'WebCrypto production must use random nonces');
assert.strictEqual(await webDecryptEnvVar(webProd1, SCOPE, SCOPE_ID, KEY, PASSWORD), PLAINTEXT);
console.log('   ✓ WebCrypto crypto.ts matches Rust test vector byte-for-byte.');

console.log('\n🎉 ALL REAL CRYPTO IMPORTS & CROSS-LANGUAGE TESTS PASSED SUCCESSFULLY!');

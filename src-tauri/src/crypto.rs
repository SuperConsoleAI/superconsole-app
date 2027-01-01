//! AES-256-GCM encryption for scoped secrets (LLM keys, connectors, env_vars, UserDB tokens).
//!
//! Zero client-side root secrets:
//!   - No `WORKOS_COOKIE_PASSWORD` fallback on the client.
//!   - No hardcoded `SYNC_KEY_SEED` in the client binary.
//!   - All scoped 32-byte AES-256-GCM keys are issued per scope (`account:<id>`, `org:<id>`,
//!     `project:<id>`) by `superconsole-relay` using unified HKDF-SHA256:
//!       IKM  = WORKOS_COOKIE_PASSWORD (server-only)
//!       Salt = "superconsole-scoped-keys-v1"
//!       Info = "{scope}:{scope_id}"
//!   - If a scope key is not present in the in-memory `KEYRING`, operations fail closed.

use aes_gcm::aead::{Aead, KeyInit, OsRng, Payload};
use aes_gcm::{AeadCore, Aes256Gcm, Key, Nonce};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use zeroize::{Zeroize, ZeroizeOnDrop};

pub const ENV_VAR_PREFIX: &str = "enc:v1:";
pub const LOCAL_ENV_PREFIX: &str = "enc:local:v1:";

// ── In-Memory KeyRing ────────────────────────────────────────────────────────
// Holds 32-byte derived scope keys delivered by Cloudflare Relay or session.key.
// Cleared / zeroized on sign-out.
static KEYRING: OnceLock<Mutex<HashMap<String, [u8; 32]>>> = OnceLock::new();
static LOCAL_INSTALL_KEY: OnceLock<Mutex<Option<[u8; 32]>>> = OnceLock::new();

fn local_install_key_lock() -> &'static Mutex<Option<[u8; 32]>> {
    LOCAL_INSTALL_KEY.get_or_init(|| Mutex::new(None))
}

/// Load or create the per-installation random 32-byte key (`local_env.key`, `0600`)
/// used to encrypt pre-login or offline `env_vars` rows so plaintext never touches SQLite.
pub fn load_or_create_local_env_key_in_dir(dir: &std::path::Path) -> Result<[u8; 32], String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = dir.join("local_env.key");
    if path.exists() {
        let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
        if bytes.len() == 32 {
            let mut key = [0u8; 32];
            key.copy_from_slice(&bytes);
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
            }
            if let Ok(mut guard) = local_install_key_lock().lock() {
                #[cfg(test)]
                if let Some(existing) = *guard {
                    return Ok(existing);
                }
                *guard = Some(key);
            }
            return Ok(key);
        }
    }
    if let Ok(mut guard) = local_install_key_lock().lock() {
        #[cfg(test)]
        if let Some(existing) = *guard {
            let _ = std::fs::write(&path, &existing);
            return Ok(existing);
        }
        let mut key = [0u8; 32];
        rand::RngCore::fill_bytes(&mut aes_gcm::aead::OsRng, &mut key);
        std::fs::write(&path, &key).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        }
        *guard = Some(key);
        return Ok(key);
    }
    Err("Failed to lock local_env.key state".to_string())
}

fn get_or_init_local_env_key() -> [u8; 32] {
    let lock = local_install_key_lock();
    let mut guard = lock.lock().unwrap();
    if let Some(k) = *guard {
        return k;
    }
    let mut key = [0u8; 32];
    rand::RngCore::fill_bytes(&mut aes_gcm::aead::OsRng, &mut key);
    *guard = Some(key);
    key
}

/// Remove `local_env.key` on account deletion and zeroize RAM.
pub fn clear_local_env_key(dir: Option<&std::path::Path>) {
    if let Some(d) = dir {
        let _ = std::fs::remove_file(d.join("local_env.key"));
    }
    if let Ok(mut guard) = local_install_key_lock().lock() {
        if let Some(ref mut k) = *guard {
            k.zeroize();
        }
        *guard = None;
    }
}

pub fn is_encrypted_env_value(val: &str) -> bool {
    val.starts_with(ENV_VAR_PREFIX) || val.starts_with(LOCAL_ENV_PREFIX)
}

fn get_keyring_lock() -> &'static Mutex<HashMap<String, [u8; 32]>> {
    KEYRING.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn insert_scope_key(scope: &str, scope_id: &str, key_bytes: [u8; 32]) {
    let key_name = format!("{}:{}", scope, scope_id);
    if let Ok(mut map) = get_keyring_lock().lock() {
        map.insert(key_name, key_bytes);
    }
}

pub fn insert_scope_key_base64(scope: &str, scope_id: &str, b64: &str) -> Result<(), String> {
    let decoded = STANDARD.decode(b64).map_err(|e| e.to_string())?;
    if decoded.len() != 32 {
        return Err("Invalid scope key length: expected 32 bytes".to_string());
    }
    let mut arr = [0u8; 32];
    arr.copy_from_slice(&decoded);
    insert_scope_key(scope, scope_id, arr);
    Ok(())
}

pub fn load_keyring_from_map(scope_keys: &HashMap<String, String>) {
    for (name, b64) in scope_keys {
        if let Some((scope, scope_id)) = name.split_once(':') {
            let _ = insert_scope_key_base64(scope, scope_id, b64);
        }
    }
}

pub fn clear_keyring() {
    if let Ok(mut map) = get_keyring_lock().lock() {
        for (_, key) in map.iter_mut() {
            key.zeroize();
        }
        map.clear();
    }
}

pub fn get_scope_key(scope: &str, scope_id: &str) -> Option<[u8; 32]> {
    let key_name = format!("{}:{}", scope, scope_id);
    get_keyring_lock().lock().ok()?.get(&key_name).copied()
}

// ── Raw AES-256-GCM ──────────────────────────────────────────────────────────

pub fn encrypt_with_raw_key(key: &[u8; 32], plaintext: &[u8]) -> Result<String, String> {
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    let ct = cipher
        .encrypt(&nonce, plaintext)
        .map_err(|_| "encryption failed".to_string())?;
    let mut out = Vec::with_capacity(nonce.len() + ct.len());
    out.extend_from_slice(nonce.as_slice());
    out.extend_from_slice(&ct);
    Ok(STANDARD.encode(out))
}

pub fn decrypt_with_raw_key(key: &[u8; 32], encoded: &str) -> Result<Vec<u8>, String> {
    let raw = STANDARD
        .decode(encoded)
        .map_err(|_| "invalid base64".to_string())?;
    if raw.len() < 12 + 16 {
        return Err("ciphertext too short".to_string());
    }
    let (nonce_bytes, ct) = raw.split_at(12);
    let nonce = Nonce::from_slice(nonce_bytes);
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    cipher
        .decrypt(nonce, ct)
        .map_err(|_| "decryption failed".to_string())
}

// ── Unified Scope-Key Resolution (Fail Closed) ────────────────────────────────

pub fn derive_scoped_key(scope: &str, scope_id: &str) -> Result<[u8; 32], String> {
    get_scope_key(scope, scope_id).ok_or_else(|| {
        format!(
            "Missing scope key for {}:{} (sign in or refresh session)",
            scope, scope_id
        )
    })
}

pub fn derive_scoped_key_old(scope: &str, scope_id: &str) -> Option<[u8; 32]> {
    get_scope_key(scope, &format!("{}:old", scope_id))
}

/// Encrypt `plaintext` with the relay-issued key for `(scope, scope_id)`.
/// Fails closed if the scope key is not hydrated in `KEYRING`.
pub fn encrypt_scoped(plaintext: &str, scope: &str, scope_id: &str) -> Result<String, String> {
    let key = derive_scoped_key(scope, scope_id)?;
    encrypt_with_raw_key(&key, plaintext.as_bytes())
}

/// Decrypt a blob encrypted for `(scope, scope_id)`.
/// Supports `:old` rotated scope keys if hydrated in `KEYRING`; fails closed otherwise.
pub fn decrypt_scoped(encoded: &str, scope: &str, scope_id: &str) -> Result<String, String> {
    let key = derive_scoped_key(scope, scope_id)?;
    if let Ok(pt) = decrypt_with_raw_key(&key, encoded) {
        return String::from_utf8(pt).map_err(|_| "invalid utf-8 plaintext".to_string());
    }

    if let Some(old_key) = derive_scoped_key_old(scope, scope_id) {
        if let Ok(pt) = decrypt_with_raw_key(&old_key, encoded) {
            return String::from_utf8(pt).map_err(|_| "invalid utf-8 plaintext".to_string());
        }
    }

    Err("decryption failed".to_string())
}

// ── Scoped Environment Variables Encryption (A1) ─────────────────────────────
//
// Format: "enc:v1:" || base64( nonce[12] || ciphertext || tag[16] )
// Key:    KEYRING["{scope}:{scope_id}"]
// AAD:    "{scope}|{scope_id}|{key}"

/// Encrypt an env_var value using AES-256-GCM with the relay-issued scope key and AAD.
pub fn encrypt_env_var(
    plaintext: &str,
    scope: &str,
    scope_id: &str,
    key: &str,
) -> Result<String, String> {
    let enc_key = derive_scoped_key(scope, scope_id)?;
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&enc_key));
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    let aad = format!("{}|{}|{}", scope, scope_id, key);
    let payload = Payload {
        msg: plaintext.as_bytes(),
        aad: aad.as_bytes(),
    };
    let ct = cipher
        .encrypt(&nonce, payload)
        .map_err(|_| "env_var encryption failed".to_string())?;
    let mut out = Vec::with_capacity(nonce.len() + ct.len());
    out.extend_from_slice(nonce.as_slice());
    out.extend_from_slice(&ct);
    Ok(format!("{}{}", ENV_VAR_PREFIX, STANDARD.encode(out)))
}

/// Encrypt an `env_var` with the per-install random key (`enc:local:v1:`).
/// Used when no scoped key is available (`scope_id == "local"` or offline); kept out of `sync_outbox`.
pub fn encrypt_local_env_var(
    plaintext: &str,
    scope: &str,
    scope_id: &str,
    key: &str,
) -> Result<String, String> {
    let enc_key = get_or_init_local_env_key();
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&enc_key));
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    let aad = format!("{}|{}|{}", scope, scope_id, key);
    let payload = Payload {
        msg: plaintext.as_bytes(),
        aad: aad.as_bytes(),
    };
    let ct = cipher
        .encrypt(&nonce, payload)
        .map_err(|_| "local env_var encryption failed".to_string())?;
    let mut out = Vec::with_capacity(nonce.len() + ct.len());
    out.extend_from_slice(nonce.as_slice());
    out.extend_from_slice(&ct);
    Ok(format!("{}{}", LOCAL_ENV_PREFIX, STANDARD.encode(out)))
}

/// Encrypt using the relay-issued scope key (`enc:v1:`) whenever `(scope, scope_id)` is present
/// (and `scope_id != "local"`); otherwise encrypt using the per-install random key (`enc:local:v1:`).
/// Never returns plaintext.
pub fn encrypt_env_var_or_local(
    plaintext: &str,
    scope: &str,
    scope_id: &str,
    key: &str,
) -> Result<String, String> {
    if scope_id != "local" && derive_scoped_key(scope, scope_id).is_ok() {
        encrypt_env_var(plaintext, scope, scope_id, key)
    } else {
        encrypt_local_env_var(plaintext, scope, scope_id, key)
    }
}

/// Decrypt an env_var value (`enc:v1:` or `enc:local:v1:`). Legacy unencrypted values return unchanged.
/// Supports `:old` rotated scope keys if hydrated in `KEYRING`; fails closed otherwise.
pub fn decrypt_env_var(
    stored_value: &str,
    scope: &str,
    scope_id: &str,
    key: &str,
) -> Result<String, String> {
    if let Some(encoded) = stored_value.strip_prefix(LOCAL_ENV_PREFIX) {
        let raw = STANDARD
            .decode(encoded)
            .map_err(|_| "invalid base64 in local env_var ciphertext".to_string())?;
        if raw.len() < 12 + 16 {
            return Err("local env_var ciphertext too short".to_string());
        }
        let (nonce_bytes, ct) = raw.split_at(12);
        let nonce = Nonce::from_slice(nonce_bytes);
        let aad = format!("{}|{}|{}", scope, scope_id, key);
        let enc_key = get_or_init_local_env_key();
        let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&enc_key));
        let pt = cipher
            .decrypt(
                nonce,
                Payload {
                    msg: ct,
                    aad: aad.as_bytes(),
                },
            )
            .map_err(|_| "local env_var decryption failed".to_string())?;
        return String::from_utf8(pt).map_err(|_| "invalid utf-8 plaintext in local env_var".to_string());
    }
    if !stored_value.starts_with(ENV_VAR_PREFIX) {
        return Ok(stored_value.to_string());
    }
    let encoded = &stored_value[ENV_VAR_PREFIX.len()..];
    let raw = STANDARD
        .decode(encoded)
        .map_err(|_| "invalid base64 in env_var ciphertext".to_string())?;
    if raw.len() < 12 + 16 {
        return Err("env_var ciphertext too short".to_string());
    }
    let (nonce_bytes, ct) = raw.split_at(12);
    let nonce = Nonce::from_slice(nonce_bytes);
    let aad = format!("{}|{}|{}", scope, scope_id, key);

    let enc_key = derive_scoped_key(scope, scope_id)?;
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&enc_key));
    let payload = Payload {
        msg: ct,
        aad: aad.as_bytes(),
    };
    if let Ok(pt) = cipher.decrypt(nonce, payload) {
        return String::from_utf8(pt).map_err(|_| "invalid utf-8 plaintext in env_var".to_string());
    }

    if let Some(old_key) = derive_scoped_key_old(scope, scope_id) {
        let cipher_old = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&old_key));
        let payload_retry = Payload {
            msg: ct,
            aad: aad.as_bytes(),
        };
        if let Ok(pt) = cipher_old.decrypt(nonce, payload_retry) {
            return String::from_utf8(pt)
                .map_err(|_| "invalid utf-8 plaintext in env_var".to_string());
        }
    }

    Err("env_var decryption failed (key or AAD mismatch)".to_string())
}

// ── Zeroizing Secret Token ────────────────────────────────────────────────────

#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct SecretToken {
    inner: String,
}

impl SecretToken {
    pub fn new(s: String) -> Self {
        Self { inner: s }
    }

    pub fn as_str(&self) -> &str {
        &self.inner
    }

    pub fn is_empty(&self) -> bool {
        self.inner.is_empty()
    }

    #[allow(dead_code)]
    pub fn masked(&self) -> String {
        let s = self.as_str();
        if s.is_empty() {
            return String::new();
        }
        if s.len() >= 8 {
            format!("{}••••{}", &s[..4], &s[s.len() - 4..])
        } else {
            "••••••••".to_string()
        }
    }
}

impl std::fmt::Debug for SecretToken {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[REDACTED]")
    }
}

impl std::fmt::Display for SecretToken {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[REDACTED]")
    }
}

/// Encrypt a UserDB Turso token with the user's account scope key (`account:<user_id>`).
pub fn encrypt_userdb_token(token: &str, user_id: &str) -> Result<String, String> {
    encrypt_scoped(token, "account", user_id)
}

/// Decrypt a UserDB Turso token using the user's account scope key (`account:<user_id>`).
/// Returns `(SecretToken, false)`. Fails closed if the key is missing or auth fails.
pub fn decrypt_userdb_token(encoded: &str, user_id: &str) -> Result<(SecretToken, bool), String> {
    let pt = decrypt_scoped(encoded, "account", user_id)?;
    Ok((SecretToken::new(pt), false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use hkdf::Hkdf;
    use sha2::Sha256;

    const HKDF_SALT_SCOPED: &[u8] = b"superconsole-scoped-keys-v1";

    fn derive_relay_vector_key(password: &str, scope: &str, scope_id: &str) -> [u8; 32] {
        let hk = Hkdf::<Sha256>::new(Some(HKDF_SALT_SCOPED), password.as_bytes());
        let info = format!("{}:{}", scope, scope_id);
        let mut okm = [0u8; 32];
        hk.expand(info.as_bytes(), &mut okm).unwrap();
        okm
    }

    #[test]
    fn test_missing_scope_key_fails_closed() {
        let err = encrypt_scoped("secret", "project", "proj_missing_xyz").unwrap_err();
        assert!(err.contains("Missing scope key"));
        assert!(decrypt_scoped("AAAA", "project", "proj_missing_xyz").is_err());
        assert!(encrypt_env_var("secret", "org", "org_missing_xyz", "KEY").is_err());
        assert!(encrypt_userdb_token("turso-tok", "usr_missing_xyz").is_err());
    }

    #[test]
    fn test_scoped_secret_roundtrip_and_isolation() {
        insert_scope_key("project", "proj_iso_a", [0x11u8; 32]);
        insert_scope_key("project", "proj_iso_b", [0x22u8; 32]);

        let enc = encrypt_scoped("sk-secret-abc", "project", "proj_iso_a").unwrap();
        assert_eq!(decrypt_scoped(&enc, "project", "proj_iso_a").unwrap(), "sk-secret-abc");
        assert!(decrypt_scoped(&enc, "project", "proj_iso_b").is_err());
        assert!(decrypt_scoped(&enc, "org", "proj_iso_a").is_err());
    }

    #[test]
    fn test_secret_token_never_in_logs() {
        let raw = "turso-sensitive-token-abcdef123456";
        let secret = SecretToken::new(raw.to_string());

        let disp = format!("{}", secret);
        assert_eq!(disp, "[REDACTED]");
        assert!(!disp.contains(raw));

        let dbg = format!("{:?}", secret);
        assert_eq!(dbg, "[REDACTED]");
        assert!(!dbg.contains(raw));

        let masked = secret.masked();
        assert_eq!(masked, "turs••••3456");
        assert!(!masked.contains(raw));
    }

    #[test]
    fn test_userdb_token_roundtrip_with_keyring() {
        let uid = "usr_keyring_roundtrip";
        insert_scope_key("account", uid, [0x33u8; 32]);

        let token_raw = "eyJ_userdb_token_xyz";
        let enc = encrypt_userdb_token(token_raw, uid).unwrap();
        let (dec, was_legacy) = decrypt_userdb_token(&enc, uid).unwrap();
        assert!(!was_legacy);
        assert_eq!(dec.as_str(), token_raw);

        // Wrong user fails closed
        insert_scope_key("account", "usr_other", [0x44u8; 32]);
        assert!(decrypt_userdb_token(&enc, "usr_other").is_err());
    }

    #[test]
    fn test_env_var_encryption_roundtrip_and_aad_binding() {
        let plain = "postgres://user:password@localhost:5432/mydb";
        let scope = "project";
        let scope_id = "proj_aad_alpha";
        let key = "DATABASE_URL";

        insert_scope_key(scope, scope_id, [0x55u8; 32]);
        insert_scope_key("org", scope_id, [0x66u8; 32]);
        insert_scope_key(scope, "proj_aad_beta", [0x77u8; 32]);

        let enc = encrypt_env_var(plain, scope, scope_id, key).unwrap();
        assert!(enc.starts_with(ENV_VAR_PREFIX), "Must start with enc:v1:");
        assert_ne!(enc, plain);

        let dec = decrypt_env_var(&enc, scope, scope_id, key).unwrap();
        assert_eq!(dec, plain);

        assert!(decrypt_env_var(&enc, "org", scope_id, key).is_err());
        assert!(decrypt_env_var(&enc, scope, "proj_aad_beta", key).is_err());
        assert!(decrypt_env_var(&enc, scope, scope_id, "OTHER_KEY").is_err());

        let legacy_plain = "plain_value_without_prefix";
        assert_eq!(decrypt_env_var(legacy_plain, scope, scope_id, key).unwrap(), legacy_plain);
    }

    #[test]
    fn test_cross_language_shared_vector() {
        let password = "test-workos-cookie-password-32bytes!";
        let scope = "project";
        let scope_id = "proj_12345";
        let key = "OPENAI_API_KEY";
        let plaintext = "sk-proj-test1234567890abcdef";
        let nonce_bytes: [u8; 12] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

        // Unified HKDF key (identical across Rust, Relay, and Web)
        let okm = derive_relay_vector_key(password, scope, scope_id);
        insert_scope_key(scope, scope_id, okm);

        // 1. Shared env_var vector (with AAD)
        let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&okm));
        let nonce = Nonce::from_slice(&nonce_bytes);
        let aad = format!("{}|{}|{}", scope, scope_id, key);
        let ct = cipher
            .encrypt(nonce, Payload { msg: plaintext.as_bytes(), aad: aad.as_bytes() })
            .unwrap();
        let mut out = Vec::with_capacity(nonce_bytes.len() + ct.len());
        out.extend_from_slice(&nonce_bytes);
        out.extend_from_slice(&ct);
        let result = format!("{}{}", ENV_VAR_PREFIX, STANDARD.encode(out));

        let expected_env = "enc:v1:AQIDBAUGBwgJCgsMsjMizoJoNtCBmVuW/mssaj8O1SOTuHenjr2UDtLL8M9YGkKj/G98UcXTK+k=";
        assert_eq!(result, expected_env, "Rust env_var ciphertext must match Node.js and WebCrypto byte-for-byte");
        assert_eq!(decrypt_env_var(expected_env, scope, scope_id, key).unwrap(), plaintext);

        // 2. Shared scoped secret vector (LLM keys / connectors / userdb_token — no AAD)
        let ct_scoped = cipher.encrypt(nonce, plaintext.as_bytes()).unwrap();
        let mut out_scoped = Vec::with_capacity(nonce_bytes.len() + ct_scoped.len());
        out_scoped.extend_from_slice(&nonce_bytes);
        out_scoped.extend_from_slice(&ct_scoped);
        let result_scoped = STANDARD.encode(out_scoped);
        assert_eq!(
            decrypt_scoped(&result_scoped, scope, scope_id).unwrap(),
            plaintext
        );
    }

    #[test]
    fn test_cookie_password_old_fallback_on_rotation() {
        let old_pwd = "previous-cookie-password-secret-1234567890123456";
        let new_pwd = "new-cookie-password-secret-98765432109876543210";
        let scope = "account";
        let scope_id = "usr_rotate_test";
        let secret_text = "sk-super-secret-key-to-preserve";

        let okm_old = derive_relay_vector_key(old_pwd, scope, scope_id);
        let okm_new = derive_relay_vector_key(new_pwd, scope, scope_id);

        let old_ciphertext = encrypt_with_raw_key(&okm_old, secret_text.as_bytes()).unwrap();

        insert_scope_key(scope, scope_id, okm_new);
        insert_scope_key(scope, &format!("{}:old", scope_id), okm_old);

        let decrypted = decrypt_scoped(&old_ciphertext, scope, scope_id).unwrap();
        assert_eq!(decrypted, secret_text);
    }
}

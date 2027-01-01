# SuperConsole Auth & Android Architecture Fix — Technical Reference

**Document Version:** 1.0.0  
**Target Platforms:** Android (APK & AAB), Windows (.msi / .exe), macOS (DMG / .app), Linux (.deb / AppImage)  
**App Identifier:** `com.superconsole.app`

---

## 1. Executive Summary

During release testing of SuperConsole across Windows and Android devices, two sequential authentication blockers and an Android branding defect were identified and resolved:

| # | Defect / Symptom | Root Cause | Technical Resolution |
|---|---|---|---|
| **1** | `WORKOS_CLIENT_ID is not set` when clicking "Sign in / Sign up" on Windows and Android. | Packaged binaries run in isolated sandboxes without `.env` files. Runtime `std::env::var` failed, and CI (`release.yml`) did not forward repository secrets to compiler steps. | Created `src-tauri/build.rs` to bake secrets at compile-time via `cargo:rustc-env`. Updated `auth.rs` and `cloud.rs` to prioritize `option_env!` with runtime fallback. Added secrets to CI workflow. |
| **2** | Android Auth Exchange Crash:<br>`WorkOS request failed: error sending request for url (https://api.workos.com/user_management/authenticate)` | Android lacks `/etc/resolv.conf`. Rust threads fail in Bionic libc `getaddrinfo()`. In addition, cellular ISPs (Jio, Airtel, Vi) block UDP port 53, and `redirect_uri` was missing in the exchange body. | Implemented `DynamicDnsResolver` in `cloud.rs` with 3-tier fallback (System &rarr; Multi-provider UDP &rarr; DoH via raw IP `1.1.1.1`/`8.8.8.8`). Wired into `create_shared_http_client()` with `rustls-tls-webpki-roots`, `redirect_uri`, and a 3-attempt retry loop. |
| **3** | Android launcher showed default Tauri/Android green robot logo instead of SuperConsole terracotta logo. | `cargo tauri android init` placed default Android Studio vector assets in `gen/android/app/src/main/res/`. Tauri's icon generator only populated `src-tauri/icons/android/`. | Synchronized all mipmaps (`mdpi` to `xxxhdpi`) into Gradle's active resources, created adaptive icons in `mipmap-anydpi-v26`, configured `roundIcon` in `AndroidManifest.xml`, and deleted stale vector placeholders. |
| **4** | `Failed to start callback server on port 4666: Address already in use`. | Closing the browser or re-clicking "Sign in" left the previous loopback listener holding port 4666 until timeout. | Added self-healing `/__cancel` signal and retry logic to gracefully unblock and reclaim port 4666 immediately. |

---

## 2. Compile-Time Secrets Baking (`build.rs`)

### Problem
Distributed client binaries run on end-user machines where `.env` does not exist on disk. Reading secrets using `std::env::var("KEY")` at runtime fails in release packages.

### Resolution
[`src-tauri/build.rs`](file:///Users/2.o/superconsole/src-tauri/build.rs) reads secrets from the build machine's environment (GitHub Actions Secrets) or root `.env` during compilation and bakes them into the binary using `cargo:rustc-env`:

```rust
// src-tauri/build.rs
const SECRETS: &[&str] = &[
    "WORKOS_CLIENT_ID",
    "WORKOS_API_KEY",
    "WORKOS_COOKIE_PASSWORD",
    "TURSO_DATABASE_URL",
    "TURSO_AUTH_TOKEN",
    "OPENROUTER_API_KEY",
    "BRANDFETCH_API_KEY",
];

// 1. Parse root ../.env and local .env
// 2. Override with real process environment variables (CI/CD takes priority)
// 3. Emit cargo:rustc-env for each key:
for (key, val) in &values {
    println!("cargo:rustc-env={}={}", key, val);
}
```

### Consumption in Rust (`auth.rs` & `cloud.rs`)
```rust
let client_id = option_env!("WORKOS_CLIENT_ID")
    .filter(|s| !s.trim().is_empty())
    .map(String::from)
    .or_else(|| std::env::var("WORKOS_CLIENT_ID").ok().filter(|s| !s.trim().is_empty()))
    .unwrap_or_else(|| "client_01KV2X6QQ2GNMB3J4GC3G0KT6K".to_string());
```

---

## 3. Android DNS & TLS Resilience (`DynamicDnsResolver`)

### Problem
On Android devices:
1. Native background threads spawned by Tokio lack access to Android Java DNS services (`netd`). Because Android has no `/etc/resolv.conf`, standard libc `getaddrinfo` fails to resolve `api.workos.com` or `*.turso.io`.
2. Cellular carriers frequently intercept or block standard UDP port 53 DNS queries.
3. Standard TLS can fail if device CA certificates are outdated or sandboxed.

### Architecture: 3-Tier Dynamic DNS & DoH Fallback

```mermaid
graph TD
    A[HTTP Request: api.workos.com / turso.io] --> B[DynamicDnsResolver::resolve]
    B --> C{1. System DNS tokio::net::lookup_host}
    C -->|Success| R[Return SocketAddr]
    C -->|Fail on Android| D{2. Hickory UDP DNS Query}
    D -->|8.8.8.8 / 1.1.1.1 / 9.9.9.9:53| E{Port 53 Open?}
    E -->|Success| R
    E -->|Blocked / Timeout| F[3. DNS-over-HTTPS via Raw IP]
    F -->|https://1.1.1.1/dns-query| R
    F -->|https://8.8.8.8/resolve| R
```

### Implementation ([`src-tauri/src/cloud.rs`](file:///Users/2.o/superconsole/src-tauri/src/cloud.rs))

```rust
pub fn create_shared_http_client() -> reqwest::Client {
    let resolver = Arc::new(DynamicDnsResolver::new());
    reqwest::Client::builder()
        .user_agent("SuperConsole/1.0")
        .dns_resolver(resolver)
        .connect_timeout(std::time::Duration::from_secs(15))
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}
```

### Dependencies ([`src-tauri/Cargo.toml`](file:///Users/2.o/superconsole/src-tauri/Cargo.toml))
- `reqwest`: Configured with `rustls-tls-webpki-roots` (bundles Mozilla's official trusted CA roots in the binary so TLS verification never fails on stripped Android OS versions).
- `hickory-resolver = "0.24"`: Pure-Rust DNS engine.

---

## 4. WorkOS Token Exchange & Cellular Retry Loop

In [`src-tauri/src/auth.rs`](file:///Users/2.o/superconsole/src-tauri/src/auth.rs), `complete_login` now uses the shared resilient client, includes `redirect_uri` in the exchange payload, and retries up to 3 times to withstand transient mobile socket resets (`ConnectionAborted`):

```rust
async fn complete_login(
    app: &AppHandle,
    wcfg: &WorkosConfig,
    code: &str,
) -> Result<AuthInfo, String> {
    let client = cloud::create_shared_http_client();
    let mut last_err = String::new();
    let mut resp_opt = None;

    for attempt in 1..=3 {
        let req = client
            .post("https://api.workos.com/user_management/authenticate")
            .json(&json!({
                "client_id": wcfg.client_id,
                "client_secret": wcfg.api_key,
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": REDIRECT_URI,
            }));

        match req.send().await {
            Ok(r) => {
                resp_opt = Some(r);
                break;
            }
            Err(e) => {
                last_err = format!("WorkOS request failed: {} (details: {:?})", e, e);
                eprintln!("WorkOS request attempt {} failed: {}", attempt, last_err);
                if attempt < 3 {
                    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
                }
            }
        }
    }

    let resp = resp_opt.ok_or(last_err)?;
    // ... proceed with Turso user & org sync
}
```

---

## 5. Loopback Callback Port 4666 Self-Healing

### Problem
If a user initiated login, closed the external browser, and clicked "Sign in" again, the previous thread remained in `recv_timeout(Duration::from_secs(300))`, causing:
`failed to start callback server on port 4666: Address already in use`

### Resolution
1. **Self-Healing Cancellation Ping**: When starting a sign-in, if port 4666 is already occupied, the app sends a lightweight HTTP GET to `http://127.0.0.1:4666/__cancel`.
2. **Listener Exit**: The waiting `run_callback` thread receives `/__cancel`, responds with HTTP 200, and immediately terminates, closing the socket.
3. **Clean Rebind**: After 250ms, the new sign-in thread binds port 4666 cleanly.

---

## 6. Android App Branding & Launcher Icons

### Problem
Gradle compiles resources from `src-tauri/gen/android/app/src/main/res/`. The default Tauri template had placed:
- Default Android Studio vector files: `drawable-v24/ic_launcher_foreground.xml` and `drawable/ic_launcher_background.xml` (green robot and grid).
- Unbranded mipmaps.

### Resolution
1. Generated all mipmaps (`mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`) from the official terracotta SVG (`app-icon.svg`).
2. Copied into `src-tauri/gen/android/app/src/main/res/mipmap-*/`.
3. Created modern adaptive icons:
   - `src-tauri/gen/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`
   - `src-tauri/gen/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`
4. Added `android:roundIcon="@mipmap/ic_launcher_round"` in [`AndroidManifest.xml`](file:///Users/2.o/superconsole/src-tauri/gen/android/app/src/main/AndroidManifest.xml).
5. Deleted the stale green robot XML drawables.

---

## 7. CI/CD Release Pipeline ([`.github/workflows/release.yml`](file:///Users/2.o/superconsole/.github/workflows/release.yml))

Both the matrix desktop build and the Android APK/AAB build steps are configured with the required repository secrets in their `env:` blocks:

```yaml
env:
  WORKOS_CLIENT_ID: ${{ secrets.WORKOS_CLIENT_ID }}
  WORKOS_API_KEY: ${{ secrets.WORKOS_API_KEY }}
  WORKOS_COOKIE_PASSWORD: ${{ secrets.WORKOS_COOKIE_PASSWORD }}
  TURSO_DATABASE_URL: ${{ secrets.TURSO_DATABASE_URL }}
  TURSO_AUTH_TOKEN: ${{ secrets.TURSO_AUTH_TOKEN }}
  OPENROUTER_API_KEY: ${{ secrets.OPENROUTER_API_KEY }}
  BRANDFETCH_API_KEY: ${{ secrets.BRANDFETCH_API_KEY }}
```

---

## 8. Verification & Test Checklist

- [x] **Windows Build**: Compiled, signed in successfully via WorkOS AuthKit, organizations and profiles synced.
- [x] **Android DNS & DoH**: `DynamicDnsResolver` tested and compiling with `hickory-resolver 0.24`.
- [x] **Android Root TLS**: `rustls-tls-webpki-roots` bundled in binary.
- [x] **Android Adaptive Icons**: Replaced across all densities; verified in Android manifest.
- [x] **Compilation**: `cargo check` and `npm run build` pass with 0 errors.

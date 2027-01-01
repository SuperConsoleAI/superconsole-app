# Zero-Secrets Client Architecture: RAM-Only Credential Hydration & Direct High-Throughput Pipelines

> **How to build client applications (Desktop, Mobile, CLI) that contain zero baked-in secrets, withstand `strings` binary analysis, eliminate backend proxy costs at scale (1M+ DAU), and support instant global key rotation without app updates.**

---

## 1. The Core Problem

When distributing client applications (macOS `.dmg`, Windows `.exe`, Linux binaries, iOS/Android apps), developers frequently make one of two critical architectural mistakes:

### Mistake A: Hardcoding Secrets at Compile Time
```rust
// ❌ CRITICAL SECURITY VULNERABILITY
const TURSO_AUTH_TOKEN: &str = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...";
```
* **Why it fails**: Running `strings -a <binary> | grep -E "eyJ|Bearer"` or opening the binary in a decompiler (Ghidra, Hopper, IDA) instantly reveals the token in plain text. Any user can extract the key, bypass the app, and read, write, or drop your database.

### Mistake B: Routing Every Request Through a Backend Proxy
```
[Client] ──(1M users × writes every 30s)──> [Cloudflare Worker / Server] ──> [Database]
```
* **Why it fails**: While this hides the database token behind the server, it creates an enormous scalability and cost bottleneck. At 1M daily active users (DAU) flushing metrics or telemetry every 30 seconds, your backend receives **over 50 million requests per day**, leading to massive cloud compute bills and high latency.

---

## 2. The Solution: Relay-Mediated Telemetry & RAM-Only Read Endpoints

Instead of delivering write-capable UsageDB tokens (`TURSO_USAGE_AUTH_TOKEN`) to end-user devices where a debugger could extract them and forge cross-user telemetry:
1. **Binary on Disk**: Contains zero secrets.
2. **Scoped Keys & Read-Only Central Endpoint**: Authenticated clients receive per-scope AES-256-GCM keys (`account:*`, `org:*`, `project:*`) and read-only `central_endpoint` in RAM only (zeroized on sign-out).
3. **Usage Telemetry via Relay (`P4-07`, `P5-06`)**: Clients never receive `TURSO_USAGE_AUTH_TOKEN` (direct UsageDB pipeline is disabled via `DIRECT_USAGE_PIPELINE_ENABLED = false`). Usage rollups batch on the 120-second debounce to authenticated `POST /v1/usage`, which writes only the authenticated user's rows, recomputes USD cost server-side, caps per-request totals, and rejects decreasing daily totals.

### Guarantees of this Architecture:
1. **Clean Binary**: `strings -a app_binary | grep -E "eyJ"` returns **zero tokens**.
2. **Zero Root/DB Secrets on Disk**: `TURSO_USAGE_AUTH_TOKEN`, `TURSO_AUTH_TOKEN`, and `WORKOS_COOKIE_PASSWORD` never exist in `.env`, SQLite, config files, or release binaries.
3. **Relay-Mediated Telemetry by Default (`P4-07`, `P5-06`)**: Debounced `POST /v1/usage` (120s) prevents forging cross-user telemetry while avoiding per-token Worker load; direct `UsageDB` pipeline stays disabled (`ENABLE_DIRECT_USAGE_DB_ENDPOINT !== "true"`, client `DIRECT_USAGE_PIPELINE_ENABLED = false`).
4. **Instant Global Key Rotation**: Changing the secret on the worker immediately updates all active clients worldwide on their next launch without an app re-release.
5. **Total Database Isolation**: Sensitive central tables (billing, user vaults, cross-user usage) remain strictly behind the worker and never expose write tokens to any client.

---

## 3. Step-by-Step Implementation Blueprint

Follow these steps to implement this pattern in any new application.

---

### Step 1: Strip All Secrets from Client Build Configuration

Ensure your build system (Cargo, Webpack, Vite, Xcode, Gradle) never embeds secret environment variables into release binaries.

**In Rust (`build.rs`):**
```rust
fn main() {
    // Only embed non-sensitive public endpoints. NEVER embed auth tokens.
    let public_vars = [
        "TURSO_USAGE_DATABASE_URL", // Safe: public hostname (e.g. libsql://console-superconsole...)
    ];

    for var in public_vars {
        if let Ok(val) = std::env::var(var) {
            println!("cargo:rustc-env={}={}", var, val);
        }
    }
    
    // Explicitly FORBID tokens from compile-time embedding
    // TURSO_USAGE_AUTH_TOKEN must NEVER be listed here!
}
```

---

### Step 2: Implement the Cloudflare Relay Worker (The Gatekeeper)

Store the master database token in Cloudflare Worker Secrets (`wrangler secret put`). The worker serves as the authenticated credential dispensary.

**Worker Secret Configuration:**
```bash
npx wrangler secret put TURSO_USAGE_AUTH_TOKEN
# Paste your database token when prompted
```

**Worker Session Endpoint (`index.ts`):**
```typescript
interface Env {
  TURSO_USAGE_DATABASE_URL?: string;
  TURSO_USAGE_AUTH_TOKEN?: string;
  ENABLE_DIRECT_USAGE_DB_ENDPOINT?: string; // Disabled by default (P4-07)
  // ... other secrets
}

app.post('/v1/session/refresh', async (c) => {
  // 1. Authenticate the user / device session (per-device token_hash)
  const user = await authenticateDeviceSession(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  // 2. Withhold direct UsageDB write token unless explicitly enabled (P4-07)
  const usageEndpoint =
    c.env.ENABLE_DIRECT_USAGE_DB_ENDPOINT === "true" && c.env.TURSO_USAGE_AUTH_TOKEN
      ? {
          url: c.env.TURSO_USAGE_DATABASE_URL || "https://your-db-instance.turso.io",
          token: c.env.TURSO_USAGE_AUTH_TOKEN,
        }
      : null;

  // 3. Return read-only Central endpoint + per-scope HKDF keys to client over TLS
  return c.json({
    user_id: user.id,
    device_id: user.device_id,
    usage_endpoint: usageEndpoint,
    central_endpoint: centralReadEndpoint,
    scope_keys: user.scope_keys, // Dynamic symmetric keys (`account:*`, `org:*`, `project:*`) for RAM
  });
});
```

---

### Step 3: Implement RAM-Only Credential Storage in Client

Create a thread-safe, in-memory credential cache that is **never** written to disk and is erased upon exit/sign-out (`Zeroize` + `ZeroizeOnDrop`).

**In Rust (`src/worker_client.rs`):**
```rust
use std::sync::{OnceLock, RwLock};
use zeroize::{Zeroize, ZeroizeOnDrop};

#[derive(Clone, Debug, Zeroize, ZeroizeOnDrop)]
pub struct UsageEndpoint {
    pub url: String,
    pub token: String, // Automatically zeroized on drop
}

static USAGE_ENDPOINT_CACHE: OnceLock<RwLock<Option<UsageEndpoint>>> = OnceLock::new();

fn get_cache() -> &'static RwLock<Option<UsageEndpoint>> {
    USAGE_ENDPOINT_CACHE.get_or_init(|| RwLock::new(None))
}

/// Store credentials in RAM only
pub fn set_usage_endpoint(endpoint: UsageEndpoint) {
    if let Ok(mut lock) = get_cache().write() {
        *lock = Some(endpoint);
    }
}

/// Retrieve credentials from RAM
pub fn get_usage_endpoint() -> Option<UsageEndpoint> {
    get_cache().read().ok()?.clone()
}

/// Wipe credentials on sign-out
pub fn clear_usage_endpoint() {
    if let Ok(mut lock) = get_cache().write() {
        if let Some(mut ep) = lock.take() {
            ep.zeroize();
        }
    }
}
```

---

### Step 4: Hydrate Credentials on Startup

When the application boots or user logs in, fetch the session from the worker and hydrate RAM:

**In Rust Client Startup (`src/auth.rs`):**
```rust
pub async fn on_app_launch_or_login(client: &WorkerClient) -> Result<(), String> {
    // 1. Authenticate via WorkOS S256 PKCE or refresh existing device session (no unauthenticated recover)
    let session = client.refresh_device_session().await?;
    
    // 2. Hydrate Central read endpoint STRICTLY into RAM (UsageDB direct token omitted by default)
    if let Some(ep) = session.central_endpoint {
        set_central_endpoint(CentralEndpoint {
            url: ep.url,
            token: ep.token,
        });
    }

    // 3. Hydrate per-scope encryption keyring in RAM (`account:*`, `org:*`, `project:*`)
    crate::crypto::load_keyring_from_map(&session.scope_keys);

    Ok(())
}
```

---

### Step 5: Debounced Relay Telemetry (`POST /v1/usage`)

Instead of shipping shared `TURSO_USAGE_AUTH_TOKEN` write tokens to clients (`P4-07`), client usage rollups accumulate locally and flush on a **120-second debounce** to the authenticated Relay endpoint `POST /v1/usage` (which writes only the authenticated user's rows, recomputes USD cost server-side from `by_model`, and enforces monotonic/bounded totals per `P5-06`). Direct `UsageDB` pipeline writes remain gated behind `DIRECT_USAGE_PIPELINE_ENABLED = false` in `cloud.rs`.

---

### Step 6: Encrypting Local Client Data at Rest with RAM Keys

For local SQLite databases (where user configurations or private keys must be stored on disk), use AES-256-GCM encrypted columns where the decryption key **also only exists in RAM**.

1. The Worker provides a dynamic 32-byte symmetric key for the user (`scope_keys: {"account:<user_id>": "<base64>"}`).
2. The key is loaded into in-memory `KEYRING` in RAM.
3. Local SQLite writes:
   ```sql
   INSERT INTO userdb (url, token_encrypted) 
   VALUES ('libsql://sct-trading...', 'aQ+EuBmdXsJHnWw9QoXNeJnRO...');
   ```
4. On read, the app queries the local SQLite table, retrieves the AES key from RAM, and decrypts the credential strictly in memory.
5. If the app is closed, disk inspection reveals only encrypted ciphertext.

---

## 4. Verification and Security Auditing

Run these checks on every production release package (`.dmg`, `.app`, `.exe`) before publishing:

### 1. Verify No Auth Tokens Exist in the Binary
```bash
# Check for any JWT header (universal token prefix: {"alg":...} -> eyJhbGci)
strings -a /Applications/YourApp.app/Contents/MacOS/* | grep -E "eyJhbGci"
# Must return exit code 1 (no output)

# Check for raw token length matches
strings -a /Applications/YourApp.app/Contents/MacOS/* | grep -E "eyJ[a-zA-Z0-9_-]{30,}"
# Must return exit code 1 (no output)
```

### 2. Verify Database Hostname is Non-Secret
```bash
strings -a /Applications/YourApp.app/Contents/MacOS/* | grep -E "libsql://"
# Safe output:
# libsql://console-yourcompany.turso.io
# (Public hostname only, no tokens attached)
```

### 3. Verify Database Rejection Without Token
```bash
curl https://console-yourcompany.turso.io/v2/pipeline
# Expected response:
# {"error": "401 Unauthorized: missing or invalid authorization header"}
```

---

## 5. Security Threat Matrix

| Threat Vector | Mitigation in Path C | Result |
| :--- | :--- | :--- |
| **Binary Disassembly (`strings`, Ghidra)** | Zero tokens compiled into binary (`build.rs`). | **Immune** |
| **Disk Forensics / SQLite Inspection** | Database tokens never written to disk. Local configs AES-256-GCM encrypted. | **Immune** |
| **Cross-Process Malware on Client** | OS virtual memory protection & macOS Hardened Runtime block inter-process RAM scraping. | **Protected by OS** |
| **Token Compromise / Cloud Leak** | Rotate token in Cloudflare (`wrangler secret put`). All clients auto-update on next launch without app re-installation. | **Instant Global Revocation** |
| **Traffic Sniffing (MITM)** | All credential exchange and database writes occur strictly over TLS (HTTPS). | **Immune** |
| **Relay Worker DoS / Telemetry Spoofing** | Telemetry batches on 120s debounce to `POST /v1/usage` (low call volume), while server-side pricing recomputation (`P5-06`) & token isolation (`P4-07`) prevent spoofing `UsageDB`. | **Low Worker Cost & Forging Resistant** |

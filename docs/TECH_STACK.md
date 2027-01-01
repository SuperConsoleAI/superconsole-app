# TECH_STACK.md

Every dependency and why it's here. App target: <30MB installed, Mac first (Windows later).

## Desktop shell

| Dep | Why |
|-----|-----|
| Tauri 2 (`tauri`, `tauri-build`) | Rust-native shell, ~10x smaller than Electron. Window config in `tauri.conf.json` uses macOS `titleBarStyle: Overlay`. |
| `tauri-plugin-dialog` | Native folder picker for Add Workspace. |
| `tauri-plugin-opener` | Open verified `https://*` external links (Documentation); local directory reveal uses workspace-scoped `reveal_item_in_workspace`. |
| `tauri-plugin-webview` | Embedded webview management used by the Browser tab (`browser-*` child webviews have **zero** Tauri IPC capabilities and strict CSP). |
| `tauri-plugin-updater` | Auto-update scaffolding. Enforces HTTPS + Minisign `pubkey` in `tauri.conf.json` (needs `TAURI_SIGNING_PRIVATE_KEY` + `createUpdaterArtifacts` at release time). Desktop artifacts remain internal-only until Apple Developer ID signing and notarization are configured. |

## Rust crates (src-tauri/Cargo.toml)

| Crate | Why |
|-------|-----|
| `portable-pty` 0.9 | Real PTY sessions (same approach as VS Code terminal). Core of the app. |
| `rusqlite` 0.32 (`bundled`) | Local SQLite, no system dependency. All persistence (`superconsole.db` with 60 canonical tables). |
| `libsql` 0.9 (`remote`, `tls`, `default-features = false`) | Pure async libSQL client over Hrana protocol for Turso cloud access and multi-device sync. Chunks sync statements into batches of <=200. Disabling local C FFI SQLite features prevents fatal `SQLITE_MISUSE = 21` threading conflicts when running alongside `rusqlite bundled`. |
| `cron` 0.12 + `chrono` 0.4 | Cron parsing + next-run computation (5-field input, seconds prepended). |
| `tokio` 1 (`time`, `sync`, `macros`, `rt-multi-thread`) | Async runtime, tick loops; `sync::Mutex` serializes cloud project creation. |
| `tiny_http` 0.12 | Minimal blocking HTTP server for companion gateway, remote triggers + WorkOS S256 PKCE loopback callback (`Host` + cancel nonce checks on `4666`). Binds `127.0.0.1:4665` by default with opt-in LAN access (`remote_allow_lan` or `SUPERCONSOLE_REMOTE_ALLOW_LAN=1`). All routes except `/health` require auth (`401`); enforces `Host` allowlist (`403`), restricted CORS, expiring per-device SHA-256 hashed tokens, single-use 60s `SSE_TICKETS`, constant-time comparison, and rate limiting. Chosen over axum to keep binary small. |
| `reqwest` 0.12 (`json`, `rustls-tls`, no default features) | Telegram Bot API, WorkOS auth, Turso HTTP fallback, and LLM provider streaming. rustls avoids OpenSSL linkage. |
| `rand` 0.8 | API token generation & cryptographic nonces/keys. |
| `serde` / `serde_json` | IPC + JSON payloads. |
| `ulid` 1 | ULID primary keys for cloud rows (matches Turso schema). |
| `dotenvy` 0.15 | Loads local dev `.env` strictly under `#[cfg(any(debug_assertions, test))]` (release binaries embed zero cloud secrets). |
| `aes-gcm` 0.10 + `hkdf` 0.12 + `sha2` 0.10 + `base64` 0.22 + `zeroize` 1.8 | AES-256-GCM secret encryption with Relay-issued per-scope keys (`account:*`, `org:*`, `project:*` via HKDF `info="{scope}:{scope_id}"`) and per-install `local_env.key` (`0600`) pre-login, zeroized in RAM (`ZeroizeOnDrop`). Cross-language test vectors verified across Rust, Relay, and Web. |
| `toml_edit` 0.22 | Format-preserving TOML manipulation for CLI configurations (e.g., Codex). |
| `tauri-plugin-process` 2 | Process management and exit handling. |

## Companion Gateway Architecture

| Implementation | Purpose |
|----------------|---------|
| `src-tauri/src/remote.rs` (Production) | Native compiled companion gateway on port 4665 (`tiny_http`). Default binds to loopback (`127.0.0.1`) with opt-in LAN access (`0.0.0.0`), strict `Host` allowlist & CORS restriction, SHA-256 expiring per-device token comparison, in-memory rate limiting (120 req/min, 5 failed auths/min), authenticated single-use `POST /api/terminal/ticket` -> `/api/terminal/stream`, `/api/terminal/input`, `/api/chat/stream`, and `/api/remote/close-tab` with zero external runtime dependencies (`<30MB` binary). |
| `src/lib/server-ipc.ts` (Dev-Only) | Vite plugin middleware providing companion gateway endpoints during frontend development (`npm run tauri dev`) for rapid TypeScript HMR and testing. |

## Frontend (package.json)

| Dep | Why |
|-----|-----|
| React 19 + Vite 7 | UI. Vite dev server on fixed port 1420 (Tauri requirement). |
| `@tanstack/react-router` | Type-safe code-based routing with memory history; views are panels, not pages. |
| Tailwind CSS v4 (`@tailwindcss/vite`) | CSS-first config; all tokens in `src/index.css`, no tailwind.config. |
| shadcn/ui (via CLI, `components.json`) | UI primitives on `radix-ui` + `class-variance-authority` + `tailwind-merge` + `clsx`. Regenerate with `npx shadcn add <c> -y -o`. |
| `tw-animate-css` | Animation utilities shadcn v4 components expect (`animate-in` etc.). |
| `@xterm/xterm` + `@xterm/addon-fit` + `@xterm/addon-webgl` + `@xterm/addon-unicode11` | Terminal rendering for PTY sessions in both desktop and mobile companion viewports (WebGL renderer with fallback). |
| `@lobehub/icons` | Complete modern AI provider and model brand icon catalog (Anthropic, OpenAI, Gemini, Meta, Mistral, Grok, Kimi, etc.). |
| `react-markdown` + `remark-gfm` | Markdown rendering in Inbox, MobileChatView, and file editor preview. |
| `@uiw/react-codemirror` | Syntax-highlighted code editor for the FileEditor tab. |
| `lucide-react` | Icon set for UI chrome, mobile accessory keyboards (`^C`, `Tab`, `Esc`), and tab actions. |
| `@ridemountainpig/svgl-react` | Brand SVG logos for the plugin marketplace (`PluginIcon.tsx`). |
| `@fontsource-variable/{archivo,lora,jetbrains-mono}` | Bundled variable fonts (offline app, no Google Fonts CDN). |
| JetBrains Mono Nerd Font (static, `src/assets/fonts/`) | Terminal font, bundled `@font-face` (static, not variable). Provides Nerd Font glyphs for CLI logos. |
| `@tauri-apps/api` + plugin guests (`plugin-dialog`, `plugin-opener`, `plugin-updater`) | IPC + plugin JS bindings. |

## Dev tooling

| File | Purpose |
|------|---------|
| `vite.config.ts` | React + Tailwind plugins, `@` alias → `src/`, Tauri dev-server settings (port 1420, ignore src-tauri). |
| `tsconfig.json` | Strict TS, bundler resolution, `@/*` paths. |
| `components.json` | shadcn CLI config (new-york style, neutral base, lucide). |
| `app-icon.png` | 1024px source icon (generated). `cargo tauri icon app-icon.png` regenerates `src-tauri/icons/`. |

## Version constraints / surprises

- Tauri CLI is installed via cargo (`cargo tauri ...`), not npm — `npx tauri` won't work here.
- shadcn CLI v4: `-b` flag means component base (`radix`), not base color.
- Tailwind v4 syntax throughout (`@theme`, `@custom-variant`); v3 config patterns don't apply.
- `cron` crate requires 6/7-field expressions — handled centrally in `scheduler::next_run`.
- React 19: no `forwardRef` needed in new shadcn components (they use plain props).
- Provider Brand Matching: Never evaluate raw `.includes("pi")` on model or provider strings because `"anthropic".includes("pi") === true`. Use exact token or boundary checks.
- Multi-Window Isolation: Spawning new macOS windows requires debounced event listeners and deterministic window labels (`org-<id>`) to prevent focus loops and machine lockups.
- Release artifacts: `cargo tauri build` → `src-tauri/target/release/bundle/{macos/SuperConsole.app, dmg/SuperConsole_0.0.7_aarch64.dmg}` (`deny.toml` enforces `cargo deny check advisories licenses`).
- Multi-Device Synchronization Constraints: Hybrid Logical Clocks (HLC) guarantee monotonic total event ordering across devices. Batch pushes are debounced to 120s with a 5m max window and hard-capped at 200,000 writes/day to Turso. Statements are chunked to batches of <=200 per Hrana request.

## Cloud + web portal

- Desktop cloud deps are listed above (`libsql`, `ulid`, `aes-gcm`/`hkdf`/`sha2`/`base64`/`zeroize`, `reqwest`). Identity uses WorkOS S256 PKCE via `superconsole-relay` (non-secret metadata in `cloud_identity`, session credentials in `0600` `session.key`, per-scope keys & read-only Central endpoint in RAM only); cloud DB access runs via pure async libSQL (Hrana protocol) or Relay/HTTP endpoints. Usage telemetry batches via authenticated `POST /v1/usage` (`DIRECT_USAGE_PIPELINE_ENABLED = false`). Zero OS Keychain dependency.
- **Multi-Device Sync Engine (`device_sync.rs`, `sync_manifest.rs`)**: Synchronizes local SQLite with Turso across 7 replication modes (M, A, D, K, P, C, L). Scoped environment variables (`env_vars`) synchronize across Account, Org, and Project tiers with dual-sync to local `.env` files. File roots (`.superconsole/{agents,skills,rules,mcp}`) synchronize using SHA-256 manifests.
- Turso schema includes global catalog tables (`plugins`, `connector_catalog`, `mcp_catalog`, `commands_catalog`, `hooks_catalog`, `installed_plugins`) defined in `superconsole-web/src/db/schema.ts`.
- The web portal (`superconsole-web/`) is a separate stack: TanStack Start + React 19 on Cloudflare Workers, Drizzle ORM over `@libsql/client/web`, `@workos-inc/node`, wrangler.

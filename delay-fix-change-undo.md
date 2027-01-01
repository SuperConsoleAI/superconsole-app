# Changes Made After Reporting the 12–15s iOS Boot Delay (2026-11-12)

This document lists every change made on `2026-11-12` **after** the user reported:

- `"Spinning Loader comes with delay 12-15sec — it means there's some problem?"`
- `"still feels slow, no app wait for 12 sec to load"`

---

## 1. Current Status at a Glance

### Kept (Native iOS Launch & Bundle Size Fixes + Minimal Frontend Safeguards)

| File / Path | What Changed | Why Kept |
| --- | --- | --- |
| `src-tauri/gen/apple/project.yml` + regenerated `superconsole.xcodeproj/project.pbxproj` | Set `buildPhase: none` on `Externals` (`xcodegen generate`) | Stopped Xcode from copying the `698 MB` `libapp.a` static library into `SuperConsole.app/libapp.a` resources (`0` `libapp.a in Resources` references; `.app` shrank from `816 MB` to `148 MB`, `.ipa` from `211 MB` to `38 MB`) |
| `src-tauri/gen/apple/Assets.xcassets/LaunchLogo.imageset/` (`Contents.json` + generated PNGs) | Created native `LaunchLogo` image set from the app icon | Gives `LaunchScreen.storyboard` a native centered dark logo instead of a white screen or generic placeholder |
| `src-tauri/gen/apple/LaunchScreen.storyboard` | Updated storyboard to dark `#151515` background with centered `LaunchLogo` (`88x88`) | Eliminates initial launch flash using native iOS launch screen |
| `index.html` | Added inline `<style>` setting `html, body` background `#151515` (`#FFFFFF` when not `.dark`) | Prevents white flash while WKWebView initializes before CSS loads |
| `src/router.tsx` | Added `RootErrorBoundary` around `RootLayout`; gated `EventSource("/api/remote/tab-events")` on `!isTauriRuntime`; kept static (non-pulsing) `appIconUrl` in `AuthGate` | Prevents silent blank screens on React errors, avoids failing SSE requests inside native Tauri, and removes pulsing animation during auth check |
| `src/components/mobile/MobileShell.tsx` | Gated `<JobsDialog>` rendering on `{showJobsDialog && (...)}` | Avoids mounting hidden dialog subtree until opened |
| `src/router.tsx` | Gated `<AddWorkspaceDialog>` rendering on `{addOpen && (...)}` | Avoids mounting hidden dialog subtree until opened |

*(Note: `src/` already contained prior uncommitted changes before this task, including `TaskFormContent.tsx`, `TasksView.tsx`, `JobsDialog.tsx`, `CustomizePage.tsx`, `ConnectorManager.tsx`, `Sidebar.tsx`, `api.ts`, and earlier changes inside `TopBar.tsx` and `router.tsx`.)*

---

## 2. Tried and Reverted (Over-Engineered Code-Splitting & Boot Changes)

These changes were attempted to reduce dev/initial payload size and boot flash, then **reverted** because nested `React.lazy` / `<Suspense>` waterfalls added round-trip complexity in Vite dev mode and risked stalling initial render on iPad:

| File / Path | Temporary Change | Current Status |
| --- | --- | --- |
| `src/main.tsx` | Wrapped startup in `async function mountApp()`, deferred `browser-bridge` via `await import()`, added `showBootFailure()` + global `error`/`unhandledrejection` handlers | **Reverted** to original `HEAD` synchronous startup |
| `index.html` | Added static inline `88x88` `<svg>` inside `<div id="root">` (replacing `#sc-boot-loader` spinner) | **Reverted** back to plain `<div id="root"></div>` (dark/light `<style>` kept) |
| `vite.config.ts` | Replaced/added `build.rollupOptions.output.manualChunks` (`vendor-react`, `vendor-codemirror`, `vendor-brand-icons`, later trimmed to `vendor-react`, `vendor-xterm`, `vendor-markdown`, `vendor-icons`) | **Reverted** to pre-delay `vite.config.ts` |
| `src/components/ProviderIconSet.tsx` (new file) & `src/components/ProviderIcon.tsx` | Split `@lobehub/icons` into lazy `ProviderIconSet.tsx` wrapped in `<Suspense>` | **Deleted** `ProviderIconSet.tsx` and **reverted** `ProviderIcon.tsx` to `HEAD` |
| `src/components/TopBar.tsx` | Converted `FinderIdeDropdown`, 8 dialogs (`JobsDialog`, `AgentsDialog`, `SkillsDialog`, `CommandDialog`, `MemoryDialog`, `WikiDialog`, `ContextDialog`, `GitDialog`), and 9 navbars to `lazyNamed(...)` + `<Suspense>` | **Reverted** back to normal static imports |
| `src/router.tsx` | Converted 22 components (`LoginScreen`, `Sidebar`, `TopBar`, `MobileShell`, route views, editors) to `lazyNamed(...)` + `RouteLoadingFallback` + `<Suspense>` | **Reverted** back to normal static imports (only `RootErrorBoundary`, `!isTauriRuntime` guard, `{addOpen && ...}`, and non-pulsing `AuthGate` icon remain) |
| `src/components/mobile/MobileShell.tsx`, `src/components/mobile/MobileTerminalView.tsx`, `src/lib/cli-models.ts` | Moved `resolveRunnerCli` to `cli-models.ts`; converted `MobileTerminalView`, `MobileTasksView`, `MobileSessionsView`, `MobileChatView`, `MobileFilesView`, `MobileBotsView`, and `JobsDialog` to `lazyNamed(...)` + `<Suspense>` + `terminalMounted` state | **Reverted** (`cli-models.ts` and `MobileTerminalView.tsx` restored to `HEAD`; `MobileShell.tsx` restored to static imports except `{showJobsDialog && ...}`) |

---

## 3. Why `npm run ios:dev` Still Has a ~12–15s Delay (and Why `@lobehub/icons` Shows `17.17 MB` in Dev)

- **`17.17 MB` in dev vs `4.5 MB` / `38 MB` in build:**
  - In **dev mode (`npm run ios:dev`)**, Vite's dependency pre-bundler packages the **entire** `@lobehub/icons` library unminified (with dev helpers / inline source maps) into `node_modules/.vite/deps/@lobehub_icons.js` (`17M` on disk).
  - In **production (`npm run build` / `npm run ios:build`)**, Rollup tree-shakes unused icons, strips source maps, and minifies the code—so the entire frontend JS bundle (`dist/assets/index-CF7wQVmF.js`) is **`4.5M` (`4,731.90 kB`, `1,321.32 kB` gzipped)**, and the full iOS `.ipa` compresses to **`38 MB`**.
- **Why iPad `ios:dev` feels slow while macOS / release builds feel fast:**
  - In `ios:dev`, Tauri mobile enables `PROXY_DEV_SERVER` (`tauri-2.11.2/src/protocol/tauri.rs`), which creates a new `reqwest` client per request and synchronously proxies 240+ unbundled Vite dev files over Wi-Fi from Mac to iPad.
  - A bundled build (`npm run ios:build` / TestFlight) loads directly from local `dist/` assets with no Vite dev server or Wi-Fi proxy.

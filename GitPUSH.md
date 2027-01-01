# SuperConsole — Git Push & Release Playbook (`GitPUSH.md`)

This guide provides fast, foolproof instructions for committing changes, bumping app versions, and pushing releases to GitHub, Apple TestFlight, and Google Play.

---

## ⚡ Fast Cheat-Sheet

### 1. Everyday Fast Push (Snapshots & Quick Fixes)
For normal feature development, bug fixes, and daily work without bumping the release version:

```bash
# Check status
git status

# Stage, commit, and push
git add .
git commit -m "feat(settings): add preset assistant filtering"
git push origin main
```

---

### 2. Automated Release & Version Bump (One Command)
SuperConsole includes an automated release runner [`scripts/release.js`](scripts/release.js). It automatically updates all 9 version files across the Node, Rust, Android, and iOS stacks, verifies compilation, commits, tags, and pushes in a single step:

```bash
# Bump to 0.0.7 (versionCode / bundleVersion 7), run cargo check & npm run build, commit, tag, and push:
npm run release 0.0.7 7 --push
```

#### Other Handy Modes:
```bash
# Update all version files and run verification (without auto-pushing):
npm run release 0.0.7 7

# Quick dry-run bump (skipping long compilation steps):
npm run release 0.0.7 7 --skip-build
```

---

### 3. Manual Tagged Release Push
If you prefer running Git commands manually:

```bash
# 1. Update version across files (or run: npm run release 0.0.7 7 --skip-build)
# 2. Verify everything compiles cleanly:
cargo check --manifest-path src-tauri/Cargo.toml
npm run build

# 3. Stage and commit:
git add .
git commit -m "release: v0.0.7 (versionCode 7)"

# 4. Create tag:
git tag v0.0.7

# 5. Push both branch and tag to origin:
git push origin main
git push origin v0.0.7
```

> [!IMPORTANT]
> **Always push the tag (`git push origin v0.0.7`)!**  
> GitHub Actions release automation in [`.github/workflows/release.yml`](.github/workflows/release.yml) is triggered when a `v*` tag is pushed (or manually via `workflow_dispatch`).

---

## 📋 Synchronized Version Files Checklist

Whenever bumping versions (e.g. from `0.0.6` to `0.0.7`), the following 9 files are synchronized automatically:

| # | Target Stack | File Path | Field / Variable | Value Format |
|---|--------------|-----------|------------------|--------------|
| **1** | Web / Node | [`package.json`](package.json) | `"version"` | `"0.0.7"` |
| **2** | Web / Lock | [`package-lock.json`](package-lock.json) | `"version"` (root & `packages[""]`) | `"0.0.7"` |
| **3** | Tauri Core | [`src-tauri/Cargo.toml`](src-tauri/Cargo.toml) | `version` | `"0.0.7"` |
| **4** | Cargo Lock | [`src-tauri/Cargo.lock`](src-tauri/Cargo.lock) | `[[package]] name = "superconsole"` | Updated via `cargo check` |
| **5** | Tauri Manifest | [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) | `"version"` | `"0.0.7"` |
| **6** | Android Gradle | [`src-tauri/gen/android/app/build.gradle.kts`](src-tauri/gen/android/app/build.gradle.kts) | `versionCode` & `versionName` | `versionCode = ... 7`, `versionName = "0.0.7"` |
| **7** | iOS Tauri Config | [`src-tauri/tauri.ios.conf.json`](src-tauri/tauri.ios.conf.json) | `"bundleVersion"` | `"7"` |
| **8** | XcodeGen | [`src-tauri/gen/apple/project.yml`](src-tauri/gen/apple/project.yml) | `CFBundleShortVersionString` & `CFBundleVersion` | `0.0.7` / `"7"` |
| **9** | iOS Info.plist | [`src-tauri/gen/apple/superconsole_iOS/Info.plist`](src-tauri/gen/apple/superconsole_iOS/Info.plist) | `CFBundleShortVersionString` & `CFBundleVersion` | `0.0.7` / `7` |

---

## 📱 Mobile Store Specifics

### Android Google Play (`versionCode`)
- **`versionCode` must always increase** (e.g. `6` → `7` → `8`). Google Play immediately rejects duplicate or lower build numbers.
- **Target SDK**: Kept at `targetSdk = 36` and `compileSdk = 36` per Google Play developer requirements.

### iOS App Store & TestFlight (`CFBundleVersion`)
- **`CFBundleVersion` (`bundleVersion`) must always increase** (e.g. `6` → `7` → `8`). Apple App Store Connect rejects duplicate build numbers for the same marketing version.
- **Bundle Identifier**: `com.superconsole.app`
- **Development Team**: `2C77ZB7Z5U` (Kaushal Kumar)
- **CI Secrets**: Required in GitHub Secrets (`IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISION_PROFILE_BASE64`, `APPLE_ID`, `APPLE_PASSWORD`).

---

## 🚀 Triggering Targeted CI Builds Manually

If you only want to build, retry, or publish a specific target on GitHub Actions without running the entire matrix, navigate to **Actions** → **Release** → **Run workflow**:
- **Target job to run**: Choose `mac-only`, `desktop-only`, `ios-only`, `android-only`, `publish-only`, or `all`.
- **Release tag**: Specify e.g. `v0.0.9` (defaults to the version in `src-tauri/Cargo.toml`).

Or via `gh` CLI:
```bash
gh workflow run release.yml -f target_job=mac-only -f tag_name=v0.0.9
gh workflow run release.yml -f target_job=publish-only -f tag_name=v0.0.9
```


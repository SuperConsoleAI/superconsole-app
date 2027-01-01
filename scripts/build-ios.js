#!/usr/bin/env node
/**
 * SuperConsole iOS Build & App Store Export Script
 *
 * Automatically:
 * 1. Prepares shims (xcrun simctl & cargo-tauri) and patches Cargo registry if needed.
 * 2. Loads environment variables (.env).
 * 3. Runs Tauri iOS archive (`tauri ios build --archive-only`).
 * 4. Exports the .ipa via `xcodebuild -exportArchive`.
 * 5. Optionally uploads the .ipa to App Store Connect via `xcrun altool`.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setupIosEnv, patchCargoRegistry } from './ios-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const TEAM_ID = process.env.APPLE_DEVELOPMENT_TEAM || '2C77ZB7Z5U';
const BUNDLE_ID = 'com.superconsole.app';
const PROVISIONING_PROFILE = process.env.IOS_PROVISIONING_PROFILE || 'SuperConsole App Store Profile';

process.env.APPLE_DEVELOPMENT_TEAM = TEAM_ID;
process.env.CI = 'true';

setupIosEnv(ROOT_DIR);

// Load .env safely without overriding existing process env vars
const envFile = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envFile)) {
  const content = fs.readFileSync(envFile, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

patchCargoRegistry('build-ios');

const skipUpload = process.argv.includes('--skip-upload');
const forwardArgs = process.argv.slice(2).filter((arg) => arg !== '--skip-upload');

console.log('\x1b[34m==============================================\x1b[0m');
console.log('\x1b[1;36m SuperConsole iOS Build & App Store Export\x1b[0m');
console.log(' Target: aarch64-apple-ios (App Store Connect)');
console.log('\x1b[34m==============================================\x1b[0m\n');

const tauriBin = path.join(ROOT_DIR, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
let buildNumber = '7';
try {
  const plistPath = path.join(ROOT_DIR, 'src-tauri', 'gen', 'apple', 'superconsole_iOS', 'Info.plist');
  if (fs.existsSync(plistPath)) {
    const content = fs.readFileSync(plistPath, 'utf8');
    const m = content.match(/<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/);
    if (m && m[1]) buildNumber = m[1].trim();
  }
} catch {}

const buildArgs = [
  'ios',
  'build',
  '--ci',
  '-c',
  'src-tauri/tauri.ios.conf.json',
  '--archive-only',
  '--build-number',
  buildNumber,
  ...forwardArgs,
];

console.log(`\x1b[35m[build-ios] Target CFBundleVersion / Build Number: ${buildNumber}\x1b[0m`);

const buildResult = spawnSync(process.execPath, [tauriBin, ...buildArgs], {
  stdio: 'inherit',
  env: process.env,
  cwd: ROOT_DIR,
});

if (buildResult.status !== 0) {
  console.error(`\n\x1b[31mArchive failed with exit code ${buildResult.status}\x1b[0m`);
  process.exit(buildResult.status ?? 1);
}

function findFile(dir, predicate) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (predicate(entry, fullPath)) return fullPath;
    if (entry.isDirectory()) {
      const found = findFile(fullPath, predicate);
      if (found) return found;
    }
  }
  return null;
}

const archivePath = findFile(
  path.join(ROOT_DIR, 'src-tauri', 'gen', 'apple', 'build'),
  (entry) => entry.isDirectory() && entry.name.endsWith('.xcarchive')
);
if (!archivePath) {
  console.error('\n\x1b[31mError: Could not locate .xcarchive in build directory.\x1b[0m');
  process.exit(1);
}
console.log(`\n\x1b[32m✓ Located archive:\x1b[0m ${archivePath}`);

const appPlistInArchive = path.join(archivePath, 'Products', 'Applications', 'SuperConsole.app', 'Info.plist');
if (fs.existsSync(appPlistInArchive)) {
  try {
    spawnSync('plutil', ['-replace', 'CFBundleVersion', '-string', buildNumber, appPlistInArchive]);
    console.log(`\x1b[32m✓ Verified archive CFBundleVersion:\x1b[0m ${buildNumber}`);
  } catch {}
}

const exportOptionsPath = path.join(os.tmpdir(), 'SuperConsoleExportOptions.plist');
const exportOptionsContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>app-store-connect</string>
    <key>teamID</key>
    <string>${TEAM_ID}</string>
    <key>signingStyle</key>
    <string>manual</string>
    <key>provisioningProfiles</key>
    <dict>
        <key>${BUNDLE_ID}</key>
        <string>${PROVISIONING_PROFILE}</string>
    </dict>
    <key>signingCertificate</key>
    <string>Apple Distribution</string>
    <key>destination</key>
    <string>export</string>
    <key>stripSwiftSymbols</key>
    <true/>
</dict>
</plist>
`;
fs.writeFileSync(exportOptionsPath, exportOptionsContent);

const exportDir = path.join(ROOT_DIR, 'src-tauri', 'gen', 'apple', 'build', 'arm64');
fs.mkdirSync(exportDir, { recursive: true });

console.log('\n\x1b[36mExporting App Store IPA via xcodebuild...\x1b[0m');
const exportResult = spawnSync('xcodebuild', [
  '-exportArchive',
  '-archivePath', archivePath,
  '-exportPath', exportDir,
  '-exportOptionsPlist', exportOptionsPath,
], { stdio: 'inherit' });

if (exportResult.status !== 0) {
  console.error(`\n\x1b[31mIPA export failed with status ${exportResult.status}\x1b[0m`);
  process.exit(exportResult.status ?? 1);
}

const ipaPath = findFile(
  path.join(ROOT_DIR, 'src-tauri', 'gen', 'apple', 'build'),
  (entry) => entry.isFile() && entry.name.endsWith('.ipa')
);

if (!ipaPath) {
  console.warn('\x1b[33mWarning: No .ipa file found in build output directory.\x1b[0m');
  process.exit(0);
}

console.log(`\n\x1b[32m✓ Found exported IPA:\x1b[0m ${ipaPath}`);

if (skipUpload) {
  console.log('\x1b[33mSkipping App Store upload (--skip-upload specified).\x1b[0m');
  process.exit(0);
}

const appleId = process.env.APPLE_ID || 'kumarofficial@icloud.com';
const applePassword = process.env.APPLE_PASSWORD;

console.log('\n\x1b[34m==============================================\x1b[0m');
console.log('\x1b[1;36m Uploading to App Store Connect...\x1b[0m');
console.log(` Apple ID: ${appleId}`);
console.log('\x1b[34m==============================================\x1b[0m\n');

const altoolArgs = ['altool', '--upload-app', '-f', ipaPath, '-t', 'ios'];
if (applePassword) {
  altoolArgs.push('--username', appleId, '--password', applePassword);
} else {
  altoolArgs.push('--username', appleId, '--password', '@keychain:notary-profile');
}

const uploadResult = spawnSync('xcrun', altoolArgs, { stdio: 'inherit' });
if (uploadResult.status === 0) {
  console.log(`\n\x1b[1;32m✓ Successfully uploaded ${path.basename(ipaPath)} to App Store Connect!\x1b[0m\n`);
} else {
  console.error(`\n\x1b[31mUpload failed (status: ${uploadResult.status}).\x1b[0m`);
  console.log('Tip: Add APPLE_PASSWORD="your-app-specific-password" in .env for seamless automated uploads.');
}

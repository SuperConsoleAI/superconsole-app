#!/usr/bin/env node
/**
 * SuperConsole iOS Dev Script
 *
 * Automatically:
 * 1. Prepares the simctl and cargo-tauri shims.
 * 2. Patches swift-rs / tao in Cargo registry for Xcode 16+/27 interop if needed.
 * 3. Launches `tauri ios dev` with all flags and arguments.
 */

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setupIosEnv, patchCargoRegistry } from './ios-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

setupIosEnv(ROOT_DIR);
patchCargoRegistry('dev-ios');

const tauriBin = path.join(ROOT_DIR, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
const devArgs = [
  'ios',
  'dev',
  '-c',
  'src-tauri/tauri.ios.conf.json',
  ...process.argv.slice(2),
];

const result = spawnSync(process.execPath, [tauriBin, ...devArgs], {
  stdio: 'inherit',
  env: process.env,
  cwd: ROOT_DIR,
});

process.exit(result.status ?? 0);

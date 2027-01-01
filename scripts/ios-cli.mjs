#!/usr/bin/env node
/**
 * SuperConsole iOS CLI Runner
 *
 * Wraps `tauri ios <subcommand>` with the simctl/cargo-tauri shims and Cargo registry patches.
 */

import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setupIosEnv, patchCargoRegistry } from './ios-helpers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const subcommand = process.argv[2] || 'dev';
setupIosEnv(ROOT_DIR);
patchCargoRegistry(`ios-${subcommand}`);

const tauriBin = path.join(ROOT_DIR, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
const args = [
  'ios',
  subcommand,
  '-c',
  'src-tauri/tauri.ios.conf.json',
  ...process.argv.slice(3),
];

const result = spawnSync(process.execPath, [tauriBin, ...args], {
  stdio: 'inherit',
  env: process.env,
  cwd: ROOT_DIR,
});

process.exit(result.status ?? 0);


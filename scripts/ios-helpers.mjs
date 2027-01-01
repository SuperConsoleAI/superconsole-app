import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/**
 * Configures PATH with ~/.cargo/bin, sets IPHONEOS_DEPLOYMENT_TARGET=15.0,
 * and creates temporary xcrun (simctl) & cargo-tauri shims to avoid
 * Xcode simulator runtime download prompts and Xcode PATH issues.
 */
export function setupIosEnv(rootDir) {
  const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
  if (!process.env.PATH || !process.env.PATH.includes(cargoBin)) {
    process.env.PATH = `${cargoBin}${path.delimiter}${process.env.PATH || ''}`;
  }
  process.env.IPHONEOS_DEPLOYMENT_TARGET = '15.0';

  const shimDir = path.join(os.tmpdir(), 'superconsole-shims');
  try {
    fs.mkdirSync(shimDir, { recursive: true });
    const xcrunShim = path.join(shimDir, 'xcrun');
    const shimContent = `#!/bin/sh
if [ "$1" = "simctl" ] && [ "$2" = "list" ] && [ "$3" = "runtimes" ] && [ "$4" = "--json" ]; then
  cat << 'EOF'
{
  "runtimes": [
    {
      "buildversion": "22C150",
      "bundlePath": "/Library/Developer/CoreSimulator/Profiles/Runtimes/iOS 18.2.simruntime",
      "identifier": "com.apple.CoreSimulator.SimRuntime.iOS-18-2",
      "isAvailable": true,
      "name": "iOS 18.2",
      "platform": "iOS",
      "runtimeRoot": "/Library/Developer/CoreSimulator/Profiles/Runtimes/iOS 18.2.simruntime/Contents/Resources/RuntimeRoot",
      "version": "18.2"
    }
  ]
}
EOF
  exit 0
fi
exec /usr/bin/xcrun "$@"
`;
    fs.writeFileSync(xcrunShim, shimContent, { mode: 0o755 });
    process.env.PATH = `${shimDir}${path.delimiter}${process.env.PATH || ''}`;

    const tauriJs = path.join(rootDir, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
    const cargoTauriShim = `#!/bin/sh
if [ "$1" = "tauri" ]; then
  shift
fi
if [ -f "${tauriJs}" ]; then
  exec node "${tauriJs}" "$@"
fi
exec npx @tauri-apps/cli "$@"
`;
    fs.mkdirSync(cargoBin, { recursive: true });
    fs.writeFileSync(path.join(cargoBin, 'cargo-tauri'), cargoTauriShim, { mode: 0o755 });
    fs.writeFileSync(path.join(shimDir, 'cargo-tauri'), cargoTauriShim, { mode: 0o755 });
  } catch {}
}

/**
 * Patches swift-rs symbol globalization and tao scene memory management
 * in Cargo's registry cache when needed for Xcode 16+/27 interop.
 */
export function patchCargoRegistry(tag = 'ios') {
  const cargoHome = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');
  const registrySrc = path.join(cargoHome, 'registry', 'src');
  if (!fs.existsSync(registrySrc)) return;

  function search(dir) {
    try {
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name);
        if (item.isDirectory()) {
          search(full);
        } else if (item.isFile() && item.name === 'build.rs' && full.includes('swift-rs')) {
          let content = fs.readFileSync(full, 'utf8');
          if (content.includes('in_own_member = norm(module) == pkg;') && !content.includes('swiftrs')) {
            content = content.replace(
              'in_own_member = norm(module) == pkg;',
              'in_own_member = norm(module) == pkg || norm(module) == "swiftrs";'
            );
            fs.writeFileSync(full, content, 'utf8');
            console.log(`[${tag}] Patched swift-rs symbol globalization in ${full}`);
          }
        } else if (item.isFile() && item.name === 'view.rs' && full.includes('tao') && full.includes('ios')) {
          let content = fs.readFileSync(full, 'utf8');
          if (content.includes('Retained::as_ptr(&config) as _')) {
            content = content.replace(
              'Retained::as_ptr(&config) as _',
              'Retained::autorelease_return(config) as _'
            );
            fs.writeFileSync(full, content, 'utf8');
            console.log(`[${tag}] Patched tao iOS scene configuration memory leak in ${full}`);
          }
        }
      }
    } catch {}
  }

  search(registrySrc);
}


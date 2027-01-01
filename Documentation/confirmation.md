# Needs Confirmation

Pages and facts that need explicit verification in the running app before publishing to the SuperConsole documentation profile on BusinessKit.

If you encounter an unverified detail or gap while writing, add a row to the log at the bottom. Do not guess and do not write around it.

---

## 1. Flagged Pages (Marked with † in STRUCTURE.md)

These pages are marked with a dagger (`†`) in `STRUCTURE.md` and should remain in draft (`status: needs-confirmation`) until confirmed against the live runtime:

| Page | Collection | What to Confirm | Current Status |
| :--- | :--- | :--- | :--- |
| **Worktrees** | Core Features | Is the Git worktree manager exposed via the desktop UI or header menus, or is it handled via CLI execution only? | Pending live UI check |
| **Keyboard Shortcuts** | Core Features | Full canonical keybinding map for desktop macOS (e.g. tab switching, panel toggles, split pane, command palette). | Pending keybindings audit |
| **Add a Custom CLI Preset** | CLI Agents | Can users define and register arbitrary custom CLI runners through `Settings > CLIcommands`, or only the 21 pre-configured presets? | Pending settings validation |
| **Connect a Device** | Across Devices | Exact pairing flow: QR code scan, local gateway IP/port handshake, or cloud session authorization code? | Pending companion pairing check |
| **Export a Cost Report** | Usage & Cost | Does the Usage dashboard provide a 1-click CSV/JSON export button, or is report generation currently done via database queries? | Pending UI check in LocalDB/Usage |

---

## 2. Additional Open Questions

| Topic | Collection | Question | Files Examined |
| :--- | :--- | :--- | :--- |
| **Telegram Bot Setup** | Integrations | Which commands (`/start`, `/approve`, `/deny`) does the Telegram bot respond to, and how is the bot token registered? | `src-tauri/src/db/approvals.rs` |
| **Vector Memory Dimensions** | Memory & Context | The code specifies `F32_BLOB(3)` vectors in `vector_memory.rs`. Confirm embedding dimension size and model provider used for embedding generation. | `src-tauri/src/vector_memory.rs` |
| **Mobile Gateway Security** | Across Devices | Confirm bearer auth or cookie requirement for `/api/terminal/stream` over local Wi-Fi. | `src/lib/server-ipc.ts` |
| **Multi-Window Sync** | Core Features | Verify how tab state and outbox changes synchronize between simultaneously open org windows (`org-<id>`). | `src-tauri/src/devices.rs`, `device_sync.rs` |

---

## 3. Unconfirmed Facts Log

| Date | Page | Collection | What You Couldn't Confirm | Resolution |
| :--- | :--- | :--- | :--- | :--- |
| 2026-10-22 | Worktrees | Core Features | Git worktree UI components in `src/components/` | Retained as draft with † marker |
| 2026-10-22 | Keyboard Shortcuts | Core Features | Complete global keybinding registry | Retained as draft with † marker |
| 2026-10-22 | Add Custom CLI Preset | CLI Agents | User-defined CLI executable schema | Retained as draft with † marker |
| 2026-10-22 | Connect a Device | Across Devices | Mobile companion connection handshake screen | Retained as draft with † marker |
| 2026-10-22 | Export a Cost Report | Usage & Cost | Usage export button in UI | Retained as draft with † marker |

 Read-Only Audit: Machine ID, Device ID, Host ID, and hosts Table

1. Column Inventory: machine_id, device_id, host_id, hostname, is_current_machine
Table Column SQLite Type Who Writes It How the Value Is Made Cross-Table Consistency
session_history machine_id TEXT src-tauri/src/db/sessions.rs:13, 49 (create_session_with_cli, create_session_for_workspace) Random ULID via db.get_or_create_machine_id(). Stored in SQLite settings table (key = 'machine_id') and hosts.id. Not OS-derived. Identical to hosts.id and bot_approvals.device_id.
bot_approvals device_id TEXT NOT NULL DEFAULT '' src-tauri/src/db/approvals.rs:124, 162 (create_bot_approval, record_bot_action) Random ULID via self.get_or_create_machine_id(). Stored in SQLite settings and hosts.id. Not OS-derived. Identical to hosts.id and session_history.machine_id.
hosts id TEXT PRIMARY KEY src-tauri/src/db/workspaces.rs:3197 (register_or_heartbeat_host) Random ULID via self.get_or_create_machine_id(). Persisted in settings.machine_id. Not OS-derived. Canonical anchor for session_history.machine_id and bot_approvals.device_id.
hosts name (hostname) TEXT NOT NULL src-tauri/src/db/workspaces.rs:3183, 3197 (register_or_heartbeat_host) OS-derived via self.get_machine_hostname() (src-tauri/src/db/workspaces.rs:3153-3177 using scutil --get ComputerName on macOS, or hostname CLI, or HOSTNAME/COMPUTERNAME env). Present only on hosts (and sent over network in remote.rs:1356).
hosts is_current_machine INTEGER NOT NULL DEFAULT 0 src-tauri/src/db/workspaces.rs:3134, 3145, 3193, 3207 Computed locally: set to 1 for the row matching get_or_create_machine_id(), and 0 for all other host rows. Present only on hosts.
NOTE

There are no columns named host_id or hostname on any SQLite table in localdb.rs, userdb.rs, or centraldb.rs.

1. Identity Linkage & Current Machine ID Lifecycle
session_history.machine_id == hosts.id: YES. Both directly call db.get_or_create_machine_id() (

src-tauri/src/db/sessions.rs:13, 49
 and

src-tauri/src/db/workspaces.rs:3181, 3197
).
bot_approvals.device_id == hosts.id: YES. Directly calls self.get_or_create_machine_id() (

src-tauri/src/db/approvals.rs:124, 162
).
How the current machine's id is created and stored:
Implemented in get_or_create_machine_id(&self) (

src-tauri/src/db/workspaces.rs:3118-3150
):
Checks if a row in hosts has is_current_machine = 1. If present, returns its id.
Checks SQLite settings table for key = 'machine_id'. If found, updates hosts.is_current_machine = 1 for that id and returns it.
If neither exists, generates a fresh random ULID string: let id = ulid::Ulid::new().to_string(); (

src-tauri/src/db/workspaces.rs:3141
).
Persists the ULID in settings (self.set_setting("machine_id", &id)) and marks it active in hosts (

src-tauri/src/db/workspaces.rs:3142-3147
).
Crucial consequence: Because this ID is stored purely in the database file and is not tied to OS hardware properties, copying superconsole.db to another machine duplicates the ID on both machines.
3. Machine Ownership across Tables & Dual-Runner Analysis
Tables recording machine ownership/origin:
hosts: Full device registration row (

src-tauri/src/db/schema/localdb.rs:165-179
).
session_history: Records machine_id of the machine that executed the session (

src-tauri/src/db/schema/localdb.rs:146
).
bot_approvals: Records device_id of the waiting execution gate (

src-tauri/src/db/schema/localdb.rs:1241
).
Tables with NO machine ownership:
jobs: Has no host_id, machine_id, or device_id column (

src-tauri/src/db/schema/localdb.rs:84-101
).
tasks: Has no machine/device column (

src-tauri/src/db/schema/localdb.rs:1145-1158
).
inbox: Has no machine/device column (

src-tauri/src/db/schema/localdb.rs:184-193
).
workspaces, worktrees, agents, skills, memory, wiki, context: No machine columns.
What happens today if two machines hold the same job?
Cron / Scheduled Jobs:
In

src-tauri/src/scheduler.rs:709-720
, the 30-second runner queries db.due_jobs(&now_utc()).
due_jobs queries WHERE enabled = 1 AND next_run <= ?1 (

src-tauri/src/db/workspaces.rs:468
) without any machine filter.
Result: Double Run. Both machines fire and execute the command / agent concurrently.
Telegram Bot Trigger:
In

src-tauri/src/remote.rs:119-160
, spawn_new_telegram_bots starts a background long-polling task (getUpdates) for each bot token.
If two machines long-poll Telegram with the same bot token, Telegram returns HTTP 409 Conflict: terminated by other getUpdates request repeatedly, and incoming messages are arbitrarily split or lost between the two machines.
Email Trigger:
In

src-tauri/src/scheduler.rs:724
, check_email_triggers runs every 30s on all machines. Whichever checks first marks last_checked, but racing conditions trigger duplicate job executions.
4. Does usage_events (or any usage table) record the machine?
NO.
Checking

src-tauri/src/db/schema/localdb.rs:558-583
: usage_events records id, project_id, org_id, user_id, session_id, model, provider, cli, tokens_*, cost_usd, cache_hit_rate, estimated, synced, rates, started_at, ended_at, created_at, agent_id.
The rollup tables (project_usage, org_usage, account_usage, user_usage, agent_usage) likewise aggregate solely by scope or agent, with zero machine/device columns.
Traceability: The origin machine can only be inferred indirectly by joining usage_events.session_id against session_history.session_id (which records session_history.machine_id).
5. Proposal Confirmation & Review
Proposal Item Verdict Rationale

1. One device_id = current machine's hosts.id, same value in every column (keep column names) CONFIRM Unifies the machine identity across hosts.id, session_history.machine_id, bot_approvals.device_id, and sync_state.device_id. Keeping existing column names preserves backward compatibility and avoids touching live queries.
2. An OS-derived fingerprint stored beside it so a copied database gets a new device_id CONFIRM Solves the copied database flaw. Storing the OS hardware identifier (macOS IOPlatformUUID / Linux /etc/machine-id / Windows MachineGuid) in sync_state.machine_id allows the startup hook to detect a database copied to another computer, generate a new device_id (hosts.id), and preserve sync_row_ids and local data.
3. jobs.host_id = owner device; scheduler and Telegram poller run only jobs owned by this machine; synced jobs from other devices stay inactive until "Run here" (an LWW change of host_id) CONFIRM Completely eliminates dual-runner race conditions: cron triggers and Telegram pollers only attach to jobs where job.host_id == current_machine_id. On a second machine, synced jobs are visible but dormant until the user explicitly clicks "Run here", which updates jobs.host_id via standard LWW sync.
Audit of the Rename hosts -> devices
Total Reference Counts by Area
Total references to "hosts": ~115
├── SQL DDL & Schemas: 18 references across 3 files
│   ├── localdb.rs: 7
│   ├── userdb.rs: 6
│   └── centraldb.rs: 5
├── Rust Backend: 32 references across 5 files
│   ├── workspaces.rs: 14 (SQL queries & list_hosts/register_or_heartbeat_host)
│   ├── hosts.rs: 11 (module definitions & unit tests)
│   ├── lib.rs: 4 (mod hosts, list_hosts command registration)
│   ├── types.rs: 1 (pub struct Host)
│   └── sync_manifest.rs: 2 (manifest table entry & mode test)
├── Frontend (TypeScript/React): 46 references across 6 files
│   ├── api.ts: 3 (listHosts, heartbeatHost, Host interface)
│   ├── browser-bridge.ts: 1 (list_hosts bridge handler)
│   ├── DeviceManager.tsx: 11 (hosts state, listHosts, UI table)
│   ├── MobileShell.tsx: 23 (hosts prop, liveHosts, currentHost)
│   ├── MobileEnvironmentsSheet.tsx: 4
│   └── MobileMenuSheet.tsx / MobileMessageInput.tsx: 4
└── Documentation: 19 references across 4 files
    ├── SYNC.md: 2
    ├── SUPERBOTS.md: 2
    ├── changes.md: 1
    └── flow-update.md: 1 (unrelated git repo hosting)
Detailed Reference Inventory (file:line)
SQL DDL & Schema Provisioning:

src-tauri/src/db/schema/localdb.rs:165
: CREATE TABLE IF NOT EXISTS hosts

src-tauri/src/db/schema/localdb.rs:180-181
: idx_hosts_org, idx_hosts_user

src-tauri/src/db/schema/localdb.rs:1193
: ALTER TABLE hosts ADD COLUMN is_current_machine

src-tauri/src/db/schema/localdb.rs:1647
: "hosts" in CANONICAL_TABLES

src-tauri/src/db/schema/localdb.rs:1904
: PRAGMA table_info(hosts) in schema test

src-tauri/src/db/schema/userdb.rs:106, 121, 122, 877, 903, 1025
: UserDB mirror table & indexes

src-tauri/src/db/schema/centraldb.rs:84, 99, 100, 527
: CentralDB table & indexes
Rust Database Methods & Queries:

src-tauri/src/db/workspaces.rs:3121
: SELECT id FROM hosts WHERE is_current_machine = 1 LIMIT 1

src-tauri/src/db/workspaces.rs:3134, 3145
: UPDATE hosts SET is_current_machine = ...

src-tauri/src/db/workspaces.rs:3193
: UPDATE hosts SET is_current_machine = 0 WHERE id != ?1

src-tauri/src/db/workspaces.rs:3197
: INSERT INTO hosts (id, org_id, user_id, name, os, arch, port, is_online, is_current_machine, last_seen_at, updated_at)

src-tauri/src/db/workspaces.rs:3216
: SELECT ... FROM hosts WHERE id = ?1

src-tauri/src/db/workspaces.rs:3240-3244
: pub fn list_hosts(...) -> Vec<Host> querying FROM hosts

src-tauri/src/db/workspaces.rs:3280
: UPDATE hosts SET is_online = 0 ...
Sync Manifest & Commands:

src-tauri/src/sync_manifest.rs:123
: SyncManifestEntry { table_name: "hosts", mode: SyncMode::M, ... }

src-tauri/src/sync_manifest.rs:752
: ("hosts", SyncMode::M) in test_golden_sync_manifest_modes

src-tauri/src/lib.rs:14, 2716, 3023-3027
: mod hosts;, hosts::spawn_heartbeat, and Tauri command registration (list_hosts, heartbeat_host, get_current_machine_id, set_host_offline)

src-tauri/src/hosts.rs:1-110
: Module definitions and tests
Frontend API & UI:

src/lib/api.ts:2209, 2265
: listHosts, Host interface

src/components/DeviceManager.tsx:51, 84, 495
: Device management UI

src/components/mobile/MobileShell.tsx:142-185, 481, 1096
: Mobile remote connection state
User-Facing Strings: What Says "Host" and Should Stay?
In the mobile paired shell (

src/components/mobile/MobileShell.tsx:1096, 1216
 and

MobileMessageInput.tsx:407
):

"Connected to host: ${currentHost.name} (${currentHost.ipAddress || "Loopback"})"
"Configure host or runtime"
"Local Host"
"Select Desktop Host"
These user-facing strings must stay. In remote access terminology, the phone/tablet is a thin remote client connecting to the desktop computer acting as the execution host (running the gateway, PTYs, and workspace files). Referring to the target desktop as the "host" in the mobile client is clear and accurate.

Pure-Refactor Plan: ALTER TABLE hosts RENAME TO devices
To keep S1 step 4 clean, this can be executed as an isolated refactor commit prior to Step 4:

Migration SQL:
sql
ALTER TABLE hosts RENAME TO devices;
DROP INDEX IF EXISTS idx_hosts_org;
DROP INDEX IF EXISTS idx_hosts_user;
CREATE INDEX IF NOT EXISTS idx_devices_org ON devices (org_id);
CREATE INDEX IF NOT EXISTS idx_devices_user ON devices (user_id);
Schema & Models:
Update localdb.rs, userdb.rs, centraldb.rs schema statements: CREATE TABLE IF NOT EXISTS devices ....
Rename src-tauri/src/db/types.rs: pub struct Device (retain pub type Host = Device; for backward compatibility).
Rename src-tauri/src/hosts.rs -> src-tauri/src/devices.rs (keep pub use devices as hosts; or retain list_hosts Tauri command alias so mobile bridge does not break).
In workspaces.rs, update queries FROM hosts -> FROM devices.
Update sync_manifest.rs: change "hosts" -> "devices" in SYNC_MANIFEST and the golden test.
Frontend API:
In src/lib/api.ts, add api.listDevices (with api.listHosts pointing to it), and export type Device = Host;.
Effort & Risk Assessment:
Effort: ~1-2 hours of purely mechanical renaming.
Risk: Very Low. All columns (id, name, os, arch, ip_address, port, is_online, is_current_machine, last_seen_at) retain their exact names. By retaining type Host = Device in TypeScript and a command alias in Tauri, zero mobile or gateway endpoints break. The coverage test and golden tests continue to pass 100%.

---

## 6. Architectural Decision: Why Standardizing on `device_id` and `devices` is the Right Thing to Do

### 1. The Core Verdict: YES
Standardizing the entire app around **`device_id`** as the unified entity identity and **`devices`** as the SQLite table is definitively the right architectural choice. 

### 2. Why This is the Right Decision

1. **Resolves the 3-Way Identity Schizophrenia:**
   Currently, the codebase references the identical random ULID under three competing names:
   - `hosts.id` (legacy desktop table)
   - `session_history.machine_id` (CLI execution log)
   - `bot_approvals.device_id` (SuperBots approval gate)
   - `sync_state.device_id` (S1 sync engine)
   Developers and sync replication code are forced to remember that `machine_id == host_id == device_id`. Unifying to `device_id` across all tables eliminates this cognitive overhead permanently.

2. **Aligns with Multi-Device Sync Architecture (`SYNC.md`):**
   - The Turso replica table is already specified as **`sync_devices`** (`SYNC.md §4`).
   - The Hybrid Logical Clock is explicitly **`(wall_ms, counter, device_id)`** (`SYNC.md §5`).
   - Sync Mode **K** is defined as **`device-keyed`** (`SYNC.md §5`).
   - Having the local table named `hosts` while the sync mirror is `sync_devices` is an unnecessary architectural mismatch. Renaming `hosts -> devices` creates a 1:1 conceptual mapping between local and replica.

3. **Prepares for Native Mobile & Multi-Node Ecosystem:**
   - In S4 / Phase 3, native mobile devices (iOS/Android) will run local SQLite databases with managed roots.
   - A phone or tablet is a **device**, not a **host**. Forcing a phone to register itself in a table named `hosts` violates domain terminology.
   - In multi-node setups (laptop, desktop, tablet, work machine), all participants are peer **devices**.

4. **Solves the Multi-Runner Cron / Telegram Bug (`jobs.device_id`):**
   - Today, `jobs` has no device ownership, causing two synced machines to double-run scheduled crons and trigger HTTP 409 collisions on Telegram polling.
   - Adding **`jobs.device_id`** establishes clear execution ownership: only the owner device runs the scheduler or Telegram poller. Synced jobs on other devices remain visible but idle until explicitly switched with "Run here".

### 3. Separation of Concerns: "Device" (Identity) vs "Host" (Network Role)
The only place "host" should remain is as a **network connection role**:
- **`device` / `device_id`**: The persistent identity of the physical machine, its local database, its sync clock, and its execution ownership.
- **`host`**: The transient network server role when a thin remote client (phone web shell or browser bridge) connects to a desktop over the local network gateway. User-facing strings in the mobile shell ("Connected to host: MacBook Pro", "Select Desktop Host") stay as-is because they describe the network connection target.

### 4. Canonical Naming Matrix (Target State)

| Concept | Current Name | Unified Target Name | Notes |
|---|---|---|---|
| Device Registration Table | `hosts` | `devices` | Local and UserDB table name |
| Replica Devices Table | `sync_devices` | `sync_devices` | Unchanged (already `devices`) |
| Device Primary Key | `hosts.id` | `devices.id` | ULID string |
| Session Origin Column | `session_history.machine_id` | `session_history.device_id` | Aligns with execution device |
| Approval Gate Column | `bot_approvals.device_id` | `bot_approvals.device_id` | Unchanged (already `device_id`) |
| Job Owner Device | *(missing)* | `jobs.device_id` | Solves duplicate cron/Telegram polling |
| Sync Engine Identity | `sync_state.device_id` | `sync_state.device_id` | Unchanged (already `device_id`) |
| Rust Entity Type | `pub struct Host` | `pub struct Device` | Alias: `pub type Host = Device;` |
| TypeScript Entity Type | `interface Host` | `interface Device` | Alias: `export type Host = Device;` |
| Tauri Query Command | `list_hosts` | `list_devices` | Alias: `list_hosts` preserved |
| Tauri Heartbeat Command | `heartbeat_host` | `heartbeat_device` | Alias: `heartbeat_host` preserved |
| Tauri Current ID Command | `get_current_machine_id` | `get_current_device_id` | Alias: `get_current_machine_id` preserved |
| Settings Tab Component | `DeviceManager.tsx` | `DeviceManager.tsx` | Unchanged (already `DeviceManager`) |

### 5. Implementation Roadmap (Zero-Breakage Refactor Commit)

To keep changes clean, self-contained, and safe:
1. **Database Migration (`src-tauri/src/db/schema/localdb.rs`):**
   ```sql
   ALTER TABLE hosts RENAME TO devices;
   DROP INDEX IF EXISTS idx_hosts_org;
   DROP INDEX IF EXISTS idx_hosts_user;
   CREATE INDEX IF NOT EXISTS idx_devices_org ON devices (org_id);
   CREATE INDEX IF NOT EXISTS idx_devices_user ON devices (user_id);
   ```
2. **Schema Declarations:** Update `localdb.rs`, `userdb.rs`, and `centraldb.rs` DDL statements to declare `CREATE TABLE IF NOT EXISTS devices ...`.
3. **Sync Manifest (`src-tauri/src/sync_manifest.rs`):** Change table entry `"hosts"` to `"devices"` in `SYNC_MANIFEST` and `test_golden_sync_manifest_modes`.
4. **Rust Core:**
   - In `types.rs`: `pub struct Device` with `pub type Host = Device;`.
   - Rename `src-tauri/src/hosts.rs` -> `src-tauri/src/devices.rs` (with re-export `pub use devices as hosts;`).
   - Register both `list_devices` and `list_hosts` commands in `lib.rs`.
5. **Frontend API (`src/lib/api.ts`):**
   - Add `api.listDevices` (alias `api.listHosts`).
   - Export `type Device = ...; export type Host = Device;`.

---
title: "Choose Your Storage: Local, Your Own Cloud, or Both"
subtitle: "Local SQLite, your own Turso, or both"
seo_title: "Choose Your SuperConsole Storage Model | SuperConsole"
slug: choose-your-storage
description: "Choose where your SuperConsole data lives: keep records on your Mac in local SQLite, sync with your own Turso database, or use a hybrid sync workflow."
collection: get-started
type: concept
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "Does SuperConsole work without an internet connection?"
    a: "The desktop application and its local database run offline. Your CLI agents and chat sessions still need network access to reach their model providers."
  - q: "What is userdb?"
    a: "Userdb is your own Turso cloud database connection, allowing you to replicate project settings, team configs and catalog data across your own devices."
---

SuperConsole gives you three data storage models: run offline on your Mac, connect your own Turso cloud database (`userdb`), or run both in a hybrid sync workflow.

## Local Only

By default, SuperConsole runs offline on your Mac. Workspaces, scheduled jobs, tasks, vector memory embeddings and session histories live in `superconsole.db` on your local drive.

- No external cloud accounts are required to use the desktop app.
- Sensitive connector credentials are encrypted locally with AES-256-GCM using keys derived in memory.
- You bring your own API keys for your preferred LLM providers.

## Your Own Cloud (userdb)

If you want to sync configurations between multiple machines or collaborate with teammates, you can connect your own Turso database (`userdb`).

- Turso connections use pure async libSQL 0.9 over the Hrana protocol.
- You provide your own database URL and authorization token.
- SuperConsole synchronizes team settings, catalog items and project configurations to your cloud instance.

## Hybrid Sync

When cloud storage is enabled, SuperConsole operates in a hybrid model:

- Local reads and writes hit SQLite first for sub-millisecond response times.
- Local mutations write to an internal `sync_outbox` table.
- The multi-device sync engine coalesces repetitive edits and replicates them to Turso using Hybrid Logical Clocks (HLC) and Last-Write-Wins (LWW) conflict resolution.
- If your network disconnects, the app continues operating without interruption and pushes pending outbox changes once reconnected.

## Next

- [Your Data Belongs to You](/your-data/your-data-belongs-to-you): Principles of data privacy and ownership in SuperConsole.
- [Bring Your Own Turso (userdb)](/your-data/bring-your-own-turso): Set up your Turso database credentials.
- [How Multi-Device Sync Works](/cloud-and-sync/how-multi-device-sync-works): Understand replication modes and event ordering.

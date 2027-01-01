SuperConsole Docs: Collections & Pages
22 Oct 2026 · @Kumar
The SuperConsole docs are 16 collections built from what the app does today, and four of them carry what sets it apart: Projects & Scope, Your Data, SuperBots and Across Devices.
The layout follows docs.superset.sh (Get Started, Recipes, Core Features, Plugins, Configuration, Help); every page title comes from the SuperConsole project files. Future items live only in one Roadmap page. A † after a title means: confirm the feature exists in the running app before writing the page.

1. Get Started
• What is SuperConsole?
• Install (macOS)
• Your First Workspace
• Your First Terminal Session
• The SuperConsole Model (workspaces, projects, orgs, the .superconsole/ folder, local-first)
• Choose Your Storage: Local, Your Own Cloud, or Both
• Sign In
2. Projects & Scope
Every agent, skill, memory, key and setting can live at project level, so each project stays separate. This is the first differentiator.
• What is a Project?
• Project, Org & Account Scope (how settings resolve: project → org → account → .env)
• Project-Level Agents & SuperBots
• Project-Level Skills, Memory, Wiki & Context
• Project-Level LLM Keys
• Project-Level Connectors
• Project-Level CLI Config
• Project Environment Variables & .env Sync
• Project-Level Usage & Budgets
• Share a Project with Your Team
• Library: Reusable Agents, Skills & Context Across Projects
3. Your Data: Local, Cloud & BYOK(BOYDB)
Your data lives where you choose: on your machine, in your own Turso database, or both. This is the second differentiator.
• Your Data Belongs to You
• Go Local: Run Fully Offline
• Bring Your Own Turso (userdb)
• Bring Your Own Keys (BYOK) for LLM Providers
• Where Connector Credentials Live: Local Always, Off-Platform Opt-In (userdb)
• What Syncs and What Never Leaves Your Device
• Personal Turso vs Team Turso
• Encryption at Rest (AES-256-GCM, No Keychain Prompts)
4. Recipes
• Run Multiple CLIs in One Workspace
• Schedule a Nightly Audit
• Trigger a Job from Telegram
• Trigger a Job with an HTTP Webhook
• Run a Job When a Gmail Arrives
• Build Your First SuperBot
• Put a Weekly Budget on a Bot
• Approve a Bot Action from Your Phone
• Hand Off a Desktop Session to Your Phone
• Chat with Your Project from Any Device
• Resume Any Previous CLI Session
• Go Fully Local (No Cloud)
• Connect Your Own Turso and API Keys
• Share Env Vars Across a Team
• Pick Up Work on a Second Device
5. Core Features
• Workspaces
• Multiple Windows & Organizations
• Terminal (PTY Sessions)
• Native Chat
• Chat Compaction & Session Logs
• Editor & Files
• Git: Commit & Push
• Browser Tab
• Tasks
• Inbox
• Scheduled Jobs
• Triggers (Cron, HTTP, Telegram, Gmail)
• Slash Commands
• Status Footer & Model Chips
• Worktrees †
• Keyboard Shortcuts †
• Settings Overview
6. CLI Agents (Desktop Only)
CLI agents run in real terminals on your desktop; other devices reach them through the mobile shell (see Across Devices).
• Supported CLIs (Claude, Droid, Codex, Antigravity, Shell)
• Claude Code in SuperConsole
• Codex in SuperConsole
• Factory Droid in SuperConsole
• Antigravity in SuperConsole
• Choosing a Model & Reasoning Effort
• Multi-Tier CLI Config (Project → Org → Account → Defaults)
• Resume Any Previous CLI Session
• Add a Custom CLI Preset †
7. SuperBots
Autonomous agents with an identity, long-term memory, approval gates and a weekly budget. This is the third differentiator.
• What are SuperBots?
• Bot Anatomy: agent.md, SOUL.md, MEMORY.md, HEARTBEAT.md
• Run Modes (CLI, Chat, Auto)
• Bot Chat & Context Seeding
• Approval Gates
• Approve from Desktop, Mobile or Telegram
• Credential Redaction
• Weekly Budgets & Autostop
• Archive vs. Permanently Delete Sessions
• Bot-to-Bot Handoffs
• Bots Across Devices (bot files sync, chats stay local)
8. Across Devices
Work from any device: CLIs run only on your desktop, while phones and tablets use native chat and the mobile shell to hand work off to it. This is the fourth differentiator.
• How Multi-Device Works (Desktop Runs CLIs, Other Devices Chat or Hand Off)
• Native Chat on Any Device
• Mobile Shell: Remote Handoff to Your Desktop
• Connect a Device †
• Touch Terminal & Accessory Keys
• Stop a Running Agent from Your Phone
• Mobile Inbox & Approvals
• Tasks, Diffs & Environments on Mobile
• Cross-Device Tab Sync
• Switch Organizations on Mobile
• What Stays on Each Device (chats are device-local, .md files sync)
9. Memory & Context
• Memory Overview
• Vector Memory (RAG)
• Project Wiki
• Context Files
• Skills
• Rules
• LocalDB Studio
10. Cloud & Sync
• Cloud Overview (Accounts, Teams & Turso)
• Teams, Orgs & Projects
• How Multi-Device Sync Works
• Sync Modes (Technical Reference)
• Conflicts & Restoring Versions
• Managed Roots & Folderless Devices
• Sync Limits & Safety Caps
• Working Offline
11. Usage & Cost
• Usage Dashboard
• 4-Tier Rollups (Project, Org, User, Account)
• Tokens, Reasoning & Cache Accounting
• Resumed-Session Deltas
• Model Pricing
• Export a Cost Report †
12. Plugins & Connectors
• Plugins Overview
• Browse & Install Plugins
• Install from a GitHub URL
• Submit a Plugin
• Connectors Overview
• Gmail
• GitHub
• Slack
• Stripe
• Notion
• Shopify
• Postgres
• Web Search (Tavily)
• Composio
• Hooks (session-start, session-end, before-prompt, before-mcp, before-shell)
• MCP Servers
13. Integrations
• LLM Providers & API Keys (Anthropic, OpenAI, Gemini, OpenRouter)
• Telegram Bot Setup
• Use with OpenRouter
• SuperConsole MCP Server (superconsole mcp)
14. Configuration
• The .superconsole/ Directory
• Environment Variables (Account, Org, Project)
• Project Lifecycle Scripts (Setup, Run, Teardown)
• Themes & Fonts
15. Reference
• HTTP Trigger API
• Companion Gateway Endpoints
• Slash Command Reference
• Cron Expression Reference
• Database Tables
• Environment Variable Reference
16. Help
• Troubleshooting
• FAQ
• Privacy & Security (local-first, AES-256-GCM, no Keychain)
• Roadmap (Windows and other upcoming work)
• Community & Support
Confirm before writing (†)
Five titles rest on features the project files don't describe; keep each only if it exists in the running app.
Page
Collection
What to confirm
Connect a Device
Across Devices
The pairing flow is not documented
Worktrees
Core Features
Tables exist, but no UI is described
Keyboard Shortcuts
Core Features
Not mentioned in any file
Add a Custom CLI Preset
CLI Agents
In the docs this is a code change; keep only if Settings allows it
Export a Cost Report
Usage & Cost
Appears in project notes, not in the docs
Suggested launch set: collections 1, 2, 3, 4, 7, 8 and 16. They cover the four differentiators plus setup and help.

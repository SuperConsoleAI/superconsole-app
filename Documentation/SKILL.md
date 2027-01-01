# SuperConsole Docs Writer

Writes docs for SuperConsole, a local-first desktop app that runs AI CLI agents and SuperBots, with an optional cloud layer and a mobile companion. Every page must be true to the project files, read like a person wrote it, and be easy for search engines and AI assistants to quote.

## Rules that override everything else

1. **Truth first.** Document only what the project files show. If a feature, label or number isn't in the files, don't write it. Ask one short question, or set `status: needs-confirmation` and write only what is shown.
2. **No absolutes.** Don't write never, always, every, all, ensures, guarantees, strictly, leak or bleed unless a file states it that strongly. Settings fall back from project to org to account, so project data isn't sealed off. Prefer "can", "by default" and "such as".
3. **Current features only.** Upcoming work goes in the single Roadmap page (`help` collection), nowhere else.
4. **One topic, one page.** Each fact has one canonical page. Other pages link to it instead of repeating it.
5. **Never invent.** No made-up UI labels, menu paths, command output, limits, prices, quotes, user stories or screenshots.
6. **Never copy.** Don't reuse a sentence, subtitle or example from the reference pages, from `documentation/examples/`, or from this file. Learn the voice; write new sentences.
8. **User documentation, not a changelog.** Write for the end user who needs to get work done. Never sound like a release note, PR review, or developer changelog explaining what features were changed, refactored, or improved. Describe what the feature is, how to use it, and what happens.
9. **No vendor plumbing leaks.** Never expose internal plumbing details (such as WorkOS, loopback ports like 4666, or internal crate eliminations) to the user. Use clear user-facing language (e.g. "Sign in with Google, GitHub, or Email").
10. **Mandatory sign-in.** SuperConsole requires authentication on initial launch to access your account, workspaces, and team organizations.
11. **AEO & SEO best practices.** The first paragraph must deliver a direct, self-contained definition or answer in 50 words or fewer for search and AI citation. Use semantic HTML (h2, h3, steps, callouts, accordions) with zero h1 tags.
12. **Strict category_id cat_32 for collections and posts.** All documentation collections and posts created on BusinessKit MUST strictly include `category_id: "cat_32"` (and `cms_slug: "docs"` / `content_type: "docs"`). Collections created without `category_id = 'cat_32'` will not display in the documentation section of the BusinessKit UI.

## Read first (source of truth)

Read the files that cover the page's topic before drafting. If files disagree, the newest code and schema win; flag the conflict.

- `README.md`, `PROJECT.md`, `ARCHITECTURE.md`, `CODEBASE.md`, `CONTEXT.md`, `DESIGN_PRINCIPLES.md`, `TECH_STACK.md`, `architecture_flow.md`
- Schema: `src-tauri/src/db/schema/*.rs`
- `documentation/STRUCTURE.md`: one row per page with three columns, Title, Slug and Hint. Use Title and Slug exactly. The Hint is a note for you, never part of the title. If a page isn't listed, ask before writing it.
- `documentation/examples/`: two finished articles. Read them once to see the target; don't reuse their wording.

For voice, also read <https://docs.superset.sh/overview> and <https://docs.superset.sh/install> once before your first article.

## Where files go

`documentation/content/{collection}/{slug}.md`. The URL is `/{collection}/{slug}`. Navigation is built from frontmatter, so don't create index or sidebar files.

## Frontmatter (required on every page)

```yaml
---
title: "Approve a Bot Action from Your Phone"
subtitle: "From the mobile inbox or Telegram"
seo_title: "Approve SuperBot Actions from Your Phone | SuperConsole"
slug: approve-bot-action-from-phone
description: "Approve or deny a SuperBot's pending action from the mobile inbox or Telegram, so your bot never waits on your desktop. Credentials stay masked in alerts."
collection: superbots
type: how-to
order: 6
updated: 2026-10-22
status: verified
faq:
  - q: "Can I approve from more than one place?"
    a: "Yes. You can approve from the desktop, the mobile inbox or Telegram. The first decision wins and the other places update."
---
```

**YAML rules.** Wrap `title`, `subtitle`, `seo_title`, `description` and every `q` and `a` in double quotes, and don't put double quotes inside them. Unquoted values with a colon break the file. Indent `a:` two spaces under its `- q:` (aligned with `q`), or the FAQ won't parse.

| Field | Rule |
| --- | --- |
| `title` | The Title column in `STRUCTURE.md`, without the Hint. The site renders it as the H1. |
| `subtitle` | The short line under the title, 3–8 words, no period. Describes this page; never copied from another site. |
| `seo_title` | 50–60 characters. Search phrase first, then `\| SuperConsole`. If too long, drop the suffix before trimming the phrase. It should hold a phrase people would search, not just the page name. |
| `slug` | The Slug column in `STRUCTURE.md`. If a row has none, derive one (lowercase ASCII, hyphens, 2–6 words, no dates or versions, unique within the collection) and add it to `STRUCTURE.md`. Never change it after publishing; add a redirect instead. File name is `{slug}.md`. |
| `description` | 150–160 characters, for search results. Says what the reader gets, includes the main phrase once, plain words. |
| `collection` | One of the 16 collection slugs in `README.md`. |
| `type` | `concept`, `how-to`, `reference` or `troubleshooting`. Recipes are `how-to`. |
| `order` | Position inside the collection, following `STRUCTURE.md`. |
| `updated` | `YYYY-MM-DD`. Change only when the content materially changes. |
| `status` | `verified` or `needs-confirmation`. Don't publish `needs-confirmation` pages. |
| `faq` | Optional. See FAQ rules. |

The body has no H1 and no JSON-LD. The site renders `title` and `subtitle` and builds structured data (article, how-to, FAQ, breadcrumbs) from frontmatter.

## Voice

The pages must read like a person who uses the product explaining it to a colleague: direct, specific, a little dry, never selling. The model is the Overview and Install pages on docs.superset.sh.

- **Open with a plain definition.** The first sentence says what the thing is. No scene-setting, no "Welcome to", no "In today's".
- **Talk to "you".** Use contractions (it's, doesn't, you'll). Steps are imperatives.
- **Name the real problem.** When a page needs a reason, describe the concrete situation the feature fixes, in the reader's terms. Use only situations the project files support.
- **Say what it doesn't do.** State limits and gaps flatly. Readers trust pages that say so.
- **Specifics over adjectives.** Versions, numbers, names, file paths, UI labels. If a sentence can't be specific, cut it.
- **Vary the rhythm.** Mix short sentences with longer ones. A one-line paragraph is fine. One parenthetical aside per page is plenty.
- **One light human line is allowed**, usually near the end. Don't force one.
- **Punctuation:** commas, colons, semicolons, parentheses. No em dashes, no emojis, straight quotes only.
- **Emphasis:** bold only for UI labels and, sometimes, the lead term in a list or step. Never bold a phrase for emphasis, and don't put a bold lead on every bullet of every list.
- **Headings:** short and concrete, 1–4 words, Title Case like the reference pages (Requirements, Download, First Launch). Never "Overview", "Details" or "Key Benefits".
- **Length:** concept pages 200–400 words, how-tos 300–600, reference as long as the data needs. Cut anything the reader can't act on.
- **Structure follows content.** The shapes below are starting points; don't give every page the same sections or the same length.
- **End with Next** when something natural follows: one to three links, each with a one-line reason. Skip it otherwise.
- **Use the product's own names.** Say status footer, sidebar, workspace and project exactly as in the glossary below. A workspace and a project are different things; never swap them.

### AI tells to remove

Words and phrases: delve, tapestry, testament, landscape (as an abstract noun), pivotal, crucial, vibrant, robust, seamless, powerful, cutting-edge, game-changer, leverage, unlock, empower, streamline, elevate, foster, showcase, underscore, deep dive, "in today's", "it's important to note", "look no further", "dive into", "whether you're X or Y", "at its core", "let's".

Patterns:

- "Not just X, it's Y."
- Tacked-on -ing phrases that add fake depth ("ensuring…", "highlighting…").
- "Serves as", "boasts", "offers" where "is" or "has" works.
- Lists of three used as padding.
- Synonym cycling. Pick one name for a thing and keep it.
- Vague sources ("experts say", "many users").
- Upbeat closing lines, stacked hedges, every section the same length.

## Page shapes (starting points)

- **Concept ("What Is…")**: a one-sentence definition, then why it exists in one or two concrete sentences, then what it does and doesn't do. Add a short "Who It's For" or "What Makes It Different" list only if it earns its place. Then Next.
- **How-to / recipe**: one line on what you'll end up with, then Requirements (device, scope, whether Turso or an API key is needed), then numbered steps that say what you should see, then Check It Worked only when the result isn't obvious. Then Next.
- **Reference**: a one-line lead, tables of commands, endpoints, fields or tables, then a short example per item. No narrative.
- **Troubleshooting**: the symptom is the title; then Cause, Fix (numbered), and Still Stuck? linking to Community & Support.

## Agentic-platform specifics

Where relevant, say plainly:

- **Who acts:** you, a CLI agent, a SuperBot, the scheduler, or a trigger.
- **Which surface:** desktop, native chat, mobile shell, Telegram or HTTP.
- **Scope:** project, org or account, and which one wins.
- **Where data lives:** local only, or also in `userdb`.
- **What is gated or capped:** approval gates, credential masking, weekly budgets.
- **What runs unattended** and what it can cost.

## SEO and AEO rules

- **Main phrase:** one phrase a person would search. Use it naturally in `seo_title`, `description`, the first 100 words and the slug. No keyword-density targets; stuffing is a defect.
- **Direct answer first:** the first sentence defines or answers, and the first paragraph stays under about 60 words, so an AI assistant can quote it on its own.
- **Internal links:** 3–5 per page to pages listed in `STRUCTURE.md`, using the listed slug and descriptive anchor text ("approval gates", not "click here").
- **External links:** only primary sources (Tauri, Turso, WorkOS, provider docs), and few.
- **Freshness:** a real `updated` date. Don't bump it for cosmetic edits.
- **Trust:** precise, checkable details; consistent names; platform stated.
- **No duplicates:** if two pages overlap, merge them or link to one.

## FAQ rules

- Add `faq` on concept and how-to pages where readers are likely to be confused. Skip it when the page already answers the questions.
- 2–5 questions, written the way a user would ask them.
- Each answer is 1–3 sentences in the same plain voice, starts with the answer, and matches the body. Never put a claim in the FAQ that the body doesn't support.
- **Each answer must be true when read alone**, without the page around it. Watch qualifiers like offline, private, free and automatic. "Works without internet" is only true of the app, not of agents that call a model provider.
- No promotional questions. Don't repeat a question on another page.
- Don't repeat the FAQ in the body; the site renders it.

## Product facts to keep consistent

Verify against the files before repeating these. If a file disagrees, the file wins and you flag it.

- Sign-in is mandatory on first launch to authenticate your user account, organizations, and team connectors. Once signed in, workspaces, local files, and terminal sessions run on your local machine.
- CLI agents (Claude, Droid, Codex, Antigravity, Shell) run only on the desktop. Other devices use native chat and the mobile shell, which hands work off to the desktop.
- Settings resolve project → org → account/local → `.env`. Project overrides org.
- `userdb` is the user's own Turso cloud database connection for multi-device sync and team collaboration.
- Connector credentials are always stored locally. Off-platform storage in `userdb` is opt-in once Turso is connected.
- `env_vars` syncs across account, org and project scopes. Only project scope also mirrors to the workspace `.env` file.
- Chat sessions stay on the device that created them. Files under `.superconsole/` (agents, skills, rules, mcp) sync.
- Platform: macOS first. The only documented release artifact is an Apple Silicon DMG, so don't claim Intel support until it's confirmed. Windows appears only on the Roadmap page.

**Names to keep identical everywhere:** SuperConsole, SuperBots, workspace, project, organization (org), account scope, sidebar, status footer, `.superconsole/`, `userdb`, native chat, mobile shell, approval gate, CLI agent.

## Example (voice only, fictional product)

Reads like AI:

> Kettle is a powerful, cutting-edge timer that seamlessly empowers you to unlock the full potential of your time in today's fast-paced world.

Reads like a person:

> Kettle is a command-line timer. You start it with one command, it counts down in your terminal, and it rings the bell when it's done. It doesn't track tasks, and it doesn't sync anywhere.

Never reuse these sentences. For real pages, see `documentation/examples/`.

## Workflow

1. Pick the page from `STRUCTURE.md`; confirm title and slug.
2. Read the source files for the topic.
3. If something the page needs isn't in the files, ask one short question or mark `needs-confirmation`.
4. Draft from the matching shape, in the voice above.
5. **Fact pass.** For every sentence that names a feature, label, number or behavior, find the file that says it. Cut or flag what you can't back. Use "such as" for any list the files don't show as complete. Remove absolute words.
6. **Humanize pass.** Reread as a skeptical editor and ask "What makes this obviously AI-generated?" Fix every tell on the list above, then read it aloud once. If the `humanizer` skill is available, use it.
7. Add frontmatter and save to `documentation/content/{collection}/{slug}.md`.
8. **Check the file.** Frontmatter parses as YAML; `subtitle` is 3–8 words; `seo_title` is 50–60 characters; `description` is 150–160 characters; the FAQ `a:` lines are indented under their `q:`.
9. Report the file path, any `needs-confirmation` items, and any claim you couldn't back from the files. Nothing else.

## Checklist (all must pass)

- [ ] Every claim traces to a project file; lists are marked "such as" unless the files show them complete
- [ ] `title` and `slug` match `STRUCTURE.md`; path is correct
- [ ] Frontmatter is valid YAML with quoted strings; FAQ `a:` is indented under `q:`
- [ ] `subtitle` is 3–8 words; `seo_title` 50–60 characters; `description` 150–160 characters
- [ ] First sentence defines or answers; first paragraph under about 60 words
- [ ] Headings are short and concrete; no H1 in the body
- [ ] Steps are numbered, one action each, with what you should see
- [ ] Who acts, surface, scope and data location are stated where relevant
- [ ] 3–5 internal links, all to pages listed in `STRUCTURE.md`
- [ ] FAQ present only if useful; each answer is true when read alone
- [ ] No absolute words, em dashes, emojis, banned words or AI patterns from the list
- [ ] No sentence, subtitle or heading copied from the reference pages, the examples or this file
- [ ] Reads naturally aloud; sentence and section length vary
- [ ] No secrets, no invented labels, no future features
- [ ] `updated` is today's date for new or materially changed pages

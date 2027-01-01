---
title: "Cron Expression Reference"
subtitle: "Five-field schedules and friendly keywords"
seo_title: "Cron Expression Syntax and Reference | SuperConsole"
slug: cron-expression-reference
description: "Construct 5-field cron schedules and use friendly frequency presets in SuperConsole to automate routine agent tasks, health checks, and scheduled jobs."
collection: reference
type: reference
order: 4
updated: 2026-10-23
status: verified
faq:
  - q: "What timezone does SuperConsole use to evaluate cron schedules?"
    a: "Cron expressions evaluate against your local system time, while internal scheduler state and execution logs are recorded in UTC."
  - q: "How often does the scheduler check for due jobs?"
    a: "The scheduler daemon runs a tick check every 30 seconds. Jobs scheduled for a specific minute fire during that minute's tick."
  - q: "Can I use friendly words instead of numeric cron syntax?"
    a: "Yes. When scheduling jobs in Telegram or conversational prompts, you can use presets like hourly, daily, weekdays, or specific days of the week."
---

SuperConsole uses standard five-field cron expressions to schedule automated jobs, CLI audit runs, and SuperBot routines. The scheduler runs continuously inside the desktop app daemon, checking for due tasks every 30 seconds.

## Cron Syntax

A standard cron expression consists of five space-separated fields:

```
 ┌───────────── minute (0 - 59)
 │ ┌───────────── hour (0 - 23)
 │ │ ┌───────────── day of the month (1 - 31)
 │ │ │ ┌───────────── month (1 - 12)
 │ │ │ │ ┌───────────── day of the week (0 - 6, where 0 is Sunday)
 │ │ │ │ │
 * * * * *
```

### Allowed Special Characters

- `*` (any value): Matches every possible value in that field.
- `,` (value list): Separates individual values (for example, `1,15,30`).
- `-` (range): Defines an inclusive range (for example, `1-5` for Monday through Friday).
- `/` (step values): Specifies increments within a range (for example, `*/15` in the minute field runs every 15 minutes).

## Common Cron Patterns

| Expression | Frequency | Description |
| --- | --- | --- |
| `0 * * * *` | Hourly | Runs at the top of every hour. |
| `*/15 * * * *` | Every 15 minutes | Runs every 15 minutes throughout the day. |
| `0 9 * * *` | Daily at 9:00 AM | Runs once per day at 09:00 local time. |
| `0 9 * * 1-5` | Weekdays | Runs Monday through Friday at 09:00 AM. |
| `0 0 * * 0` | Weekly | Runs every Sunday at midnight (00:00). |
| `0 2 1 * *` | Monthly | Runs on the first day of every month at 02:00 AM. |

## Frequency Presets

When configuring jobs through Telegram commands or conversational prompts, you can provide shortcut words instead of typing raw cron numbers:

| Preset keyword | Equivalent cron expression | Behavior |
| --- | --- | --- |
| `hourly` | `0 * * * *` | Runs every hour on the hour. |
| `daily` | `0 9 * * *` | Runs every morning at 09:00 AM local time. |
| `weekdays` | `0 9 * * 1-5` | Runs Monday through Friday at 09:00 AM. |
| `weekly` or `monday` | `0 9 * * 1` | Runs every Monday morning at 09:00 AM. |
| `tuesday` | `0 9 * * 2` | Runs every Tuesday morning at 09:00 AM. |
| `wednesday` | `0 9 * * 3` | Runs every Wednesday morning at 09:00 AM. |
| `thursday` | `0 9 * * 4` | Runs every Thursday morning at 09:00 AM. |
| `friday` | `0 9 * * 5` | Runs every Friday morning at 09:00 AM. |

## Missed Runs and Restarts

If your Mac is asleep or powered off when a cron job is scheduled to run, SuperConsole does not queue backlog executions. When the app resumes, the scheduler evaluates the next upcoming run time and fires on the subsequent matching tick.

## Frequently Asked Questions

### What timezone does SuperConsole use to evaluate cron schedules?
Cron expressions evaluate against your local system time, while internal scheduler state and execution logs are recorded in UTC.

### How often does the scheduler check for due jobs?
The scheduler daemon runs a tick check every 30 seconds. Jobs scheduled for a specific minute fire during that minute's tick.

### Can I use friendly words instead of numeric cron syntax?
Yes. When scheduling jobs in Telegram or conversational prompts, you can use presets like hourly, daily, weekdays, or specific days of the week.

## Next- See a practical workflow in [schedule a nightly audit](/recipes/schedule-a-nightly-audit).
- Control scheduled tasks via [telegram bot setup](/integrations/telegram-bot-setup).
- Trigger jobs immediately with the [HTTP trigger API](/reference/http-trigger-api).
- Inspect job table schemas in [database tables](/reference/database-tables).

## Content / CMS HTML Export

```html
<p>SuperConsole uses standard five-field cron expressions to schedule automated jobs, CLI audit runs, and SuperBot routines. The scheduler runs continuously inside the desktop app daemon, checking for due tasks every 30 seconds.</p>

<h2>Cron Syntax Structure</h2>
<table>
  <thead>
    <tr>
      <th>Field</th>
      <th>Allowed Values</th>
      <th>Special Characters</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Minute</strong></td>
      <td>0–59</td>
      <td><code>*</code> <code>,</code> <code>-</code> <code>/</code></td>
    </tr>
    <tr>
      <td><strong>Hour</strong></td>
      <td>0–23</td>
      <td><code>*</code> <code>,</code> <code>-</code> <code>/</code></td>
    </tr>
    <tr>
      <td><strong>Day of Month</strong></td>
      <td>1–31</td>
      <td><code>*</code> <code>,</code> <code>-</code> <code>/</code></td>
    </tr>
    <tr>
      <td><strong>Month</strong></td>
      <td>1–12 (or JAN–DEC)</td>
      <td><code>*</code> <code>,</code> <code>-</code> <code>/</code></td>
    </tr>
    <tr>
      <td><strong>Day of Week</strong></td>
      <td>0–7 (0 or 7 is Sun)</td>
      <td><code>*</code> <code>,</code> <code>-</code> <code>/</code></td>
    </tr>
  </tbody>
</table>

<h2>Common Schedules</h2>
<table>
  <thead>
    <tr>
      <th>Schedule</th>
      <th>Expression</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Every 15 Minutes</strong></td>
      <td><code>*/15 * * * *</code></td>
      <td>Frequent repository polling and status checks.</td>
    </tr>
    <tr>
      <td><strong>Every Hour</strong></td>
      <td><code>0 * * * *</code></td>
      <td>Hourly dependency checks and metric rollups.</td>
    </tr>
    <tr>
      <td><strong>Every Midnight</strong></td>
      <td><code>0 0 * * *</code></td>
      <td>Nightly security scans, backup exports, and summaries.</td>
    </tr>
    <tr>
      <td><strong>Weekdays at 9 AM</strong></td>
      <td><code>0 9 * * 1-5</code></td>
      <td>Morning standup briefs and pull request digests.</td>
    </tr>
  </tbody>
</table>

<h2>Frequently Asked Questions</h2>
<div data-type="accordion-group" class="tech-accordion">
  <div data-type="accordion-item" class="tech-accordion__item" data-open="true">
    <div data-type="accordion-title" class="tech-accordion__summary">What timezone does SuperConsole use to evaluate cron schedules?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Cron expressions evaluate against your local system time, while internal scheduler state and execution logs are recorded in UTC.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">How often does the scheduler check for due jobs?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>The scheduler daemon runs a tick check every 30 seconds. Jobs scheduled for a specific minute fire during that minute's tick.</p>
    </div>
  </div>
  <div data-type="accordion-item" class="tech-accordion__item" data-open="false">
    <div data-type="accordion-title" class="tech-accordion__summary">Can I use friendly words instead of numeric cron syntax?</div>
    <div data-type="accordion-content" class="tech-accordion__content">
      <p>Yes. When scheduling jobs in Telegram or conversational prompts, you can use presets like hourly, daily, weekdays, or specific days of the week.</p>
    </div>
  </div>
</div>
```

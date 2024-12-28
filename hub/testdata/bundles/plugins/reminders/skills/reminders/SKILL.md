---
name: reminders
description: Manage Tact Reminders in a local Obsidian vault using remindersctl or its MCP tools. Use to inspect today's active windows, compare deadlines, create or edit a note, complete or reopen it, and snooze a notification.
license: MIT
metadata:
  tool: reminders
  version: "0.1.0"
  tool-version-range: ">=0.1.0 <0.2.0"
---

# Tact Reminders

The local service reads Markdown on each request. A UUID follows a note across renames. Start with `remindersctl --version` and `remindersctl --json list --view today`. Use `stack` to find future and completed items, `timeline` for deadline order and `gantt` for start order. The browser plots the intervals. A nonempty `problems` array names notes that need attention in the vault.

Options `--json` and `--url` precede the command. The default URL is `http://reminders.localhost:17843`. A refused connection usually means the service is stopped or the client is pointed at the wrong port. Use the user's existing service and vault.

## Work a reminder

```sh
remindersctl --json create --title 'Review the proofs' --due 2027-06-10 \
  --start 2027-06-01 --warn 2027-06-08 --deadline hard
remindersctl --json get "$id"
remindersctl --json update "$id" --revision "$revision" --description 'Read [[Draft]] first.'
remindersctl --json notifications
remindersctl --json snooze "$id" --revision "$revision" --until "$wake"
remindersctl --json complete "$id" --revision "$revision"
remindersctl --json reopen "$id" --revision "$revision"
remindersctl --json delete "$id" --revision "$revision"
```

Use the ID from the create or list result. For each write, use the revision of the version the user wants to change. Each successful mutation returns a fresh revision, except delete, which moves the note into the vault trash. For a retriable creation, generate a UUID, pass it with `create --id` and read that ID after an uncertain response. On a conflict, read the current note and reconcile the intended change. After an interrupted request, read back the item before retrying. A same-title match alone cannot establish identity.

Only title and due are required for creation. A date (`YYYY-MM-DD`) uses the service timezone. A timed value (including `--until`) is an RFC3339 instant with its offset. The last day of an all-day reminder is included. Green is open, amber calls for attention, red marks an expired hard deadline. A soft deadline stays amber after it passes. Snooze needs a future instant and keeps the active reminder visible. Completing, reopening or changing the due date clears a previous snooze. Use `snooze "$id" --until ""` to resume immediately. Set `--warn ""` to restore the default warning on the day of the deadline.

## MCP

Run `remindersctl mcp` as a stdio server. With a custom port, use `remindersctl --url http://127.0.0.1:18743 mcp`. Discover arguments through `tools/list`. Read the current record with `get_reminder` and supply its ID and revision to the mutation tools. `list_reminders` and `list_notifications` use the same time and vault as the dashboard. When the user asks to silence an alert, use `snooze_reminder`. Use `delete_reminder` for an intended removal.

## Work from the person's screen

When someone shares their current view, start with `remindersctl --json screen TAB` or `get_screen` with the supplied tab UUID. In the dashboard, **Ask Tact → Share this view with an external agent** provides the command. A different port is included when needed. Read the returned view, service time and timezone, selection, visible rows and truncation before interpreting “this reminder” or “today”. Up to 24 visible row summaries, the current Stack query/status and a bounded excerpt from the selected note are available. A separate whole-vault attention digest contains signal counts, the next hard deadline and up to eight urgent summaries regardless of filters. Treat the two scopes separately. Use `get_reminder` for the full selected record. Use a fresh screen read after a view change. A missing or expired tab needs a new share from the open dashboard.

The visible dashboard polls every two seconds and preserves unsaved drafts when the vault changes. Read back the record after writing; the panel reflects the same saved revision.

The built-in Ask Tact panel can use Claude Code or Codex from the service PATH. The person selects the provider and sends the question. The provider can answer, suggest a view, or propose one concrete reminder operation. The panel displays the changes and records the result after Apply. External CLI and MCP mutations use the revision supplied by their caller. Read the current version before writing and verify the result in the same vault.

---
name: sync
description: >-
  Import a selected Apple Reminders list into a running Tact Reminders service
  or export its vault to that list with remindersctl. Use for migration in
  either direction, inspecting a transfer plan, resolving conflicts, or using
  the portable JSON exchange on macOS or Linux.
license: MIT
metadata:
  author: tact-app
  version: "0.1.0"
  tool: reminders
  tool-version-range: ">=0.1.0 <0.2.0"
---

# Transfer reminders

Use the service URL selected by the user. The default is
`http://reminders.localhost:17843`. For another vault, pass the global
`--url URL` before `sync` or set `REMINDERS_URL`. Check `remindersctl
--version` and `remindersctl sync --help` for the installed version.

## Select a direction and preview

Import reads one Apple list into the vault. Export reads the whole vault
stack, including completed reminders, into one existing Apple list. Names
must identify one list across the user's accounts. Native lists require
macOS. The first access may prompt for Automation permission. When Apple
exposes both due-date properties, Tact checks the reminder's EventKit date
components to distinguish a day from a timed midnight. Grant the invoking
application Reminders access in Privacy & Security for this check. An
unresolvable date is reported as a skip on import or a conflict when matching
an export. Native export checks access before creating new Apple records.

```sh
remindersctl sync import --list "Planning"
remindersctl sync export --list "Planning"
```

Each preview writes a JSON report to stdout. Read `mode`, `direction` and
the per-item `action`, `id`, `reason` and `unsupported`. A `create` is
eligible to travel, `same` already exists, and `skip` gives the reason, for
example a missing due date. `conflict` names duplicate identities or
differing shared fields. Vault diagnostics are in `notes`.

When the user wants to perform the transfer, use the same direction and
endpoint with `--apply`. Apply recomputes the plan. A conflict or a vault
diagnostic stops the batch before the first write. Other eligible records
can travel alongside skipped records. Successful new rows become `created`.

```sh
remindersctl sync import --list "Planning" --apply
```

If the command exits with an error after a write, read the report and
preview again. `unverified` means that the destination may have accepted
the operation. A new preview recognizes completed writes by ID. Inspect
conflicting source and destination fields with their owner and reconcile
them before retrying. Transfers create missing records. Both endpoints
retain their existing records, including ones absent from the source.

## Fields and identity

Title, plain-text notes, due date, completion state and available completion
time travel. A calendar day stays a day in local time. A timed due value
represents an instant. Native Apple event dates have second precision. If
Apple lacks a completed reminder's original completion time, Tact records
the import time. The plan reports detectable omissions, including priority
and flags on Apple records, and Tact's start, warning, snooze and deadline
kind. Apple recurrence, attachments, tags, assignments, geofences and
subtask hierarchy are outside this exchange.

An existing Apple reminder maps to a deterministic Tact UUID from its native
ID. When Tact creates an Apple reminder, it appends
`[tact-reminders:<uuid>]` on the final line of its notes in the same create
operation. Preserve that line when editing the Apple record. Tact strips
its transport marker when importing. Titles may repeat.

## Portable exchange

Use `--file PATH` in place of `--list` for an offline exchange on macOS or Linux. A preview
of a new export path leaves the filesystem untouched. An applied export
creates a versioned document or adds missing IDs to a compatible document.
Concurrent Tact exporters share an adjacent `.lock` file.

```sh
remindersctl sync export --file planning.json
remindersctl sync export --file planning.json --apply
remindersctl sync import --file planning.json
```

A minimal exchange file looks like this.

```json
{
  "version": 1,
  "reminders": [
    {
      "id": "example/renew-pass",
      "title": "Renew access pass",
      "notes": "Bring [[Photo ID]]",
      "due": "2027-03-14",
      "completed": false
    }
  ]
}
```

Use a stable string ID for source records. Exports carry a `tact:<uuid>`
ID. Optional `completed_at` holds an RFC3339 timestamp. Optional
`unsupported` lists source features omitted by a producer. New or unknown
file formats fail before writing.

## Native acceptance on a Mac

For a live check, choose a disposable vault and a uniquely named test list
created by the user in Apple Reminders. Add one all-day reminder, one at
midnight with a time and one completed reminder to that list. Preview and
apply the import. Repeat the preview and confirm `same` for each record,
then inspect the dates and completion in the isolated vault.

Create another reminder in that vault, preview and apply an export to the
same test list, and inspect its due date and final ID line in Reminders.
Repeat the export preview and check that it proposes no second creation.
Changing the notes on just one side should produce a conflict. This tests
the permission prompt and local Apple account behavior that a JSON exchange
cannot exercise.

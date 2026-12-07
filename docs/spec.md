# FOCUS: design spec

Written 2026-10-02 as Today. Renamed and restyled as FOCUS, with a header and a calendar, on 2026-11-11.

## 1. Purpose

A software version of the user's morning pen-and-paper task list, for a single user.

**The problem.** Previous task apps (built and tried) "felt worse than paper" and "seemed not worth opening". Paper wins on four things the user named:

1. Zero friction: the pen is right there.
2. Crossing off feels good.
3. Always in sight.
4. Writing the list is how the day gets planned.

Plus: paper is a pleasant canvas with room for personal expression.

**Success.** The user opens this each morning instead of reaching for paper, and keeps doing so after the novelty wears off.

**Core rule.** The app opens on today, and today is where the work happens. A calendar holds lines written for coming days and shows the days gone by. Projects are a separate view for work that takes many days, and nothing reaches today unless it is sent there by hand. No tags, due dates, priorities, reminders, stats or streaks: a line's date is the day it is written on, not a deadline. Headings can group a page's lines the way they would on paper, but they are written words, not projects: nothing about them is kept between days.

## 2. Platforms

Phone and laptop. Installable web app (PWA), one codebase, synced between devices. Not built: native app with home-screen widget (parked), local-only app (ruled out).

## 3. Experience

Layout: the FOCUS design. Warm paper colours, a serif (Spectral) for headings and a sans (Karla) for lines, hairline rules and pill buttons. A header runs across the top: the FOCUS wordmark, links to the four views (Today, Calendar, Projects and Admin), and the cloud and moon. On Today the day's date is a large numeral at the top. Wide screens show two panels side by side, centred and at most 68rem across: today on the left, This week and old pages on the right. Type grows only a little with the window (up to 1.125 times on very wide screens). Phones show one page at a time, and a button in the corner turns to the other. Retired: the dot-grid journal the app began with. Parked alternatives: free page and desk scraps.

| Action | Desktop | Phone |
|---|---|---|
| Open | Lands on today's page, cursor on first empty line. No splash. | Same |
| Write a task | Type, Enter for next line | Type, Return for next line |
| Edit a task | Click the text | Tap the text |
| Make a sub-step | Tab (Shift+Tab to undo) | ⇥ / ⇤ buttons in a bar above the keyboard while editing |
| Cross off / undo | Drag the mouse across the line | Swipe a finger across the line |
| Reorder | Drag the dotted grip that appears on hover at the line's left edge | Long-press, then drag |
| Margin mark | Click the margin to cycle: none, star (highlights the line), !, ? | Tap the margin |
| Make a heading | Start the line with `# ` or end it with `:` | Same |
| Delete | Backspace on an empty line, or drag the line into the bin at the bottom right of the week page | Backspace on an empty line, or long-press and drag the line into the bin that appears above the corners |
| Night pages | Click the moon in the header | Tap the moon |

- Each line starts with a ring. Crossing off fills the ring with a tick and draws a thin stroke across the text. Crossed-off tasks stay on the page, greyed.
- Sub-steps are one level deep only (indent 0 or 1).
- ! and ? sit in the margin; a star highlights the line instead. Freehand drawing is not in v1.
- Crossing off is a horizontal stroke across the line, like running a pen through it. The same stroke across a crossed-off task un-crosses it. Tap/click only ever places the cursor for editing.

**Tomorrow.** A "Tomorrow" heading sits folded on the bottom edge of today's page, for writing the next day's list the evening before. Tapping it opens a writing line under it. It stays open while it has lines and grows upward as they are written, leaving blank paper between today's lines and Tomorrow. Lines can be dragged into it from today, the week and old pages (a drop on the folded heading adds to the end), and back out to today or the week. At 4am its lines are simply today's lines.

**Headings.** A line becomes a heading when it starts with `#` and a space (`# Garden`) or ends with a colon (`Garden:`), with words besides the symbol. A heading is a label, not a task: it has no bullet, can't be crossed off, takes no margin mark and is drawn without indent. The `#` or `:` is hidden once you leave the line and shows again while you edit it; deleting the symbol turns the heading back into an ordinary line. Headings move, delete and edit like any line, and work everywhere lines do (today, Tomorrow, This week). A heading doesn't own the lines under it: dragging it moves only the heading. Headings never count as unfinished, so they never keep an old page open; an old page shows a heading only when an unfinished line sits under it, before the next heading.

**Groups.** A line and the sub-steps straight under it form a group, up to the next ordinary line or heading (D-047). The group is read from the page, not stored. Dragging the main line moves the whole group, and a line or group dropped among another group's sub-steps lands after that group. Sent to another day, to Admin or to today with >, a group takes its open sub-steps; crossed-off ones stay where they were, as ordinary lines. The bin takes the whole group, and undo brings it all back together. Sub-steps cross off one by one; crossing off the main line crosses off its open sub-steps, and striking it again reopens the ones that stroke closed. A sub-step dragged on its own joins a group when it lands next to that group's sub-steps, otherwise it becomes an ordinary line; sent to the end of a page, it is always an ordinary line. This week takes no line with open sub-steps. In Admin a sub-step crosses off in place, and crossing off the main line files the whole group under today. Return on an empty sub-step takes it back out, ending the group. A sub-step with no line above it (at the top, or under a heading) acts as an ordinary line. While a group is lifted, the card under the finger shows its first two sub-steps and how many more.

**Old pages.** Each morning today's page starts blank. Every earlier day that still has unfinished lines is listed under This week, newest first. Lines on an old page can be crossed off, sent to the end of today with the > at the end of the line, or dragged onto today or into This week (the line moves), but nothing can be added or edited. When every line is crossed off the page greys out and offers "bin page"; a page can also be binned early, which takes a second tap ("bin 3 open lines?") because binning can't be undone. The point is to keep a backlog in view without crowding today's list.

**Notes.** Any task or goal can hold a free-text note, like writing on the back of the card. A small pencil at the end of a line (shown while you're on the line, always when a note exists) unfolds the note in place under the line; Escape or the pencil folds it. Enter adds a new line inside the note. Notes move with their line everywhere and are read-only on old pages. A line with blank text but a note still counts as a real line.

**Week goals.** This week holds a few bigger aims for the week, at the top of the right-hand page (the second page on phones). Type a goal in, or drag a task from today onto it (the task moves); on a phone, drop the task on the corner button. Drag a goal back onto today's page to move it back; on a phone, drop it on the "back to today" corner. Goals cross off with the same stroke as tasks and can be reordered. A week runs Monday to Sunday on the same 4am boundary. When a new week starts, the week offers last week's unfinished goals with a Bring all / pick / dismiss note.

**Bin.** Any line (a task, a goal or an old line) can be dragged into the bin to throw it away. A slip then shows the line's words with an undo for five seconds, held while the pointer or focus is on it. Undo, or Ctrl+Z while the slip shows, puts the line back where it was. Only the last bin can be undone.

**Night pages.** A moon in the header turns the app dark: warm near-black panels and light text. The choice is remembered on the device.

**Calendar.** The second view. A month, Monday first, where each day shows a small copy of its list: one ring per line, filled when the line is crossed off, up to four marks ("+n" stands in for the rest). Arrows turn the month, "Go to today" comes back, and the arrow keys move the picked day. The picked day's lines show beside the month (under it on phones). Today or a coming day is a page to write on, with the same lines, sub-steps, marks, notes, reordering and bin as today's page. A past day shows its lines as they were left, read only: they can be crossed off, and an open line can be sent to the end of today with >. The view is kept in the address (`#calendar`), so a reload stays on it.

**Projects.** The third view, for work too big for one page. The overview lists every project in the user's order (drag to reorder), each with its next task under it: the Doing card, or the top To Do card greyed out while nothing is Doing, or nothing if the board is empty. A name field at the end starts a new project, and Enter opens its board. Finished projects go to "Archive (n)", folded at the bottom, each with Restore. The view is kept in the address (`#projects`), and a project is `#project/<id>`.

A project's page holds its name (edited in place), Archive and Delete, a board and a notes area. The board has three columns, To Do, Doing and Done. On a laptop they sit side by side and a card is dragged by its grip, within a column or into another. On a phone, or in a window narrower than a laptop screen, one column shows at a time, picked with tabs, and each card has a Move menu for changing column (with a mouse the grip still reorders within the column). To Do ends with an add line, like Today's. A card's words are edited in place, and a card can be deleted. Doing holds at most one card, the project's next task: making another card Doing sends the old one to the top of To Do. Only the Doing card shows **→ Today** and **Focus**.

**→ Today** gives the step today's date and a place at the end of today's page. The step stays Doing on the board and shows "On today". Nothing is ever sent to Today automatically. A step is an ordinary task with a project attached, so it crosses off, moves and deletes like any line, and crossing it off on Today moves it to Done on the board. Uncrossing puts it at the top of To Do, never back into Doing, and so does moving a crossed-off step to another day. A step can't be dropped into This week: a goal has no project, so it snaps back. A step not finished on its day stays on that day's old page, and stays Doing. Binning an old page clears the date of a step on it but keeps the step on its board.

**Focus** hides everything except the Doing card's words, with Done and Exit. Done crosses the card off, then lists the To Do cards to pick the next one, which becomes Doing. With nothing left in To Do it says the board is clear. Exit or Escape returns to the board. Focus is state inside the page, not an address, so a reload returns to the board.

**Notes (projects).** Each project has one free-text area under its board for plans and links. It saves as you type (half a second after the last keystroke, and straight away on leaving the notes or the board). There is no separate docs view.

**Archive and delete.** Archive takes a project off the overview and leaves its steps alone. Delete takes a second tap ("Confirm delete project") and then removes the project and all its steps.

**Admin.** The fourth view, a drawer for loose jobs that have no date and no project ("renew rego", "email IRD"), so they wait without crowding today. It is one list written like today's page, with the same sub-steps, marks, notes, headings, reordering and bin; an empty list shows "anything to sort out?". A job gets in by typing it there, or by dragging a line from Today, Tomorrow or an old page onto the Admin tray beside the bin (always shown on wide screens, shown while a line is lifted on phones). Week goals and project steps dropped on the tray snap back. The > at the end of a job sends it to the end of today, open; from then on it is an ordinary line. Crossing a job off in Admin files it under today, crossed off, so it leaves Admin and shows on today's page and in the calendar; the slip says "done" and its undo puts the job back in Admin. Nothing moves into or out of Admin by itself. Times and alerts belong to a separate reminders app (D-045). The view is kept in the address ().

**Not in v1:** a time of day on a line, settings (the night switch is the only one), reminders/notifications, project colours, icons, due dates and priorities beyond order, more than one Doing card, stats/streaks, themes beyond night pages, freehand drawing, sharing.

## 4. Day rules

- Logical day = date of (device local time minus 4 hours). 02:30 Friday belongs to Thursday.
- The page shown is always the current logical day. If the app is left open across 04:00, it switches to the new day on next focus or interaction.
- Tomorrow's lines are tasks dated the next logical day. At 04:00 they are the new day's lines, with nothing copied.
- A line written on any coming day in the calendar is a task dated that day, the same as Tomorrow's lines. When that day arrives it is on today's page, with nothing copied.
- A day ends at 04:00 on the next calendar day. An old page shows that day's lines that were unfinished when it ended: still open, or crossed off since (`done_at` after the day end). Blank and deleted lines never count.
- An old page appears for every earlier day with at least one such line, unless its day record is `binned`.
- Moving a line off an old page soft-deletes it there and creates it on today (same `text`, `indent`, `mark`) or as a goal, always open.
- Binning sets `binned = true` on the day record and soft-deletes the page's remaining lines.

## 5. Data model

Both the local store (Dexie) and Supabase hold the same five tables. Headings add no field: whether a line is a heading is worked out from its `text` each time it is drawn. Groups add none either: they are read from `indent` and page order.

**tasks**

| field | type | notes |
|---|---|---|
| `id` | uuid | generated on device |
| `user_id` | uuid | Supabase auth user; set on sync |
| `day` | text `YYYY-MM-DD`, nullable | logical day; null for a project step not yet sent to a day, or for an Admin job (null day and no project). Dexie leaves null out of indexes, so Admin is found by filtering every row. |
| `text` | text | |
| `done` | boolean | |
| `done_at` | timestamp, nullable | |
| `position` | text | fractional index; sorts lexically; inserting between two lines never renumbers others; order on a day's page |
| `indent` | 0 or 1 | |
| `mark` | null, `star`, `bang`, `question` | |
| `notes` | text | free text behind the line, may be empty |
| `project_id` | text, nullable | the project this step belongs to; null for an ordinary line |
| `stage` | null, `todo`, `doing` | the board column while not done; Done is `done = true` |
| `step_position` | text, nullable | fractional index: order within the board column |
| `created_at` | timestamp | |
| `updated_at` | timestamp | set on every local change; drives sync and conflicts |
| `deleted` | boolean | soft delete so deletions sync |

**projects**

| field | type | notes |
|---|---|---|
| `id` | uuid | generated on device |
| `user_id` | uuid | Supabase auth user; set on sync |
| `name` | text | |
| `notes` | text | free text, may be empty |
| `position` | text | fractional index: order on the overview |
| `archived` | boolean | |
| `created_at` | timestamp | |
| `updated_at` | timestamp | set on every local change |
| `deleted` | boolean | soft delete |

**days**

| field | type | notes |
|---|---|---|
| `user_id` | uuid | |
| `day` | text `YYYY-MM-DD` | primary key with `user_id` |
| `binned` | boolean | the old page was thrown away |
| `updated_at` | timestamp | |

**goals**

| field | type | notes |
|---|---|---|
| `id` | uuid | generated on device |
| `user_id` | uuid | Supabase auth user; set on sync |
| `week` | text `YYYY-MM-DD` | the Monday of the week, on the 4am day boundary |
| `text` | text | |
| `notes` | text | free text behind the line, may be empty |
| `done` | boolean | |
| `done_at` | timestamp, nullable | |
| `position` | text | fractional index |
| `created_at` | timestamp | |
| `updated_at` | timestamp | set on every local change |
| `deleted` | boolean | soft delete; moving a line between today and the week soft-deletes it on one side and creates it on the other |

**weeks**

| field | type | notes |
|---|---|---|
| `user_id` | uuid | |
| `week` | text `YYYY-MM-DD` | primary key with `user_id` |
| `leftovers_dismissed` | boolean | |
| `updated_at` | timestamp | |

## 6. Architecture

```
 Phone / laptop (installed PWA)              Cloud
┌───────────────────────────────┐        ┌──────────────────┐
│ UI (React)                    │        │ Supabase         │
│   ↕                           │        │  • Postgres      │
│ store (Dexie / IndexedDB)     │ ⇄sync⇄ │  • Auth          │
│   ↕                           │        │  • Row security  │
│ sync                          │        └──────────────────┘
└───────────────────────────────┘
 Static files hosted on Vercel
```

Stack: React + TypeScript + Vite, vite-plugin-pwa, Dexie, Supabase JS client, Vercel.

**Units**

| unit | job | depends on |
|---|---|---|
| `day` | pure functions: logical day from a Date, old page lines, week maths, the calendar's month grid | nothing |
| `order` | pure functions: fractional position between two positions | nothing |
| `store` | local reads/writes of tasks and days; sets `updated_at`; exposes live queries to the UI | Dexie |
| `sync` | push/pull between store and Supabase; conflict resolution | store, Supabase client |
| `auth` | username and password sign-in, session state | Supabase client |
| UI | header, today's page, task line, old pages, calendar, projects, sync card | store, day, order, auth |

The UI never calls Supabase directly. It only reads and writes `store`.

**Auth.** Optional. The app works fully with no account; data stays on the device. A cloud button beside the moon opens a card to sign in, or create an account, with a username and password. Supabase needs an email, so a username is stored as `<name>@today.invalid`, a reserved domain that never receives mail; no email is ever sent and "Confirm email" is off. Usernames are 3 to 20 of a-z, 0-9 and _, ignoring case; passwords are at least 6 characters. There's no self-service reset: the owner sets a new password in the Supabase dashboard. The first sign-in on a device that already has lines asks whether to add them to the account or remove them. Signing out syncs first, warns about anything unsynced, then empties the device. Delete account removes the account and every row. Supabase row-level security restricts every row to `user_id = auth.uid()`.

**Sync.** Triggers: app open, window focus, 2 seconds after the last local edit, and on reconnect. Push: local rows whose `updatedAt` differs from the `updatedAt` the server last confirmed. Pull: rows whose server-set `server_updated_at` is newer than the last pull (minus a minute, to catch late commits). Conflict: per row, the newer `updated_at` wins (last-write-wins); the server drops a write older than what it holds. After a pull, lines two devices gave the same position are spread out, the same way on every device. Fonts are cached by the service worker so the page renders offline.

## 7. Error handling

Rule: nothing ever stops the user writing.

| situation | behaviour |
|---|---|
| Offline | Everything works locally. A small dot shows unsynced changes. No popups. |
| Sync request fails | Retry with backoff. Data stays local. |
| Session expired, refresh fails | Keep working locally; show a quiet "sign in to sync" note. |
| Browser storage eviction (iOS) | Call `navigator.storage.persist()` on start. Cloud copy is the backup; on a fresh store, pull restores data after sign-in. |
| Device time zone changes | Logical day follows device clock. Odd rollover hour while travelling is accepted. |
| First open while offline | Works as usual; sign-in waits for a connection. |

## 8. Testing

1. **Unit (Vitest):** `day` (04:00 boundary both sides, old page lines either side of the day end), `order` (positions between, before first, after last, many inserts), `sync` merge (newer wins, deletes propagate), heading detection (`# ` and trailing `:`, a symbol alone is not a heading, `#1` is not a heading), old page lines with headings, the calendar (whole weeks from Monday, each day's marks), projects (the Doing limit, → Today, cross off and uncross, undated steps kept off Today, the Calendar and old pages, next task, archive and delete), groups (roles, landing, group moves, cross-off and re-strike, bin, Admin filing).
2. **Component (Vitest + Testing Library):** Enter creates a line, Tab/Shift+Tab indents, Backspace on empty line deletes, horizontal drag/swipe toggles crossed-off, click places cursor, old pages cross off and bin, the calendar (pick a day, write on a coming day, past days read only, arrow keys), the project overview and board (columns, phone tabs and Move menu, Focus).
3. **End-to-end (Playwright):** write tasks, cross one off, reload, state persists; a line written in the calendar is on today's page when its day comes; a project step goes from a board's To Do to Doing, through Focus and → Today, is crossed off on Today and ends in Done, on desktop and phone. Also used for screenshot verification.
4. **Manual device pass:** install on phone and laptop; airplane mode, edit, reconnect; both devices match.

## 9. Open questions

- Parked: alternative layouts (free page, desk scraps), native home-screen widget.

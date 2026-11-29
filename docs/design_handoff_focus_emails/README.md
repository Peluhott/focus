# Handoff: Focus reminder emails

## Overview
Three transactional emails for the Focus app:

1. **Weekly review** – Sunday 6:00 PM (user's local time). Lets the user decide on soft targets that passed this week, lists next week's hard deadlines, shows goal progress.
2. **Due tomorrow** – 6:00 PM the evening before any day with at least one dated task. Lists every task dated tomorrow.
3. **Due today** – 7:00 AM on any day with at least one hard deadline. Lists today's hard deadlines, any carried-over hard deadlines, and today's soft targets.

Each task can be acted on from the inbox with one-tap links (Done, Move, Keep, Let it go) that work without logging in.

## About the design files
The files in `emails/` are **design references built in HTML**. They are close to send-ready (tables, inline styles, Outlook conditionals, dark-mode block, preheader), but every task, date, goal and link in them is **sample data**. Recreate them as templates in your email stack (MJML, React Email, Handlebars, your ESP's template language, etc.) using the structure, styles and copy below, with real data filled in at send time. If you have no email stack yet, React Email or MJML are both good fits, since these files were built to the same table-based rules.

## Fidelity
**High-fidelity.** Colors, type, spacing and copy are final. Match them exactly.

## Shared layout (all three emails)
- Outer `<body>` / wrapper table background `#eae9e9`, padding `24px 12px`.
- Centered card table, `width="600"`, `max-width:600px`, background `#f3f2f2`. No border, no radius, no shadow.
- Every content row is a `<td>` with horizontal padding `40px` (`20px` on mobile ≤620px via `.px`).
- Single column throughout. Rows are stacked; no side-by-side columns except the label/value pairs inside a task row.
- **Hidden preheader** is the first element in `<body>` (text listed per email below).
- **Masthead row** (padding `32px 40px 28px`): left "Focus" 22px bold ink; right meta text 14px `#605d5d`, right-aligned.
- **Section heading**: 22px bold ink, margin-bottom 4px. Optional sub-line 15px `#444141`, margin-bottom 8px.
- **Email title** (daily emails only): 28px bold ink, line-height 41px (24px/30px on mobile via `.h1`).
- **Primary button** (bulletproof): `<td bgcolor="#0088b0">`, radius 2px, `<a>` 16px bold `#ffffff`, `display:block`, padding `12px 22px`. Outlook gets a VML `v:roundrect` 46px tall × 260px wide.
- **Footer row** (padding `8px 40px 32px`): 13px `#605d5d`. Lines: "{cadence sentence} Links in this email act on your account for 7 days." / "Email settings · Unsubscribe" (links `#006786`) / "Focus · [Postal address]". **Replace the postal address placeholder before sending.**

### Task row
A table per task. Rows are separated by `1px solid #d7d3d3` (no divider after the last row). Padding `14px 0`.
- Column 1, 20px wide: marker glyph (see Marker key).
- Column 2: title, 17px ink. Soft targets are *italic*. In the Due today email, hard deadlines are **bold** (700).
- Column 3 (optional), right-aligned, `padding-left:12px`: goal tag, date, or "from {day}" label. On mobile (`.stack .tagcell`) columns 2 and 3 become `display:block`, so the tag drops under the title, left-aligned with 6px top padding.
- **Action buttons** sit under the title, indented 20px, 10px above. Each is a bordered cell: `1px solid #0088b0`, radius 2px; the `<a>` is 15px `#006786`, no underline, padding `9px 14px` (about 40px tall). There's an 8px gap between buttons.

### Marker key (glyphs, chosen so they survive every client)
- Hard deadline: `■` U+25A0, 11px, `#201e1d`
- Soft target: `○` U+25CB, 12px, `#605d5d`
- Passed soft target (Catch up): `●` U+25CF, 10px, `#d9a441`
- Carried-over hard deadline: `■` U+25A0, 10px, `#d9a441`

### Goal tags
Inline span, 13px, padding `3px 8px`, radius 2px, `white-space:nowrap`.
- Linked to one goal: background `#cbeeff`, text `#006786`, text = goal name.
- Linked to 2+ goals: background `#d3efd9`, text `#1f5131`, text = "2 goals" (or "{n} goals").
- No tag when the task isn't linked to a goal.

### Rules carried over from the app (do not break)
- Amber (`#d9a441`, text `#7a5418`) is used only for items whose date has passed.
- **No overdue counts anywhere.** Don't write "3 overdue" or "2 days late".
- Red and green mean goal fit only, never dates. Green appears only as the multi-goal tag.
- Past hard deadlines are shown as "Due {Day} · carried over" (the "· carried over" part in italic). Past soft targets are shown as "from {Day}" in italic.

## Email 1: Weekly review (`emails/Weekly Review.html`)
- **Subject:** "Your weekly review is ready"
- **Preheader:** "Two items to decide on, three deadlines next week, and where your goals stand." (Generate the counts. If a section is empty, leave its clause out.)
- **Masthead meta:** "Week of Nov 23–29"
- **Section 1: "Decide on these"**, sub-line "These soft targets passed this week. Tap one choice for each." One task row per Catch up item: amber dot marker, title, right label "from {Mon}" (italic, `#7a5418`). Actions: **Keep** · **Move to later** · **Let it go** (the last sends the item to Someday). Leave the section out if Catch up is empty.
- **Section 2: "Deadlines next week"**: hard deadlines from Mon–Sun of the coming week, including project due dates. Right column shows "Tue, Dec 1". No actions.
- **Section 3: "Your goals"**: one block per active goal (max = the user's focus limit). Goal title 16px ink on the left, "{done} of {total}" 14px `#605d5d` on the right. Below that, a 6px spacer, then a segmented bar: one table cell per milestone (sub-goal), 5px tall, done cells `#0088b0`, others `#d7d3d3`, with a 3px `#f3f2f2` right border as the gap. 16px between goals. After the goals: "Ten things done this week. See the list" (15px `#444141`, link to the review's done list).
- **Button:** "Plan next week in Focus" → weekly review screen.
- **Footer cadence:** "Sent every Sunday at 6 PM."

## Email 2: Due tomorrow (`emails/Due Tomorrow.html`)
- **Subject:** "{n} things for tomorrow"
- **Preheader:** "{first 2 hard-deadline titles}, and {n-2} more for {Weekday}. Mark them done or move them from here."
- **Masthead meta:** "Due tomorrow · Tue, Dec 1"
- **Title:** "{n} things for tomorrow"
- **List:** all tasks dated tomorrow. Hard deadlines first, then soft targets, each group in the user's list order. Actions: **Done** · **Move to {next weekday, e.g. Wed}**.
- **Key line** (14px `#605d5d`): "■ Hard deadline   ○ *Soft target*"
- **Button:** "Open tomorrow in Focus" → Today view for tomorrow's date.
- **Footer cadence:** "Sent the evening before any day with a deadline."
- Don't send if nothing is dated tomorrow.

## Email 3: Due today (`emails/Due Today.html`)
- **Subject:** "Due today: {n} deadlines" (singular "1 deadline")
- **Preheader:** today's hard-deadline titles joined with commas.
- **Masthead meta:** "Due today · Wed, Dec 2"
- **Title:** "{n} deadlines today"
- **List:** today's hard deadlines, titles bold. Actions: **Done** · **Move to tomorrow**.
- **Carried over block** (only if any past hard deadlines are still open): 2px `#d9a441` left border, 14px left padding. Title 17px ink; right column "■ Due Tue *· carried over*" 14px `#7a5418`. Actions: **Done** · **Pick a new date** (opens the date picker in the app).
- **"Also planned for today"**: label 13px uppercase, letter-spacing 1px, `#605d5d`; soft-target titles below, 16px italic ink, one per line. No actions.
- **Button:** "Open today in Focus" → Today view.
- **Footer cadence:** "Sent at 7 AM on days with a deadline."
- Send only when there's at least one hard deadline today. A day with only soft targets gets no email.

## Interactions & behavior
- **One-tap action links** must be signed, single-purpose URLs (e.g. `/a/done?t={signed token}`) that act without a login. Tokens expire after 7 days (the footer says so). Each tap lands on a small confirmation page in the Broadsheet style ("Marked done: Pay rent" + Undo + Open Focus). They must be idempotent: a second tap shows the current state and doesn't error.
- **Move to {day}** sets the task's date to the next day and keeps whether it's hard or soft. **Move to later** (weekly) uses the app's "Move to later" behavior from Catch up. **Keep** keeps the item and returns it to its original spot in the list. **Let it go** sends it to Someday.
- If a task was already completed or deleted when the link is tapped, the confirmation page says so and changes nothing.
- **Dark mode:** a `prefers-color-scheme: dark` block sets the outer background to `#1c1b1a`, the card to `#262423`, `.ink` to `#efecea` and `.mute` to `#b5b0ae`. Accent, tag and amber colors stay the same.
- **Mobile (≤620px):** the card goes full width, outer padding is 0, horizontal padding drops to 20px, tag/date columns stack under the title, and the title drops to 24px.
- **Settings:** users can turn each email on or off on its own and set the send time (defaults above). Times follow the user's timezone.

## Data needed per send
- User: timezone, email preferences, focus limit.
- Tasks: id, title, date, hard or soft, linked goal ids, list order, completed or not, original date (for carried-over items).
- Goals: id, title, sub-goals done/total, active status.
- Weekly: tasks completed in the past 7 days (count), Catch up items (passed soft targets still open), hard deadlines in the next 7 days (including project due dates).

## Design tokens (from the Broadsheet design system)
- Ink `#201e1d` · Paper (card) `#f3f2f2` · Surface (outer) `#eae9e9`
- Neutral 300 `#d7d3d3` (row rules, empty bar cells) · Neutral 700 `#605d5d` (meta text) · Neutral 800 `#444141` (sub-lines)
- Accent `#0088b0` (buttons, button borders, filled bar cells) · Accent 700 `#006786` (link text) · Accent 200 `#cbeeff` (one-goal tag)
- Multi-goal tag `#d3efd9` / `#1f5131`
- Amber `#d9a441` (markers, carried-over edge) / amber text `#7a5418`
- Font stack: `'Source Serif 4','Source Serif Pro',Georgia,'Times New Roman',serif` (no web fonts in email; most clients show Georgia)
- Line height: about 1.45× the font size, with `mso-line-height-rule:exactly`
- Type sizes: 28 title · 22 section/masthead · 17 task · 16 body/button · 15 sub-line/action · 14 meta · 13 tag/footer
- Radius 2px · no shadows

## Assets
None. No images or icon fonts. Markers are Unicode glyphs, and bars and buttons are table cells.

## Files
- `emails/Weekly Review.html`
- `emails/Due Tomorrow.html`
- `emails/Due Today.html`

All sample content in the files (tasks, goals, dates, `focus.app` URLs) is placeholder data.

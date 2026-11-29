# Handoff: Focus — To-do list with Catch up, hard/soft dates and "Let it go"

## Overview
The main to-do screen of Focus, a single-list task app for people whose attention jumps around. Goal: missed days never pile up into a wall of guilt, while hard deadlines still can't slip by unnoticed.

It adds four things to the existing To-dos page:
1. **Hard deadline vs soft target** on every dated to-do (soft is the default).
2. **Gentle treatment of past dates** — amber markers, "carried over" / "from Tue" wording, never "overdue", never a day count, no totals in any header or badge.
3. **Catch up tray** — past-due *soft* items leave the list and wait in a collapsible tray (collapsed by default). Past-due *hard* deadlines stay in place in the list.
4. **Let it go** — a non-destructive action that moves an item to a backlog called **Someday**, confirmed by a toast with Undo.

Chosen direction: **1a "Margin notes"** from the exploration board.

## About the design files
The files in this bundle are **design references built in HTML** — prototypes showing intended look and behavior, not production code. Recreate them in the Focus codebase's existing environment and patterns (components, state management, styling approach). Do not ship the HTML.

- `To-do List.dc.html` — the interactive screen. It accepts two props used to show states: `view` = `collapsed` | `expanded` | `picker` | `letgo`, and `mobile` = true/false. Open it in a browser (it loads `support.js` and the design-system files next to it).
- `Color Key.dc.html` — every list state drawn as a real row with its meaning. Treat it as the visual spec for markers and colors.

## Fidelity
**High fidelity.** Colors, type, spacing, copy and behavior are final. Recreate pixel-accurately using the codebase's Broadsheet design-system tokens and classes (`.btn`, `.tag`, `.seg`, `.input`).

---

## Screens / views

### 1. To-dos (main list) — desktop
- **Header** (existing app header, unchanged): "Focus" wordmark 40px/600 Source Serif 4, nav Goals / To-dos / Projects at 32px/600, active item with a 5px ink underline, 1px ink rule under the header. Horizontal padding `clamp(16px, 5cqi, 56px)`.
- **Main column**: `max-width: 880px`, padding-top 40px (`--space-8`), left-aligned.
  - `h1` "To-dos" (design-system h1), 5px below it the subhead "One list, in the order you set." 17px, `--color-neutral-800`, 30px bottom margin.
  - Add input: `.input`, full width, min-height 44px, 16px text, placeholder "Add a to-do and press Enter", 30px bottom margin.
  - **List**: vertical flex, 2px gap. The user's drag order is their priority. **Never reorder automatically.**
- **Catch up tray** sits **below** the list, 40px top margin (see §3).

#### To-do row anatomy (left → right)
Row container: `padding: 6px 4px 6px 6px`, `border-left: 2px solid <edge>` (transparent by default). Contents wrap with `flex-wrap: wrap; gap: 4px 12px`.
- Left group (`flex: 1 1 240px`, gap 10px): drag handle (Phosphor duotone `dots-six-vertical`, 18px, `--color-neutral-500`, `cursor: grab`) → 18×18 checkbox (`accent-color: --color-accent`) → for recurring only: `repeat` icon 16px `--color-accent-700`, margin-left −4px → title 16px, padding 5px 2px.
- Right group (`margin-left: auto`, gap 6px 12px, right-aligned), in this order:
  1. Recurring tally "Done 12×" — 12px `--color-neutral-700`
  2. Goal tag (see Goal fit)
  3. Date marker (see Dates)
  4. Calendar button — `.btn .btn-ghost .btn-icon`, 32×32, icon `calendar-blank` 18px, `--color-neutral-700`, aria-label "Date". Recurring rows have no date button; render a 32×32 empty spacer so the right edges line up.

### 2. Date picker (inline popover under the row)
Opens under the row when the calendar button is clicked. Clicking again or "Close" dismisses it.
- Container: `margin: 8px 0 8px clamp(0px, 6cqi, 58px)`, `max-width: 520px`, padding 20px, gap 15px, bg `--color-bg`, `--shadow-md`, radius `--radius-md` (2px).
- **Kind toggle** (`.seg` segmented control, 2 options, `role="radiogroup"`, label "Kind of date"):
  - "Soft target" with a 7px open circle (`box-shadow: inset 0 0 0 1.5px currentColor`), **selected by default**.
  - "Hard deadline" with a 7px solid square.
  - Option padding 8px 14px, 14px text. Selected = accent fill, `--color-bg` text (built into `.seg`).
  - If the item already has a date, preselect its current kind.
- **Hint line** (14px, `--color-neutral-800`), changes with the selection:
  - Soft: "A day you’d like to get to it. If it slips, it waits in Catch up."
  - Hard: "A real deadline. It stays in your list until it’s done."
- **Quick dates** (`.btn .btn-secondary`, padding 6px 12px, 14px, 6px gap): "Today", "Tomorrow", "Monday", "Next week". Then a ghost button "Pick a date" (`calendar-dots` icon, `--color-accent-700`) that opens a full calendar.
- **Footer**: left "No date" (ghost, 13px, `--color-neutral-700`) clears the date. Right "Close" (ghost, 13px).
- **One tap**: choosing a quick date saves with the current kind and closes. Soft is already selected, so a soft date is a single tap and a hard date is two taps.

### 3. Catch up tray
Contains every to-do whose **soft** target date has passed. Items keep their relative list order inside the tray.

**Collapsed (default)**
- Toggle button (whole header is clickable, `aria-expanded`): `caret-right` 16px (rotates 90° when open, 0.15s), "Catch up" at 22px/600 heading font, then "a few things from earlier" at 16px italic `--color-neutral-700`. Hover: text turns `--color-accent-700`.
- Preview line, indented 26px, 15px `--color-neutral-700`, wrapping flex gap 4px 18px: the first **2** item titles, each preceded by a 6px amber dot. If there are more than 2, end with italic "and a few more". **Never show a number.**
- If the tray is empty, hide the whole section.

**Expanded**
- Intro, indented 26px, 15px italic `--color-neutral-800`: "No rush. Keep what still matters, move what can wait, and let go of the rest."
- One row per item (padding 4px 4px 4px 26px):
  - 6px amber dot + title 16px + "from Wed" (13px italic, amber text color). Use the weekday if the date was within the last 6 days, "last week" for 7–13 days, otherwise a short date ("Nov 12").
  - Right-aligned actions (`.btn-ghost`, padding 4px 10px, 14px):
    - **Keep** — `arrow-clockwise` icon, `--color-accent-700`
    - **Move to later** — `calendar-plus` icon, `--color-accent-700`; opens the date picker (§2) under the row with Soft preselected and no "No date" button
    - **Let it go** — `feather` icon, `--color-neutral-800` (deliberately not accent and not destructive)
- Footer, indented 26px, 13px `--color-neutral-700`: "Things you let go wait in [Someday]." The link opens the Someday backlog.

### 4. "Let it go" confirmation toast
- Bottom-left of the page (left aligned to the content padding, 24px from the bottom), z-index above the list, `max-width: calc(100% - 32px)`.
- bg `--color-surface`, `--shadow-lg`, radius 2px, padding 8px 8px 8px 16px, gap 16px, 14px text.
- Two lines:
  - "Let go of “Back up the laptop.”"
  - 13px italic `--color-neutral-700`: "It’s in Someday if you ever want it back."
- **Undo** ghost button with a key hint "⌘Z" (12px, 1px `--color-divider` border, radius 1px). Ctrl+Z on Windows/Linux.
- Auto-dismisses after **9 s**. **No "Are you sure?" dialog** before letting go.
- The same toast is used for the other tray actions:
  - Keep: "Kept. “{title}” is back in your list."
  - Move: "“{title}” moved to {day}."

### 5. Mobile (390px wide)
- Compact header: "Focus" at 30px/600, with search and menu icon buttons at the right (44×44 hit targets), 1px ink rule below. Content padding 16px.
- The same single column. Rows wrap: the right group drops under the title when space runs out.
- The Catch up tray stays below the list and behaves the same as on desktop.
- All touch targets must be at least 44px (the input is already 44px; give tray action buttons min-height 44px on touch).

---

## Color and marker rules
These rules keep each color's meaning unambiguous. See `Color Key.dc.html`.

### Dates (in the row's right group, 13px)
| State | Treatment | Copy |
|---|---|---|
| Hard, later | Upright ink, 6px solid square | "Due Tue, Dec 1" |
| Hard, tomorrow | same | "Due tomorrow" |
| Hard, today | Ink, **font-weight 600**, 7px solid square | "Due today" |
| Soft, later | Italic, `--color-neutral-700`, 6px open circle | "Thu" |
| Soft, tomorrow / today | same | "tomorrow" / "today" |
| No date | nothing | — |

### Past dates (amber only)
- Amber fill/marker: `oklch(0.76 0.13 75)` (≈ #e1a32c)
- Amber text: `oklch(0.47 0.09 68)` (≈ #7d5419) — passes 4.5:1 on `--color-bg`
- **Past hard deadline**: stays in its list position. 2px amber left edge, amber 6px square, amber text "Due Tue" followed by italic "· carried over". No background fill, no day count.
- **Past soft target**: leaves the list and goes to Catch up. Amber 6px dot plus "from Mon". No left edge.

### Goal fit (AI-assigned; never used for dates)
| Meaning | Treatment |
|---|---|
| Matches **all** active goals | `.tag`, bg `oklch(0.5 0.12 150)` (≈ #2e7d4f), text `--color-bg`, `target` icon, "All goals" |
| Matches **2+** goals | `.tag`, bg `oklch(0.92 0.06 150)` (≈ #cdebd5), text `oklch(0.36 0.08 150)` (≈ #23543a), "2 goals" |
| Linked to one goal | `.tag .tag-accent` (cyan), `target` icon, goal name |
| **Off-track** (unrelated to goals) | `.tag .tag-accent-2` (magenta-red), `warning` icon, "Off-track", plus a 2px `--color-accent-2` left edge |

Combinations:
- Off-track **and** a past hard deadline: the amber left edge wins and the red Off-track tag stays.
- A goal tag and a date can appear together: tag first, date last.

### Copy rules
- Never use "overdue", "late", "missed", or a growing number ("5 days").
- No total counts of carried-over items in any header, badge, tab or title.
- Use "carried over", "from Tue", "a few things from earlier", "and a few more".

---

## Interactions & behavior
- **Drag-and-drop** reordering sets priority. The app never reorders on its own, including when a date passes.
- **Date passes (soft)**: the item disappears from the list and appears in Catch up, with no animation or alert. Run this check at day rollover (local midnight) and on app load.
- **Date passes (hard)**: the item stays in place and switches to the amber treatment.
- **Keep**: sets the soft target to Today and returns the item to the list **at its original position**. Store the original order index; the tray hides items, it doesn't move them.
- **Move to later**: opens the picker. On pick, the item returns to its original position with the new date (soft by default; the user may switch it to hard).
- **Let it go**: sets `status = someday` (not deleted), clears the date, and shows the toast. Undo restores the previous state exactly. Someday items can be restored to the list later.
- **Undo** applies to the last tray action only (Keep, Move or Let it go) and expires when the toast dismisses.
- **Tray open state**: collapsed by default on each visit. Remembering it within a session is acceptable.
- **Recurring to-dos**: never carry over. Checking one off increments its count and it stays in the list.
- Transitions: caret rotation 0.15s. The tray expands and collapses without animated height (an optional 150ms fade is fine).
- Focus states: Broadsheet default `:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px }`.

## State / data
To-do fields:
- `id`, `title`, `order` (int, user-set), `status`: `active` | `done` | `someday`
- `date` (nullable ISO date), `dateKind`: `soft` | `hard` (default `soft`)
- `recurring` (bool), `completionCount`
- `goalMatch`: `none` | `one` | `two_plus` | `all` | `off_track`, and `goalIds`

Derived:
- `isPast = date && date < today`
- In the list: `status=active && !(isPast && dateKind=soft)`
- In Catch up: `status=active && isPast && dateKind=soft`, sorted by `order`

UI state: `trayOpen` (bool), `pickerOpenFor` (id | null), `pickerKind`, and `toast {message, sub, undoSnapshot, expiresAt}`.

## Design tokens (Broadsheet)
- **Background**: `--color-bg` #f3f2f2
- **Surface**: `--color-surface` #eae9e9
- **Text**: `--color-text` #201e1d
- **Divider**: `--color-divider` = text at 16%
- **Neutrals**: 500 #9b9797, 700 #605d5d, 800 #444141
- **Accent (cyan)**: base #0088b0, 100 #e9f8ff, 700 #006786, 800 #004961
- **Accent 2 (magenta-red, off-track only)**: base #d6006c, 100 #fff1f4, 800 #790e3d
- **Added for Focus**:
  - Amber: `oklch(0.76 0.13 75)` / `oklch(0.47 0.09 68)`
  - Green: `oklch(0.5 0.12 150)`
  - Light green: `oklch(0.92 0.06 150)` / `oklch(0.36 0.08 150)`
- **Font**: Source Serif 4 for everything (headings 600). True italic for soft dates and gentle copy.
- **Spacing**: 5 / 10 / 15 / 20 / 30 / 40px (`--space-1…8`)
- **Radius**: sm 1px, md 2px, lg 4px
- **Shadows**:
  - sm: `0 1px 2px` (#2d2b2b at 14%)
  - md: `0 3px 10px` (16%)
  - lg: `0 12px 32px` (22%)

## Assets
- Icons: Phosphor, **duotone** weight — `dots-six-vertical`, `repeat`, `target`, `warning`, `calendar-blank`, `calendar-dots`, `calendar-plus`, `caret-right`, `arrow-clockwise`, `feather`, `magnifying-glass`, `list`.
- No images.

## Files
- `To-do List.dc.html` — interactive screen (direction 1a)
- `Color Key.dc.html` — state and color key
- `support.js`, `_ds/broadsheet-…/styles.css`, `_ds/broadsheet-…/_ds_bundle.js` — needed only to open the prototypes in a browser

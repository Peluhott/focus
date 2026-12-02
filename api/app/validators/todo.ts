import vine from '@vinejs/vine'
import { ALIGNMENT_STATUSES, DATE_KINDS } from '#models/todo'
import { isoDate, listQuery, placement } from '#validators/common'

export const listTodosValidator = vine.compile(
  vine.object({
    ...listQuery,
    done: vine.boolean().optional(),
    date: isoDate().optional(),
    alignment_status: vine.enum(ALIGNMENT_STATUSES).optional(),
    /** true: only Someday (let go) to-dos. Otherwise they're left out. */
    someday: vine.boolean().optional(),
  })
)

export const createTodoValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(1).maxLength(500),
    notes: vine.string().maxLength(10000).optional(),
    date: isoDate().nullable().optional(),
    date_kind: vine.enum(DATE_KINDS).optional(),
    recurring: vine.boolean().optional(),
    /** Link it to an active goal by hand right away (as "Link to…" does). */
    matched_goal_id: vine.number().withoutDecimals().positive().optional(),
    /** Where it goes: on top (default, the To-dos page) or at the end (Quick add). */
    at: vine.enum(['top', 'end'] as const).optional(),
  })
)

export const updateTodoValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(1).maxLength(500).optional(),
    notes: vine.string().maxLength(10000).optional(),
    date: isoDate().nullable().optional(),
    /** Soft target or hard deadline. */
    date_kind: vine.enum(DATE_KINDS).optional(),
    /** "Let it go" (true) or "Back to list" (false). */
    someday: vine.boolean().optional(),
    done: vine.boolean().optional(),
    /** Repeat: stays on the list; each check-off logs a completion. */
    recurring: vine.boolean().optional(),
    /** "Link to…": a manual link to an active goal (null unlinks). */
    matched_goal_id: vine.number().withoutDecimals().positive().nullable().optional(),
    ...placement,
  })
)

export const listCompletionsValidator = vine.compile(
  vine.object({
    from: isoDate().optional(),
    to: isoDate().optional(),
  })
)

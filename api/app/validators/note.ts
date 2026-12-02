import vine from '@vinejs/vine'
import { listQuery, placement } from '#validators/common'

export const listNotesValidator = vine.compile(
  vine.object({
    ...listQuery,
    /** Matches title or body, case-insensitive. */
    q: vine.string().trim().maxLength(200).optional(),
  })
)

export const createNoteValidator = vine.compile(
  vine.object({
    title: vine.string().trim().maxLength(200).optional(),
    body: vine.string().maxLength(50000).optional(),
    ...placement,
  })
)

export const updateNoteValidator = vine.compile(
  vine.object({
    title: vine.string().trim().maxLength(200).optional(),
    body: vine.string().maxLength(50000).optional(),
    ...placement,
  })
)

/** "Turn into goals & to-dos": the open note's text, as typed (it may not be saved yet). */
export const sortNoteValidator = vine.compile(
  vine.object({
    body: vine.string().maxLength(50000).optional(),
  })
)

/** What the person kept on the Review screen. */
export const confirmNoteSortValidator = vine.compile(
  vine.object({
    todos: vine
      .array(
        vine.object({
          title: vine.string().trim().minLength(1).maxLength(500),
          /** A manual link to this active goal; left out, the AI checks it as usual. */
          goal_id: vine.number().withoutDecimals().positive().nullable().optional(),
        })
      )
      .maxLength(100)
      .optional(),
    goals: vine
      .array(vine.object({ title: vine.string().trim().minLength(1).maxLength(300) }))
      .maxLength(100)
      .optional(),
    parking: vine
      .array(vine.object({ title: vine.string().trim().minLength(1).maxLength(500) }))
      .maxLength(100)
      .optional(),
  })
)

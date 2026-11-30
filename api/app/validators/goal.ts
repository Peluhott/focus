import vine from '@vinejs/vine'
import { GOAL_STATUSES } from '#models/goal'
import { listQuery, placement } from '#validators/common'

export const listGoalsValidator = vine.compile(
  vine.object({
    ...listQuery,
    status: vine.enum([...GOAL_STATUSES, 'all'] as const).optional(),
  })
)

export const createGoalValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(1).maxLength(300),
  })
)

export const updateGoalValidator = vine.compile(
  vine.object({
    title: vine.string().trim().maxLength(300).optional(),
    ...placement,
  })
)

export const archiveGoalValidator = vine.compile(
  vine.object({
    /** Leave the to-dos linked only to this goal (the caller deletes them). */
    keep_todos: vine.boolean().optional(),
  })
)

export const createSubGoalValidator = vine.compile(
  vine.object({
    title: vine.string().trim().minLength(1).maxLength(300),
  })
)

export const updateSubGoalValidator = vine.compile(
  vine.object({
    title: vine.string().trim().maxLength(300).optional(),
    done: vine.boolean().optional(),
    ...placement,
  })
)

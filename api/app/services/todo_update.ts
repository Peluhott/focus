import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { Infer } from '@vinejs/vine/types'
import AppError from '#exceptions/app_error'
import Goal from '#models/goal'
import OffTrackItem from '#models/off_track_item'
import Todo from '#models/todo'
import type Workspace from '#models/workspace'
import { aiActive, queueTodoCheck } from '#services/alignment/triggers'
import { latestCompletion, logCompletion, removeLatestCompletion } from '#services/completions'
import { setMatches, type GoalLink } from '#services/matches'
import { inList, positionFor, wantsMove } from '#services/ordering'
import { inWs } from '#services/scoped'
import type { updateTodoValidator } from '#validators/todo'

export type TodoUpdate = Infer<typeof updateTodoValidator>

/** A recurring to-do checked off twice within this window counts once (a double-click). */
const DOUBLE_CHECK_MS = 3_000

/** A workspace's open to-dos, the list that drag-and-drop orders. */
export const openTodosOf = (ws: Workspace) => () => inWs(Todo, ws).where('done', false)

/** The advisory-lock key for a workspace's to-do order. */
export const todosList = (ws: Workspace) => `todos:${ws.id}`

/**
 * Ask the AI again: clears the old result and shows the to-do as checking.
 * Returns the new (empty) goal links for the caller to save.
 */
export function markPending(todo: Todo): GoalLink[] {
  todo.merge({ alignmentStatus: 'pending', alignmentReason: null, alignmentSource: null })
  return []
}

/**
 * Apply a PATCH /todos/:id to one to-do (also used by the email action
 * links, so a tap from the inbox behaves exactly like the app). Runs in
 * one transaction on the locked row. Queues the AI check when one is due.
 */
export async function updateTodo(workspace: Workspace, todoId: number, input: TodoUpdate) {
  const ai = await aiActive(workspace.id)

  // Everything below runs in one transaction on the locked row, so two
  // requests at once (a double-click, two tabs) can't both complete the
  // to-do, and a failure halfway leaves nothing half-written.
  const write = <T>(fn: (trx: TransactionClientContract) => Promise<T>) =>
    wantsMove(input) ? inList(todosList(workspace), fn) : db.transaction(fn)

  const result = await write(async (trx) => {
    const todo = await Todo.query({ client: trx }).where('id', todoId).forUpdate().firstOrFail()

    const willRecur = input.recurring ?? todo.recurring
    if (willRecur && input.date && input.recurring !== false) {
      throw AppError.validation('Repeating to-dos have no date.')
    }
    if (input.someday === true && input.date) {
      throw AppError.validation('A to-do you let go has no date.')
    }

    const textChanged =
      (input.title !== undefined && input.title !== todo.title) ||
      (input.notes !== undefined && input.notes !== todo.notes)
    if (input.title !== undefined) todo.title = input.title
    if (input.notes !== undefined) todo.notes = input.notes

    // Someday before the date, so Undo can bring back the old date with it.
    let restored = false
    if (input.someday === true && !todo.somedayAt) {
      todo.merge({ somedayAt: DateTime.now(), date: null })
    } else if (input.someday === false && todo.somedayAt) {
      todo.somedayAt = null
      restored = true
    }
    if (input.date !== undefined) todo.date = input.date
    if (input.date_kind !== undefined) todo.dateKind = input.date_kind

    let backlog: 'move' | 'undo' | null = null
    let completion: 'log' | 'unlog' | 'repeat' | null = null
    if (input.done === true && !todo.done) {
      if (ai && todo.alignmentStatus === 'unaligned') {
        // Checking off a red to-do moves it to the off-track backlog. It
        // leaves the list but isn't a completion, and stops recurring.
        todo.merge({ offTrack: true, done: true, doneAt: DateTime.now(), recurring: false })
        backlog = 'move'
      } else if (todo.recurring) {
        // One completion logged; the to-do stays open in its spot. A second
        // check-off within a few seconds is the same click arriving twice.
        const last = todo.lastCompletedAt
        const repeat = last && DateTime.now().diff(last).as('milliseconds') < DOUBLE_CHECK_MS
        completion = repeat ? 'repeat' : 'log'
      } else {
        todo.merge({ done: true, doneAt: DateTime.now() })
        completion = 'log'
      }
    } else if (input.done === false && todo.done) {
      if (todo.offTrack) {
        // Undo of a move: take it back out of the backlog.
        todo.offTrack = false
        backlog = 'undo'
      } else {
        completion = 'unlog'
      }
      todo.merge({ done: false, doneAt: null })
    }

    // After `done`, so an off-track Undo can restore a recurring to-do.
    if (input.recurring !== undefined) {
      todo.recurring = input.recurring
      if (input.recurring) todo.date = null
    }
    // A cleared date (No date, Repeat on, Let it go) is soft again.
    if (todo.date === null) todo.dateKind = 'soft'

    let check = false
    let goals: GoalLink[] | undefined
    if (input.matched_goal_id !== undefined) {
      ;({ check, goals } = await linkGoal(workspace, todo, input.matched_goal_id, ai, trx))
    } else if (
      ai &&
      todo.alignmentSource !== 'manual' &&
      (textChanged || (restored && todo.alignmentStatus !== 'dismissed'))
    ) {
      // Someday isn't re-checked while it waits there, so a to-do coming
      // back is checked again (the input hash makes an unchanged one cheap).
      goals = markPending(todo)
      check = true
    }

    if (wantsMove(input)) {
      todo.position = await positionFor(openTodosOf(workspace), input, todo.id, trx)
    }
    await todo.useTransaction(trx).save()
    if (goals) await setMatches(todo.id, goals, trx)

    if (backlog === 'move') {
      await OffTrackItem.create(
        {
          workspaceId: workspace.id,
          todoId: todo.id,
          titleSnapshot: todo.title,
          notesSnapshot: todo.notes,
          reason: todo.alignmentReason,
          status: 'open',
          movedAt: DateTime.now(),
        },
        { client: trx }
      )
    } else if (backlog === 'undo') {
      await inWs(OffTrackItem, workspace)
        .useTransaction(trx)
        .where('todo_id', todo.id)
        .where('status', 'open')
        .delete()
    }

    let completionId: number | undefined
    if (completion === 'log') {
      const logged = await logCompletion(todo, ai, trx)
      completionId = logged.id
    }
    if (completion === 'repeat') {
      const latest = await latestCompletion(todo.id, trx)
      completionId = latest?.id
    }
    if (completion === 'unlog') await removeLatestCompletion(todo.id, trx)
    if (completion === 'log' || completion === 'unlog') await todo.refresh()
    return { todo, check, completionId }
  })

  if (result.check) await queueTodoCheck(result.todo.id)
  return result
}

/**
 * "Link to…": pin the to-do to an active goal by hand. null removes a
 * manual link and hands the to-do back to the AI. Returns whether a check
 * should be queued and the new goal links.
 */
export async function linkGoal(
  ws: Workspace,
  todo: Todo,
  goalId: number | null,
  ai: boolean,
  trx: TransactionClientContract
) {
  if (goalId === null) {
    const check = ai
    if (check) markPending(todo)
    else todo.merge({ alignmentStatus: null, alignmentReason: null, alignmentSource: null })
    return { check, goals: [] }
  }
  const goal = await inWs(Goal, ws).useTransaction(trx).where('id', goalId).first()
  if (goal?.status !== 'active') throw AppError.validation('Pick an active goal.')
  todo.merge({
    alignmentStatus: 'aligned',
    alignmentReason: null,
    alignmentSource: 'manual',
    checkedAt: DateTime.now(),
  })
  return { check: false, goals: [{ id: goalId, confidence: null }] }
}

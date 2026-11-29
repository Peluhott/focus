import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import Todo from '#models/todo'
import User from '#models/user'
import Workspace from '#models/workspace'
import { addDays, isoOf } from '#services/email/dates'
import {
  readActionToken,
  readUndoToken,
  readUnsubscribeToken,
  undoToken,
  type EmailAction,
} from '#services/email/tokens'
import { updateTodo, type TodoUpdate } from '#services/todo_update'

type Result = 'done' | 'moved' | 'kept' | 'let_go' | 'undone' | 'already' | 'gone' | 'expired'

/** What the confirmation page needs to word the outcome. */
const stateOf = (todo: Todo) => ({
  todo_id: todo.id,
  workspace_id: todo.workspaceId,
  title: todo.title,
  done: todo.done,
  off_track: todo.offTrack,
  someday: todo.somedayAt !== null,
  date: todo.date,
  date_kind: todo.dateKind,
})

/** The to-do, if it still exists and belongs to the user the token was made for. */
async function ownTodo(userId: number, todoId: number) {
  const todo = await Todo.find(todoId)
  if (!todo) return null
  const workspace = await Workspace.find(todo.workspaceId)
  if (!workspace || workspace.userId !== userId) return null
  return { todo, workspace }
}

const RESULT: Record<EmailAction, Result> = {
  done: 'done',
  move: 'moved',
  keep: 'kept',
  letgo: 'let_go',
}

/**
 * The one-tap links in the reminder emails (no login: the signed token is
 * the permission). Each acts only if the to-do still looks as it did in
 * the email (same date, still open), so a second tap, or a tap after it
 * was changed in the app, changes nothing and reports "already". The
 * change itself is the app's own PATCH /todos logic (services/todo_update).
 */
export default class EmailActionsController {
  /** POST /email-actions/:token */
  async perform({ params }: HttpContext) {
    const token = readActionToken(String(params.token))
    if (!token) return { result: 'expired' satisfies Result }
    const found = await ownTodo(token.u, token.t)
    if (!found) return { result: 'gone' satisfies Result }
    const { todo, workspace } = found
    const action = token.a

    const open = !todo.done && !todo.offTrack && todo.somedayAt === null
    const unchanged = open && todo.date === token.d
    const stale = action === 'done' ? !open : !unchanged
    if (stale) return { result: 'already' satisfies Result, action, ...stateOf(todo) }

    const undo = undoToken({ u: token.u, t: todo.id, a: action, d: todo.date, k: todo.dateKind })
    let input: TodoUpdate
    if (action === 'done') input = { done: true }
    else if (action === 'move') input = { date: addDays(todo.date!, 1), date_kind: todo.dateKind }
    else if (action === 'keep') {
      // As Catch up's Keep: a soft target for today (the user's today).
      const user = await User.find(token.u)
      const today = isoOf(DateTime.now().setZone(user?.timezone ?? 'utc'))
      input = { date: today, date_kind: 'soft' }
    } else input = { someday: true }

    const { todo: updated } = await updateTodo(workspace, todo.id, input)
    return { result: RESULT[action], action, undo_token: undo, ...stateOf(updated) }
  }

  /** POST /email-actions/undo/:token: put the to-do back as the email found it. */
  async undo({ params }: HttpContext) {
    const token = readUndoToken(String(params.token))
    if (!token) return { result: 'expired' satisfies Result }
    const found = await ownTodo(token.u, token.t)
    if (!found) return { result: 'gone' satisfies Result }
    const { todo, workspace } = found

    let input: TodoUpdate | null = null
    if (token.a === 'done') {
      if (todo.done) input = { done: false }
    } else if (token.a === 'letgo') {
      if (todo.somedayAt) {
        input = token.d ? { someday: false, date: token.d, date_kind: token.k } : { someday: false }
      }
    } else if (!todo.done && !todo.somedayAt) {
      input = { date: token.d, date_kind: token.k }
    }
    if (!input) return { result: 'already' satisfies Result, action: token.a, ...stateOf(todo) }
    const { todo: updated } = await updateTodo(workspace, todo.id, input)
    return { result: 'undone' satisfies Result, action: token.a, ...stateOf(updated) }
  }

  /**
   * POST /unsubscribe/:token: every reminder email off. The Unsubscribe
   * page and mail apps' one-click unsubscribe (List-Unsubscribe-Post) both
   * post here.
   */
  async unsubscribe({ params }: HttpContext) {
    const token = readUnsubscribeToken(String(params.token))
    if (!token) return { result: 'expired' }
    const user = await User.find(token.u)
    if (!user) return { result: 'gone' }
    user.merge({ emailDueToday: false, emailDueTomorrow: false, emailWeekly: false })
    await user.save()
    return { result: 'unsubscribed' }
  }
}

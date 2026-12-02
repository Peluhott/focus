import type { HttpContext } from '@adonisjs/core/http'
import AppError from '#exceptions/app_error'
import Todo from '#models/todo'
import { aiActive, queueTodoCheck } from '#services/alignment/triggers'
import { setMatches, withMatchView, withMatchViewOne } from '#services/matches'
import { bottomPosition, inList, topPosition } from '#services/ordering'
import { paginateByPosition } from '#services/paginate'
import { findInWs, inWs } from '#services/scoped'
import { linkGoal, markPending, openTodosOf, todosList, updateTodo } from '#services/todo_update'
import { createTodoValidator, listTodosValidator, updateTodoValidator } from '#validators/todo'

/** The to-do with its goal links (`matches`, `match_level`). Goals only. */
const view = (todo: Todo) => withMatchViewOne(todo)

export default class TodosController {
  /**
   * GET /todos: open to-dos in your order (done=true for completed ones).
   * Someday (let go) to-dos are left out; someday=true lists only them.
   */
  async index({ request, workspace }: HttpContext) {
    const filters = await listTodosValidator.validate(request.qs())
    // Off-track to-dos left the list but weren't completed: never listed as done.
    const query = inWs(Todo, workspace)
      .where('done', filters.done ?? false)
      .where('off_track', false)
    if (filters.someday) query.whereNotNull('someday_at')
    else query.whereNull('someday_at')
    if (filters.date) query.where('date', filters.date)
    if (filters.alignment_status) query.where('alignment_status', filters.alignment_status)

    const { rows, nextCursor } = await paginateByPosition<Todo>(query, filters, 'todos')
    return { data: await withMatchView(rows), next_cursor: nextCursor }
  }

  /**
   * POST /todos: new to-dos go on top (at: 'end' appends them, for Quick
   * add, so a capture never jumps ahead of your order). With the AI on, the to-do is saved as
   * "pending" and the check is queued after the commit; the save never waits.
   */
  async store({ request, response, workspace }: HttpContext) {
    const input = await request.validateUsing(createTodoValidator)
    const ai = await aiActive(workspace.id)
    const linked = input.matched_goal_id !== undefined
    // A to-do linked by hand when it's made is never checked by the AI.
    const check = ai && !linked
    const todo = await inList(todosList(workspace), async (trx) => {
      const row = new Todo().useTransaction(trx)
      row.merge({
        workspaceId: workspace.id,
        title: input.title,
        notes: input.notes ?? '',
        date: input.recurring ? null : (input.date ?? null),
        dateKind: !input.recurring && input.date ? (input.date_kind ?? 'soft') : 'soft',
        recurring: input.recurring ?? false,
        position:
          input.at === 'end'
            ? await bottomPosition(openTodosOf(workspace), trx)
            : await topPosition(openTodosOf(workspace), trx),
        done: false,
        alignmentStatus: check ? 'pending' : null,
      })
      const link = linked ? await linkGoal(workspace, row, input.matched_goal_id!, ai, trx) : null
      await row.save()
      if (link) await setMatches(row.id, link.goals, trx)
      return row
    })
    if (check) await queueTodoCheck(todo.id)
    await todo.refresh()
    return response.created(await view(todo))
  }

  async show({ params, workspace }: HttpContext) {
    const todo = await findInWs(Todo, workspace, params.id)
    return view(todo)
  }

  /**
   * PATCH /todos/:id. Completing keeps the item's position, so un-completing
   * (Undo) puts it back where it was. With the AI on, checking off a red
   * (unaligned) to-do moves it to the off-track backlog instead of
   * completing it (a recurring one stops recurring). Checking off a
   * recurring to-do logs a completion and leaves it open: the response has
   * done: false, the new completion_count and completion_id (for Undo via
   * DELETE /completions/:id). New text re-runs the AI check (even on a
   * dismissed to-do); a manual link is never touched by the AI.
   * someday: true ("Let it go") moves it to Someday and clears its date;
   * someday: false brings it back to its old spot, and may carry the
   * date and date_kind to restore in the same request (Undo).
   */
  async update({ params, request, workspace }: HttpContext) {
    const found = await findInWs(Todo, workspace, params.id)
    const input = await request.validateUsing(updateTodoValidator)
    const result = await updateTodo(workspace, found.id, input)
    const body = await view(result.todo)
    return result.completionId === undefined
      ? body
      : { ...body, completion_id: result.completionId }
  }

  /** POST /todos/:id/recheck: run the AI check again (also after an error). */
  async recheck({ params, workspace }: HttpContext) {
    const todo = await findInWs(Todo, workspace, params.id)
    if (!(await aiActive(workspace.id))) throw AppError.validation('The AI check is off.')
    if (todo.done) throw AppError.validation('Completed to-dos are not checked.')
    await setMatches(todo.id, markPending(todo))
    await todo.save()
    await queueTodoCheck(todo.id)
    await todo.refresh()
    return view(todo)
  }

  /** POST /todos/:id/dismiss: "This is fine". Not re-flagged unless the text changes. */
  async dismiss({ params, workspace }: HttpContext) {
    const todo = await findInWs(Todo, workspace, params.id)
    todo.merge({ alignmentStatus: 'dismissed', alignmentReason: null, alignmentSource: null })
    await todo.save()
    await setMatches(todo.id, [])
    return view(todo)
  }

  /** DELETE /todos/:id. Its past completions stay counted (todo_id → null). */
  async destroy({ params, response, workspace }: HttpContext) {
    const todo = await findInWs(Todo, workspace, params.id)
    await todo.delete()
    return response.noContent()
  }
}

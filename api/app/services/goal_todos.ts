import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type Goal from '#models/goal'
import Todo from '#models/todo'

/**
 * The open to-dos that go with a goal when it's archived or deleted: still
 * on the list (or in Someday), linked to this goal and to no other active
 * goal. Completed and off-track ones are history and stay. Only an active
 * goal takes its to-dos (to-dos only show links to active goals).
 *
 * Read this before the goal leaves the active list: archiving releases its
 * manual links and the AI re-check may then replace the rest.
 */
export async function soleTodoIds(goal: Goal, trx?: TransactionClientContract) {
  if (goal.status !== 'active') return []
  const rows = await Todo.query({ client: trx })
    .where('workspace_id', goal.workspaceId)
    .where('done', false)
    .where('off_track', false)
    .whereExists((q) =>
      q
        .from('todo_matches')
        .whereColumn('todo_matches.todo_id', 'todos.id')
        .where('todo_matches.target_type', 'goal')
        .where('todo_matches.target_id', goal.id)
    )
    .whereNotExists((q) =>
      q
        .from('todo_matches')
        .join('goals', 'goals.id', 'todo_matches.target_id')
        .whereColumn('todo_matches.todo_id', 'todos.id')
        .where('todo_matches.target_type', 'goal')
        .whereNot('todo_matches.target_id', goal.id)
        .where('goals.status', 'active')
    )
    .select('id')
  return rows.map((r) => r.id)
}

/** Delete those to-dos. Their past completions stay counted (todo_id → null). */
export async function deleteTodos(ids: number[], trx?: TransactionClientContract) {
  if (ids.length === 0) return
  await (trx ?? db).from('todos').whereIn('id', ids).delete()
}

import { DateTime } from 'luxon'
import type { Infer } from '@vinejs/vine/types'
import AppError from '#exceptions/app_error'
import Goal from '#models/goal'
import Note from '#models/note'
import Todo from '#models/todo'
import Workspace from '#models/workspace'
import { queueTodoCheck } from '#services/alignment/triggers'
import { activeGoalCount } from '#services/goal_limit'
import { setMatches } from '#services/matches'
import { bottomPosition, inLists, topPosition } from '#services/ordering'
import { inWs } from '#services/scoped'
import { openTodosOf, todosList } from '#services/todo_update'
import type { confirmNoteSortValidator } from '#validators/note'

export type NoteSortConfirm = Infer<typeof confirmNoteSortValidator>

/** The note kept parking-lot lines go into (made at the top of Notes if missing). */
export const PARKING_LOT = 'Parking lot'

/**
 * Save what the person kept on the Review screen, in one transaction:
 * - to-dos at the end of the list, linked by hand to their goal (no AI
 *   check); one without a goal gets the usual check, as a typed one would;
 * - new goals, active while there are open slots, archived beyond the
 *   focus limit (so the limit is never broken);
 * - parking-lot lines appended to the "Parking lot" note.
 * The source note isn't touched.
 */
export async function confirmNoteSort(ws: Workspace, input: NoteSortConfirm, aiOn: boolean) {
  const todosIn = input.todos ?? []
  const goalsIn = input.goals ?? []
  const parkIn = input.parking ?? []
  const lists = [todosList(ws), `goals:${ws.id}`, `notes:${ws.id}`]

  const result = await inLists(lists, async (trx) => {
    // — goals: open slots first, the rest archived —
    const locked = await Workspace.query({ client: trx })
      .where('id', ws.id)
      .forUpdate()
      .firstOrFail()
    let slots = Math.max(0, locked.focusLimit - (await activeGoalCount(ws.id, trx)))
    let archived = 0
    for (const { title } of goalsIn) {
      const active = slots > 0
      if (active) slots--
      else archived++
      await Goal.create(
        {
          workspaceId: ws.id,
          title,
          details: '',
          status: active ? 'active' : 'archived',
          position: active
            ? await bottomPosition(() => inWs(Goal, ws).where('status', 'active'), trx)
            : await bottomPosition(() => inWs(Goal, ws), trx),
        },
        { client: trx }
      )
    }

    // — to-dos: at the end, in the Review's order —
    const goalIds = [...new Set(todosIn.flatMap((t) => (t.goal_id ? [t.goal_id] : [])))]
    if (goalIds.length) {
      const active = await inWs(Goal, ws, trx).whereIn('id', goalIds).where('status', 'active')
      if (active.length !== goalIds.length) throw AppError.validation('Pick an active goal.')
    }
    const toCheck: number[] = []
    for (const { title, goal_id: goalId } of todosIn) {
      const linked = !!goalId
      const row = await Todo.create(
        {
          workspaceId: ws.id,
          title,
          notes: '',
          date: null,
          dateKind: 'soft',
          recurring: false,
          position: await bottomPosition(openTodosOf(ws), trx),
          done: false,
          alignmentStatus: linked ? 'aligned' : aiOn ? 'pending' : null,
          alignmentSource: linked ? 'manual' : null,
          checkedAt: linked ? DateTime.now() : null,
        },
        { client: trx }
      )
      if (linked) await setMatches(row.id, [{ id: goalId!, confidence: null }], trx)
      else if (aiOn) toCheck.push(row.id)
    }

    // — parking lot —
    let parkingNoteId: number | null = null
    if (parkIn.length) {
      const lines = parkIn.map((p) => p.title).join('\n')
      const note = await inWs(Note, ws, trx).where('title', PARKING_LOT).orderBy('position').first()
      if (note) {
        const body = note.body.trimEnd()
        note.body = body ? `${body}\n${lines}` : lines
        await note.useTransaction(trx).save()
        parkingNoteId = note.id
      } else {
        const made = await Note.create(
          {
            workspaceId: ws.id,
            title: PARKING_LOT,
            body: lines,
            position: await topPosition(() => inWs(Note, ws), trx),
          },
          { client: trx }
        )
        parkingNoteId = made.id
      }
    }

    return { archived, toCheck, parkingNoteId }
  })

  for (const id of result.toCheck) await queueTodoCheck(id)
  return {
    todos: todosIn.length,
    goals: goalsIn.length,
    archived_goals: result.archived,
    parking: parkIn.length,
    parking_note_id: result.parkingNoteId,
  }
}

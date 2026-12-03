import { activeOf } from './goals'
import type { NewTodo } from './todos'
import type { DateKind, Goal } from './types'

/** A new to-do's options, chosen before it's added. */
export type TodoDraft = {
  goalId: number | null
  /** 'YYYY-MM-DD', or '' for none. */
  date: string
  kind: DateKind
  recurring: boolean
  notes: string
}

export const EMPTY_DRAFT: TodoDraft = { goalId: null, date: '', kind: 'soft', recurring: false, notes: '' }

/** What useAddTodo takes for this title and these options. */
export function draftToNewTodo(
  title: string,
  draft: TodoDraft,
  goals: Goal[] | undefined
): Omit<NewTodo, 'tempId' | 'at'> {
  const goal = activeOf(goals).find((g) => g.id === draft.goalId)
  return {
    title,
    ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
    ...(goal ? { goal: { id: goal.id, title: goal.title } } : {}),
    // Repeating to-dos have no date.
    ...(draft.recurring ? { recurring: true } : draft.date ? { date: draft.date, date_kind: draft.kind } : {}),
  }
}

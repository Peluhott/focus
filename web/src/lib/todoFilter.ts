import { createContext, useContext } from 'react'
import { activeOf, useGoals } from './goals'
import type { Todo } from './types'

/**
 * The To-dos goal filter (layout handoff 2a): every to-do, one active
 * goal's, or those linked to none. It's set from the sidebar and read by
 * the To-dos page; the state lives in the Shell, so switching workspace
 * resets it to 'all'.
 */
export type GoalFilter = 'all' | 'none' | number

export const matchesFilter = (t: Todo, f: GoalFilter) =>
  f === 'all' ? true : f === 'none' ? t.matches.length === 0 : t.matches.some((m) => m.id === f)

export const TodoFilterContext = createContext<{
  filter: GoalFilter
  setFilter: (f: GoalFilter) => void
}>({ filter: 'all', setFilter: () => {} })

/** The filter in effect: a goal that's no longer active falls back to 'all'. */
export function useGoalFilter(): [GoalFilter, (f: GoalFilter) => void] {
  const { filter, setFilter } = useContext(TodoFilterContext)
  const { data: goals } = useGoals()
  const effective =
    typeof filter === 'number' && !activeOf(goals).some((g) => g.id === filter) ? 'all' : filter
  return [effective, setFilter]
}

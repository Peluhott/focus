import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { del, fetchAll, patch, post } from './api'
import { isTemp, useOptimisticMutation } from './optimistic'
import { deferDelete, useVisible } from './pendingDeletes'
import { settingsKey, useAiOn } from './settings'
import { watchingRecheck } from './recheckWatch'
import { offTrackKey } from './backlog'
import { bumpDoneToday, bumpStats, doneTodayKey, goalIdsOf, statsKey } from './stats'
import type { LinkTarget, Placement, Todo } from './types'

export const todosKey = ['todos'] as const
const key = () => todosKey

/** Open to-dos, in your order. */
export function useTodos() {
  const select = useVisible<Todo>('todo')
  return useQuery({ queryKey: todosKey, queryFn: () => fetchAll<Todo>('/todos'), select })
}

/** What a new to-do can start with (the add field's options). */
export type NewTodo = {
  tempId: number
  title: string
  notes?: string
  date?: string | null
  date_kind?: Todo['date_kind']
  recurring?: boolean
  /** Linked by hand to this active goal from the start. */
  goal?: LinkTarget | null
  /** 'end' appends it (Quick add); otherwise it goes on top. */
  at?: 'top' | 'end'
}

export function useAddTodo() {
  return useOptimisticMutation<Todo, NewTodo, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ title, notes, date, date_kind, recurring, goal, at }) =>
      post<Todo>('/todos', {
        title,
        ...(at === 'end' ? { at } : {}),
        ...(notes ? { notes } : {}),
        ...(recurring ? { recurring: true } : date ? { date, date_kind: date_kind ?? 'soft' } : {}),
        ...(goal ? { matched_goal_id: goal.id } : {}),
      }),
    apply: (old, { tempId, title, notes, date, date_kind, recurring, goal, at }) => {
      const todo: Todo = {
        id: tempId,
        title,
        notes: notes ?? '',
        date: recurring ? null : (date ?? null),
        date_kind: !recurring && date ? (date_kind ?? 'soft') : 'soft',
        someday_at: null,
        position: '',
        done: false,
        done_at: null,
        alignment_status: goal ? 'aligned' : null,
        alignment_reason: null,
        alignment_source: goal ? 'manual' : null,
        matches: goal ? [{ type: 'goal', id: goal.id, title: goal.title, confidence: null }] : [],
        match_level: goal ? 'one' : 'none',
        recurring: !!recurring,
        completion_count: 0,
        last_completed_at: null,
      }
      return at === 'end' ? [...old, todo] : [todo, ...old]
    },
    settle: (old, todo, { tempId }) => old.map((t) => (t.id === tempId ? todo : t)),
    // A dated to-do shows on the calendar.
    alsoInvalidate: (v) => (v.date && !v.recurring ? [['calendar']] : []),
  })
}

export type TodoPatch = Partial<Pick<Todo, 'title' | 'notes' | 'date' | 'date_kind' | 'recurring'>>

/** The AI result is cleared while a check runs (spec: "nothing while checking"). */
const CHECKING: Pick<
  Todo,
  'alignment_status' | 'alignment_reason' | 'alignment_source' | 'matches' | 'match_level'
> = {
  alignment_status: 'pending',
  alignment_reason: null,
  alignment_source: null,
  matches: [],
  match_level: 'none',
}

export function useUpdateTodo() {
  const aiOn = useAiOn()
  return useOptimisticMutation<Todo, { id: number; patch: TodoPatch }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ id, patch: body }) => patch<Todo>(`/todos/${id}`, body),
    apply: (old, { id, patch: body }) =>
      old.map((t) => {
        if (t.id !== id) return t
        // New text re-runs the check, unless the to-do is linked by hand.
        const recheck =
          aiOn &&
          t.alignment_source !== 'manual' &&
          ((body.title !== undefined && body.title !== t.title) ||
            (body.notes !== undefined && body.notes !== t.notes))
        // Repeat on: the date goes (repeating to-dos have no date).
        const next: Todo = { ...t, ...body, ...(body.recurring ? { date: null } : {}), ...(recheck ? CHECKING : {}) }
        // A cleared date is soft again (same rule as the server).
        if (next.date === null) next.date_kind = 'soft'
        return next
      }),
  })
}

/** "This is fine": the flag goes away until the text changes. */
export function useDismissTodo() {
  return useOptimisticMutation<Todo, { id: number }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ id }) => post<Todo>(`/todos/${id}/dismiss`),
    apply: (old, { id }) =>
      old.map((t) =>
        t.id === id
          ? { ...t, alignment_status: 'dismissed', alignment_reason: null, matches: [], match_level: 'none' }
          : t
      ),
  })
}

/** Ask the AI again (the "retry" link after an error). */
export function useRecheckTodo() {
  return useOptimisticMutation<Todo, { id: number }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ id }) => post<Todo>(`/todos/${id}/recheck`),
    apply: (old, { id }) => old.map((t) => (t.id === id ? { ...t, ...CHECKING } : t)),
  })
}

/**
 * "Link to…": pin a to-do to a goal by hand; the AI never overwrites it.
 * `target: null` removes the link and hands it back to the AI.
 */
export function useLinkTodo() {
  const aiOn = useAiOn()
  return useOptimisticMutation<Todo, { id: number; target: LinkTarget | null }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ id, target }) =>
      patch<Todo>(`/todos/${id}`, { matched_goal_id: target?.id ?? null }),
    apply: (old, { id, target }) =>
      old.map((t) => {
        if (t.id !== id) return t
        if (!target) {
          return aiOn
            ? { ...t, ...CHECKING }
            : { ...t, ...CHECKING, alignment_status: null }
        }
        return {
          ...t,
          alignment_status: 'aligned',
          alignment_source: 'manual',
          alignment_reason: null,
          matches: [{ type: 'goal', id: target.id, title: target.title, confidence: null }],
          // The server works out the level from the number of active goals.
          match_level: t.match_level === 'none' ? 'one' : t.match_level,
        }
      }),
  })
}

/** A change of yours is on its way to the server. */
const editing = (qc: QueryClient) => qc.isMutating({ mutationKey: ['focus-mutation'] }) > 0

/** Polling while a to-do shows "checking": 2 s, slowing to 10 s, given up after 2 min. */
const PENDING_FIRST_MS = 2_000
const PENDING_MAX_MS = 10_000
const PENDING_GIVE_UP_MS = 2 * 60_000
/** While a background re-check may land (recheckWatch). */
const WATCH_EVERY_MS = 5_000
/** Coming back to the tab refetches if the list is older than this. */
const FOCUS_STALE_MS = 30_000

/**
 * Refresh the list only when a result may have changed: while any to-do
 * shows "checking" (backing off, and giving up if the worker seems stuck),
 * and for a minute around a background re-check after goal changes. Coming
 * back to the tab refetches a list that's gone stale (other tabs, devices,
 * a check that outlasted the polling). Skips a beat while you're editing,
 * so a refresh never lands between your change and the server's answer.
 */
export function useAlignmentPolling(todos: Todo[] | undefined) {
  const aiOn = useAiOn()
  const qc = useQueryClient()
  const pendingKey = (todos ?? [])
    .filter((t) => t.alignment_status === 'pending')
    .map((t) => t.id)
    .sort((a, b) => a - b)
    .join(',')

  // A check that ends in "error" may have hit an AI spend cap: refresh
  // settings so the notice (ai_limit) shows without waiting for staleTime.
  const pendingIds = useRef(new Set<number>())
  useEffect(() => {
    if (!todos) return
    const failed = todos.some((t) => t.alignment_status === 'error' && pendingIds.current.has(t.id))
    pendingIds.current = new Set(todos.filter((t) => t.alignment_status === 'pending').map((t) => t.id))
    if (failed) void qc.invalidateQueries({ queryKey: settingsKey })
  }, [todos, qc])

  // Starts over whenever the set of checking to-dos changes (a result came
  // in, or a new check started), so the 2 s pace is back for fresh checks.
  useEffect(() => {
    if (!aiOn) return
    const pending = pendingKey !== ''
    const started = Date.now()
    let delay = PENDING_FIRST_MS
    let due = started + delay
    const timer = setInterval(() => {
      if (document.hidden || editing(qc)) return
      const now = Date.now()
      const waiting = pending && now - started < PENDING_GIVE_UP_MS
      const watching = watchingRecheck(now)
      if ((!waiting && !watching) || now < due) return
      void qc.invalidateQueries({ queryKey: todosKey })
      delay = waiting ? Math.min(delay * 1.5, PENDING_MAX_MS) : WATCH_EVERY_MS
      due = now + delay
    }, 1_000)
    return () => clearInterval(timer)
  }, [aiOn, pendingKey, qc])

  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || editing(qc)) return
      const updated = qc.getQueryState(todosKey)?.dataUpdatedAt ?? 0
      if (Date.now() - updated > FOCUS_STALE_MS) void qc.invalidateQueries({ queryKey: todosKey })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [qc])
}

/** Check it off: it leaves the list (Undo puts it back with useReopenTodo). */
/**
 * A red (unaligned) to-do that's checked off goes to the off-track backlog
 * instead of being completed. Same rule as the server: AI on and red.
 */
export const goesOffTrack = (todo: Todo, aiOn: boolean) =>
  aiOn && todo.alignment_status === 'unaligned'

/**
 * Check it off. With the AI on, a completion counts toward the climb
 * ("Focus so far"); a red to-do moves to the off-track backlog instead.
 */
export function useCompleteTodo() {
  const aiOn = useAiOn()
  return useOptimisticMutation<Todo, { todo: Todo }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ todo }) => patch<Todo>(`/todos/${todo.id}`, { done: true }),
    apply: (old, { todo }) => old.filter((t) => t.id !== todo.id),
    alsoApply: (qc, { todo }) => {
      if (aiOn && !goesOffTrack(todo, aiOn)) bumpStats(qc, goalIdsOf(todo), 1)
    },
    // "Done today" already went up on the tick (TodoRow).
    alsoInvalidate: () => [statsKey, offTrackKey, doneTodayKey],
  })
}

/**
 * Undo a check-off. A recurring to-do that went off-track comes back as
 * recurring (it stopped repeating when it moved).
 */
export function useReopenTodo() {
  const aiOn = useAiOn()
  return useOptimisticMutation<Todo, { todo: Todo; index: number }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ todo }) =>
      patch<Todo>(`/todos/${todo.id}`, todo.recurring ? { done: false, recurring: true } : { done: false }),
    apply: (old, { todo, index }) => {
      const next = old.filter((t) => t.id !== todo.id)
      next.splice(Math.min(index, next.length), 0, todo)
      return next
    },
    alsoApply: (qc, { todo }) => {
      if (aiOn && !goesOffTrack(todo, aiOn)) bumpStats(qc, goalIdsOf(todo), -1)
      if (!goesOffTrack(todo, aiOn)) bumpDoneToday(qc, -1)
    },
    alsoInvalidate: () => [statsKey, offTrackKey, doneTodayKey],
  })
}

export function useMoveTodo() {
  return useOptimisticMutation<Todo, { id: number; placement: Placement; order: Todo[] }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ id, placement }) => patch<Todo>(`/todos/${id}`, placement),
    apply: (_old, { order }) => order,
  })
}

/**
 * Delete with Undo (UNDO.md): gone now, sent when the toast ends. Undo
 * puts the same to-do back where it was.
 */
export function useDeleteTodo() {
  const qc = useQueryClient()
  return (todo: Todo) => {
    if (isTemp(todo.id)) {
      qc.setQueryData<Todo[]>(todosKey, (old) => old?.filter((t) => t.id !== todo.id))
      return
    }
    deferDelete(qc, {
      kind: 'todo',
      id: todo.id,
      title: todo.title,
      lists: [todosKey],
      commit: () => del(`/todos/${todo.id}`),
      afterCommit: () => qc.invalidateQueries({ queryKey: ['calendar'] }),
    })
  }
}

/** Local "YYYY-MM-DD" of a timestamp, to compare with today. */
const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "✓ today": a recurring to-do checked off today (local date). */
export const doneToday = (todo: Todo, today: string) =>
  !!todo.last_completed_at && localDay(todo.last_completed_at) === today

/**
 * Check off a recurring to-do: logs one completion and leaves it in place.
 * The count, "✓ today" and the climb update at once; the response carries
 * completion_id for Undo.
 */
export function useLogCompletion() {
  const aiOn = useAiOn()
  return useOptimisticMutation<Todo, { todo: Todo }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ todo }) => patch<Todo>(`/todos/${todo.id}`, { done: true }),
    apply: (old, { todo }) =>
      old.map((t) =>
        t.id === todo.id
          ? { ...t, completion_count: t.completion_count + 1, last_completed_at: new Date().toISOString() }
          : t
      ),
    settle: (old, saved) => old.map((t) => (t.id === saved.id ? { ...t, ...saved } : t)),
    alsoApply: (qc, { todo }) => {
      if (aiOn) bumpStats(qc, goalIdsOf(todo), 1)
      bumpDoneToday(qc, 1)
    },
    alsoInvalidate: () => [statsKey, doneTodayKey],
  })
}

/** Undo a recurring check-off: DELETE /completions/:id and restore the row. */
export function useUndoCompletion() {
  const aiOn = useAiOn()
  return useOptimisticMutation<void, { todo: Todo; completionId: number }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ completionId }) => del(`/completions/${completionId}`),
    apply: (old, { todo }) =>
      old.map((t) =>
        t.id === todo.id
          ? { ...t, completion_count: todo.completion_count, last_completed_at: todo.last_completed_at }
          : t
      ),
    alsoApply: (qc, { todo }) => {
      if (aiOn) bumpStats(qc, goalIdsOf(todo), -1)
      bumpDoneToday(qc, -1)
    },
    alsoInvalidate: () => [statsKey, doneTodayKey],
  })
}

/** Someday: the to-dos you let go (Catch up's "Let it go"), in list order. */
export const somedayKey = ['someday'] as const

export function useSomeday() {
  const select = useVisible<Todo>('todo')
  return useQuery({ queryKey: somedayKey, queryFn: () => fetchAll<Todo>('/todos?someday=true'), select })
}

/** Put `todo` into a list in position order (the server's order for open to-dos). */
function byPosition(list: Todo[], todo: Todo): Todo[] {
  const next = list.filter((t) => t.id !== todo.id)
  const at = next.findIndex((t) => !isTemp(t.id) && t.position > todo.position)
  next.splice(at < 0 ? next.length : at, 0, todo)
  return next
}

/**
 * "Let it go": the to-do leaves the list (and Catch up) for Someday. Not
 * done, not deleted; its date is cleared and its position kept, so it can
 * come back where it was.
 */
export function useLetGo() {
  const qc = useQueryClient()
  return useOptimisticMutation<Todo, { todo: Todo }, Todo[]>({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ todo }) => patch<Todo>(`/todos/${todo.id}`, { someday: true }),
    apply: (old, { todo }) => old.filter((t) => t.id !== todo.id),
    alsoApply: (_qc, { todo }) => {
      const gone: Todo = { ...todo, date: null, date_kind: 'soft', someday_at: new Date().toISOString() }
      qc.setQueryData<Todo[]>(somedayKey, (old) => (old ? byPosition(old, gone) : old))
    },
    alsoInvalidate: () => [somedayKey, ['calendar']],
  })
}

/**
 * Back from Someday to its old spot in the list. `date`/`date_kind` restore
 * what it had (Undo of "Let it go"); otherwise it comes back with no date.
 * With the AI on it's checked again (Someday isn't re-checked while there).
 */
export function useBackToList() {
  const aiOn = useAiOn()
  const qc = useQueryClient()
  return useOptimisticMutation<
    Todo,
    { todo: Todo; date?: string | null; date_kind?: Todo['date_kind'] },
    Todo[]
  >({
    scope: 'todos',
    queryKey: key,
    mutationFn: ({ todo, date, date_kind }) =>
      patch<Todo>(`/todos/${todo.id}`, {
        someday: false,
        ...(date ? { date, date_kind: date_kind ?? 'soft' } : {}),
      }),
    apply: (old, { todo, date, date_kind }) => {
      const recheck = aiOn && todo.alignment_source !== 'manual' && todo.alignment_status !== 'dismissed'
      const back: Todo = {
        ...todo,
        someday_at: null,
        date: date ?? null,
        date_kind: date ? (date_kind ?? 'soft') : 'soft',
        ...(recheck ? CHECKING : {}),
      }
      return byPosition(old, back)
    },
    alsoApply: (_qc, { todo }) => {
      qc.setQueryData<Todo[]>(somedayKey, (old) => old?.filter((t) => t.id !== todo.id))
    },
    alsoInvalidate: () => [somedayKey, ['calendar']],
  })
}

/** Delete from Someday, with Undo (sent when the toast ends). */
export function useDeleteSomeday() {
  const qc = useQueryClient()
  return (todo: Todo) =>
    deferDelete(qc, {
      kind: 'todo',
      id: todo.id,
      title: todo.title,
      lists: [somedayKey],
      commit: () => del(`/todos/${todo.id}`),
    })
}

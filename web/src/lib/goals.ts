import { useCallback } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { del, fetchAll, patch, post } from './api'
import { deferDelete, flushPendingDeletes, hideItems, isHidden, useHiddenVersion } from './pendingDeletes'
import { expectRecheck } from './recheckWatch'
import { rootClient } from './queryClient'
import { reorder, useOptimisticMutation } from './optimistic'
import { projectsRootKey } from './projects'
import { showToast } from './toast'
import { somedayKey, todosKey } from './todos'
import type { Goal, GoalStatus, Placement, Settings, SubGoal, Todo, WorkspaceInfo } from './types'
import { useWorkspace } from './workspace'
import { patchWorkspaceInList, useCurrentWorkspaceInfo, workspacesKey } from './workspaces'

export const goalsKey = ['goals'] as const
const key = () => goalsKey
const alsoProjects = () => [projectsRootKey]

/** Every goal (active, completed, archived) with its sub-goals. */
export function useGoals() {
  const v = useHiddenVersion()
  // Goals and sub-goals whose delete is waiting on its Undo stay out of view.
  const select = useCallback(
    (list: Goal[]) =>
      list
        .filter((g) => !isHidden('goal', g.id))
        .map((g) =>
          g.sub_goals.some((s) => isHidden('subgoal', s.id))
            ? { ...g, sub_goals: g.sub_goals.filter((s) => !isHidden('subgoal', s.id)) }
            : g
        ),
    [v]
  )
  return useQuery({ queryKey: goalsKey, queryFn: () => fetchAll<Goal>('/goals'), select })
}

export const activeOf = (goals: Goal[] | undefined) =>
  (goals ?? []).filter((g) => g.status === 'active')

export function useCreateGoal() {
  return useOptimisticMutation<Goal, { tempId: number; title: string }, Goal[]>({
    scope: 'goals',
    queryKey: key,
    mutationFn: async ({ title }) => {
      // A goal deleted a moment ago still counts toward the limit until it's sent.
      await flushPendingDeletes('goal')
      return post<Goal>('/goals', { title })
    },
    apply: (old, { tempId, title }) => [
      ...old,
      {
        id: tempId,
        title,
        status: 'active',
        position: '',
        completed_at: null,
        sub_goals: [],
        projects_count: 0,
      },
    ],
    settle: (old, goal, { tempId }) => old.map((g) => (g.id === tempId ? goal : g)),
    onSuccess: expectRecheck,
  })
}

export function useUpdateGoal() {
  return useOptimisticMutation<
    Goal,
    { id: number; patch: Partial<Pick<Goal, 'title'>> },
    Goal[]
  >({
    scope: 'goals',
    queryKey: key,
    mutationFn: ({ id, patch: body }) => patch<Goal>(`/goals/${id}`, body),
    apply: (old, { id, patch: body }) => old.map((g) => (g.id === id ? { ...g, ...body } : g)),
    alsoInvalidate: alsoProjects,
  })
}

export function useMoveGoal() {
  return useOptimisticMutation<Goal, { id: number; placement: Placement; order: Goal[] }, Goal[]>({
    scope: 'goals',
    queryKey: key,
    mutationFn: ({ id, placement }) => patch<Goal>(`/goals/${id}`, placement),
    apply: (old, { order }) => reorder(old, order),
  })
}

type StatusAction = 'complete' | 'archive' | 'restore'
const NEXT_STATUS: Record<StatusAction, GoalStatus> = {
  complete: 'completed',
  archive: 'archived',
  restore: 'active',
}

/** Complete, archive or restore. A restored goal goes to the bottom of the active list. */
export function useSetGoalStatus() {
  return useOptimisticMutation<Goal, { id: number; action: StatusAction }, Goal[]>({
    scope: 'goals',
    queryKey: key,
    mutationFn: async ({ id, action }) => {
      if (action === 'restore') await flushPendingDeletes('goal')
      // The web deletes an archived goal's to-dos itself, when its Undo ends.
      return post<Goal>(`/goals/${id}/${action}`, action === 'archive' ? { keep_todos: true } : undefined)
    },
    apply: (old, { id, action }) => {
      const goal = old.find((g) => g.id === id)
      if (!goal) return old
      const updated = { ...goal, status: NEXT_STATUS[action] }
      return [...old.filter((g) => g.id !== id), updated]
    },
    alsoInvalidate: alsoProjects,
    onSuccess: expectRecheck,
  })
}

/**
 * The open to-dos that go with an active goal when it's archived or
 * deleted: linked to it and to no other active goal (the server's rule,
 * services/goal_todos.ts), from the list and Someday caches.
 */
function soleTodosOf(qc: QueryClient, goalId: number) {
  const lists = [qc.getQueryData<Todo[]>(todosKey), qc.getQueryData<Todo[]>(somedayKey)]
  return lists
    .flatMap((l) => l ?? [])
    .filter((t) => !t.done && t.matches.length === 1 && t.matches[0].id === goalId)
    .map((t) => t.id)
}

/** Take deleted to-dos out of the caches that list them. */
function dropTodos(qc: QueryClient, ids: number[]) {
  if (ids.length === 0) return
  const gone = new Set(ids)
  for (const k of [todosKey, somedayKey]) {
    qc.setQueryData<Todo[]>(k, (old) => old?.filter((t) => !gone.has(t.id)))
  }
  qc.invalidateQueries({ queryKey: ['calendar'] })
}

const todosNote = (n: number) =>
  n === 0 ? undefined : `${n} ${n === 1 ? 'to-do' : 'to-dos'} linked only to it went with it.`

/**
 * Delete with Undo (UNDO.md): gone now, sent when the toast ends. An
 * active goal's to-dos linked only to it go too (the server deletes them
 * with it); they're hidden while the Undo waits.
 */
export function useDeleteGoal() {
  const qc = useQueryClient()
  return (goal: Goal) => {
    const ids = goal.status === 'active' ? soleTodosOf(qc, goal.id) : []
    const show = hideItems('todo', ids)
    deferDelete(qc, {
      kind: 'goal',
      id: goal.id,
      title: goal.title,
      lists: [goalsKey],
      commit: () => del(`/goals/${goal.id}`),
      afterCommit: () => {
        dropTodos(qc, ids)
        show()
        if (goal.status === 'active') expectRecheck()
        qc.invalidateQueries({ queryKey: projectsRootKey })
        qc.invalidateQueries({ queryKey: todosKey })
        qc.invalidateQueries({ queryKey: somedayKey })
      },
      afterUndo: show,
    })
  }
}

/** The key of an archive's waiting to-do deletes (Restore in the archive undoes it). */
export const archiveKey = (goalId: number) => `archive:${goalId}`

/**
 * Archive with Undo. The goal is archived at once; its to-dos linked only
 * to it are hidden now and deleted when the toast ends. Undo restores the
 * goal (if there's room under the limit) and brings them back.
 */
export function useArchiveGoal() {
  const qc = useQueryClient()
  const setStatus = useSetGoalStatus()
  const snapshot = useLimitSnapshot()
  return (goal: Goal) => {
    const ids = new Set(soleTodosOf(qc, goal.id))
    const shows = [hideItems('todo', [...ids])]
    const showAll = () => shows.forEach((s) => s())
    let state: 'waiting' | 'undone' | 'sent' = 'waiting'
    // The server also lists the ones this tab hasn't loaded (Someday).
    const archived = setStatus
      .mutateAsync({ id: goal.id, action: 'archive' })
      .then((res) => {
        const more = ((res as { sole_todo_ids?: number[] }).sole_todo_ids ?? []).filter((id) => !ids.has(id))
        more.forEach((id) => ids.add(id))
        if (state === 'waiting') shows.push(hideItems('todo', more))
        return true
      })
      .catch(() => false)

    async function commit() {
      if (state !== 'waiting') return
      state = 'sent'
      if (!(await archived)) {
        showAll()
        return
      }
      const results = await Promise.allSettled([...ids].map((id) => del(`/todos/${id}`)))
      dropTodos(
        qc,
        [...ids].filter((_, i) => results[i].status === 'fulfilled')
      )
      showAll()
      if (results.some((r) => r.status === 'rejected')) {
        qc.invalidateQueries({ queryKey: todosKey })
        showToast("Couldn't remove some of its to-dos.")
      }
    }

    function undo() {
      const now = snapshot()
      if (now.active >= now.limit) {
        // The goal stays archived, so its to-dos still go.
        void commit()
        showToast("Can't undo: you're at your limit.")
        return
      }
      if (state !== 'waiting') return
      state = 'undone'
      showAll()
      setStatus.mutate({ id: goal.id, action: 'restore' })
    }

    showToast('Goal archived', undo, {
      sub: todosNote(ids.size),
      commit,
      key: archiveKey(goal.id),
    })
  }
}

// — sub-goals: edited inside the goals cache —

const withSubs = (old: Goal[], goalId: number, fn: (subs: SubGoal[]) => SubGoal[]) =>
  old.map((g) => (g.id === goalId ? { ...g, sub_goals: fn(g.sub_goals) } : g))

export function useAddSubGoal() {
  return useOptimisticMutation<SubGoal, { goalId: number; tempId: number; title: string }, Goal[]>({
    scope: 'goals',
    queryKey: key,
    mutationFn: ({ goalId, title }) => post<SubGoal>(`/goals/${goalId}/subgoals`, { title }),
    apply: (old, { goalId, tempId, title }) =>
      withSubs(old, goalId, (subs) => [
        ...subs,
        { id: tempId, goal_id: goalId, title, done: false, position: '' },
      ]),
    settle: (old, sub, { goalId, tempId }) =>
      withSubs(old, goalId, (subs) => subs.map((s) => (s.id === tempId ? sub : s))),
    onSuccess: expectRecheck,
  })
}

export function useUpdateSubGoal() {
  return useOptimisticMutation<
    SubGoal,
    { goalId: number; id: number; patch: Partial<Pick<SubGoal, 'title' | 'done'>> },
    Goal[]
  >({
    scope: 'goals',
    queryKey: key,
    mutationFn: ({ id, patch: body }) => patch<SubGoal>(`/subgoals/${id}`, body),
    apply: (old, { goalId, id, patch: body }) =>
      withSubs(old, goalId, (subs) => subs.map((s) => (s.id === id ? { ...s, ...body } : s))),
  })
}

export function useMoveSubGoal() {
  return useOptimisticMutation<
    SubGoal,
    { goalId: number; id: number; placement: Placement; order: SubGoal[] },
    Goal[]
  >({
    scope: 'goals',
    queryKey: key,
    mutationFn: ({ id, placement }) => patch<SubGoal>(`/subgoals/${id}`, placement),
    apply: (old, { goalId, order }) => withSubs(old, goalId, () => order),
  })
}

export function useDeleteSubGoal() {
  const qc = useQueryClient()
  const remove = (goalId: number, id: number) => {
    let index = -1
    let sub: SubGoal | undefined
    qc.setQueryData<Goal[]>(goalsKey, (old) =>
      old
        ? withSubs(old, goalId, (subs) => {
            index = subs.findIndex((s) => s.id === id)
            sub = subs[index]
            return subs.filter((s) => s.id !== id)
          })
        : old
    )
    return () => {
      if (!sub || index < 0) return
      const back = sub
      qc.setQueryData<Goal[]>(goalsKey, (old) =>
        old
          ? withSubs(old, goalId, (subs) => {
              if (subs.some((s) => s.id === id)) return subs
              const next = [...subs]
              next.splice(Math.min(index, next.length), 0, back)
              return next
            })
          : old
      )
    }
  }
  return (sub: SubGoal) =>
    deferDelete(qc, {
      kind: 'subgoal',
      id: sub.id,
      title: sub.title,
      remove: () => remove(sub.goal_id, sub.id),
      commit: () => del(`/subgoals/${sub.id}`),
      afterCommit: expectRecheck,
    })
}

// — focus limit (per workspace, kept in the root workspace list) —

/** This workspace's goal limit (3 until the list has loaded). */
export function useFocusLimit(): 3 | 5 | 7 {
  return useCurrentWorkspaceInfo()?.focus_limit ?? 3
}

/**
 * PATCH /settings { focus_limit } for the current workspace. Optimistic on
 * the workspace list; resolves with the settings (suggestion_run_id when raised).
 */
export function useSetFocusLimit() {
  const { workspace } = useWorkspace()
  return useMutation(
    {
      mutationFn: ({ limit }: { limit: 3 | 5 | 7 }) =>
        patch<Settings & { suggestion_run_id: number | null }>('/settings', { focus_limit: limit }),
      onMutate: ({ limit }) => {
        const before = rootClient
          .getQueryData<WorkspaceInfo[]>(workspacesKey)
          ?.find((w) => w.id === workspace)?.focus_limit
        patchWorkspaceInList(workspace, { focus_limit: limit })
        return { before }
      },
      onError: (_e, _v, ctx) => {
        if (ctx?.before) patchWorkspaceInList(workspace, { focus_limit: ctx.before })
      },
    },
    rootClient
  )
}

/** Read the latest goals and limit at call time (for Undo callbacks). */
export function useLimitSnapshot() {
  const qc = useQueryClient()
  const { workspace } = useWorkspace()
  return () => {
    const goals = qc.getQueryData<Goal[]>(goalsKey)
    const ws = rootClient.getQueryData<WorkspaceInfo[]>(workspacesKey)?.find((w) => w.id === workspace)
    return { active: activeOf(goals).length, limit: ws?.focus_limit ?? 3 }
  }
}

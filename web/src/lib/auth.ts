import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, del, get, patch, post } from './api'
import { rootClient } from './queryClient'
import type { WorkspaceInfo } from './types'
import type { ThemePref } from './theme'
import { clearWorkspaceClients } from './workspace'
import { workspacesKey } from './workspaces'
import { flushPendingDeletes } from './pendingDeletes'

export type User = {
  id: number
  email: string
  display_name: string | null
  /** Default length of the nav-bar timer, 1–180. */
  timer_minutes: number
  /** The workspace the app opens in next time (null: the first). */
  last_workspace_id: number | null
  /** False for an account made with Google until it sets a password. */
  has_password: boolean
  /** Linked to a Google account (Sign in with Google). */
  google_connected: boolean
  /** Light / Dark / System (color rules). */
  theme: ThemePref
}

type MeResponse = { user: User; workspaces: WorkspaceInfo[] }

export const meKey = ['me'] as const

/** The signed-in user, or null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async () => {
      try {
        const me = await get<MeResponse>('/auth/me')
        rootClient.setQueryData(workspacesKey, me.workspaces)
        return me.user
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
    staleTime: Infinity,
    // The API may still be waking up (network error or a 502–504 from the proxy).
    retry: (count, e) => count < 5 && e instanceof ApiError && (e.status === 0 || e.status >= 502),
    retryDelay: 2000,
  })
}

/** Signed in: the root client knows, and every workspace starts clean. */
function signedIn({ user, workspaces }: MeResponse) {
  clearWorkspaceClients()
  rootClient.setQueryData(workspacesKey, workspaces)
  rootClient.setQueryData(meKey, user)
}

export function useLogin() {
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      post<MeResponse>('/auth/login', input),
    onSuccess: signedIn,
  })
}

/** POST /auth/signup: a new account (with Personal and Work), signed in. */
export function useSignup() {
  return useMutation({
    mutationFn: (input: { name: string; email: string; password: string }) =>
      post<MeResponse>('/auth/signup', input),
    onSuccess: signedIn,
  })
}

/** Signed out (or deleted): a full reload onto the landing page, so nothing from the session stays in memory. */
function leave() {
  clearWorkspaceClients()
  rootClient.clear()
  rootClient.setQueryData(meKey, null)
  window.location.replace('/login')
}

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      // Deletes waiting on their Undo go through before the session ends.
      await flushPendingDeletes()
      return post('/auth/logout')
    },
    onSettled: leave,
  })
}

export type AccountPatch = {
  display_name?: string
  email?: string
  current_password?: string
  new_password?: string
}

/** PATCH /account (SETTINGS.md §1). Not optimistic: the server checks the password. */
export function useUpdateAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AccountPatch) => patch<{ user: User }>('/account', input),
    onSuccess: ({ user }) => {
      qc.setQueryData(meKey, user)
      rootClient.setQueryData(meKey, user)
    },
  })
}

/**
 * DELETE /account: the account and everything in it, for good. Needs the
 * password, or `confirm: "DELETE"` for an account without one (Google).
 * Deletes still waiting on their Undo go out as the page unloads and fail
 * (signed out); the data is gone anyway.
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: (input: { password?: string; confirm?: string }) => del('/account', input),
    onSuccess: leave,
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, get, patch, post } from './api'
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

/**
 * Whether this browser was signed in last time. Lets a signed-out visitor see
 * the landing page at once instead of waiting for the API (on Render, it can
 * take up to a minute to wake) to answer GET /auth/me.
 */
const HINT = 'focus.signedIn'

export function wasSignedIn(): boolean {
  try {
    return localStorage.getItem(HINT) === '1'
  } catch {
    return false
  }
}

export function setSignedInHint(on: boolean) {
  try {
    if (on) localStorage.setItem(HINT, '1')
    else localStorage.removeItem(HINT)
  } catch {
    // Storage off: every visit just waits for /auth/me.
  }
}

/** The signed-in user, or null when signed out. */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async () => {
      try {
        const me = await get<MeResponse>('/auth/me')
        rootClient.setQueryData(workspacesKey, me.workspaces)
        setSignedInHint(true)
        return me.user
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setSignedInHint(false)
          return null
        }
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
  setSignedInHint(true)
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

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      // Deletes waiting on their Undo go through before the session ends.
      await flushPendingDeletes()
      return post('/auth/logout')
    },
    onSettled: () => {
      setSignedInHint(false)
      clearWorkspaceClients()
      rootClient.clear()
      rootClient.setQueryData(meKey, null)
      // A full reload onto the landing page: nothing from the session stays in memory.
      window.location.replace('/login')
    },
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

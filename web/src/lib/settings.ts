import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { get, patch } from './api'
import { meKey, type User } from './auth'
import { useOptimisticMutation } from './optimistic'
import { todosKey } from './todos'
import type { EmailSettings, Settings } from './types'
import { applyTheme, type ThemePref } from './theme'
import { rootClient } from './queryClient'

/** Per workspace (each workspace has its own client), so ai_enabled is this workspace's. */
export const settingsKey = ['settings'] as const

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => get<Settings>('/settings'), staleTime: 60_000 })
}

/**
 * The AI check is running in this workspace: switched on in Settings *and*
 * set up on the server. When false the UI shows no chips, flags, spinners,
 * counts or "Help me start".
 */
export function useAiOn() {
  const { data } = useSettings()
  return !!data?.ai_enabled && !!data?.ai_available
}

/**
 * Turning AI on in Work needs `acknowledged: true` (the warning dialog),
 * every time; the server records it.
 */
export function useSetAiEnabled() {
  return useOptimisticMutation<Settings, { enabled: boolean; acknowledged?: boolean }, Settings>({
    scope: 'settings',
    queryKey: () => settingsKey,
    mutationFn: ({ enabled, acknowledged }) =>
      patch<Settings>('/settings', acknowledged ? { ai_enabled: enabled, acknowledged } : { ai_enabled: enabled }),
    apply: (old, { enabled }) => ({ ...old, ai_enabled: enabled }),
    settle: (_old, saved) => saved,
    alsoInvalidate: () => [todosKey],
  })
}

/** Settings → Timer: the nav timer's default length (user level). */
export function useSetTimerMinutes() {
  return useOptimisticMutation<Settings, { minutes: number }, Settings>({
    scope: 'settings',
    queryKey: () => settingsKey,
    mutationFn: ({ minutes }) => patch<Settings>('/settings', { timer_minutes: minutes }),
    apply: (old, { minutes }) => ({ ...old, timer_minutes: minutes }),
    alsoApply: (qc, { minutes }) => {
      qc.setQueryData<User | null>(meKey, (u) => (u ? { ...u, timer_minutes: minutes } : u))
    },
  })
}

/** Settings → Emails: any of the reminder emails' on/off and send times (user level). */
export function useSetEmailSettings() {
  return useOptimisticMutation<Settings, Partial<EmailSettings>, Settings>({
    scope: 'settings',
    queryKey: () => settingsKey,
    mutationFn: (changes) => patch<Settings>('/settings', changes),
    apply: (old, changes) => ({ ...old, ...changes }),
    settle: (_old, saved) => saved,
  })
}

/** The browser's timezone, e.g. "America/New_York" (null if it can't tell). */
export function browserTimezone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

/**
 * Keep the saved timezone in step with this browser's, so reminder emails
 * go out at the right local time (they wait until one is saved).
 */
export function useSyncTimezone() {
  const qc = useQueryClient()
  const { data } = useSettings()
  const loaded = data !== undefined
  const saved = data?.timezone
  useEffect(() => {
    if (!loaded) return
    const zone = browserTimezone()
    if (!zone || zone === saved) return
    patch<Settings>('/settings', { timezone: zone })
      .then(() => qc.setQueryData<Settings>(settingsKey, (old) => (old ? { ...old, timezone: zone } : old)))
      .catch(() => {})
  }, [loaded, saved, qc])
}

/**
 * What to tell the user when a monthly AI spend cap has paused AI
 * (settings.ai_limit), or null while AI can run.
 */
export function aiLimitMessage(settings: Settings | undefined): string | null {
  if (!settings?.ai_limit) return null
  const resets = settings.ai_limit_resets_at
    ? new Date(settings.ai_limit_resets_at).toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : 'next month'
  return settings.ai_limit === 'user'
    ? `You've used this month's AI allowance. Alignment checks, hints and goal suggestions pause until ${resets}. Everything else works as usual.`
    : `AI is paused for everyone this month: Focus has used its AI budget. It's back on ${resets}. Everything else works as usual.`
}

/** Settings → Appearance: Light / Dark / System (user level). Applies at once. */
export function useSetTheme() {
  return useOptimisticMutation<Settings, { theme: ThemePref }, Settings>({
    scope: 'settings',
    queryKey: () => settingsKey,
    mutationFn: ({ theme }) => patch<Settings>('/settings', { theme }),
    apply: (old, { theme }) => ({ ...old, theme }),
    alsoApply: (qc, { theme }) => {
      applyTheme(theme)
      qc.setQueryData<User | null>(meKey, (u) => (u ? { ...u, theme } : u))
      rootClient.setQueryData<User | null>(meKey, (u) => (u ? { ...u, theme } : u))
    },
  })
}

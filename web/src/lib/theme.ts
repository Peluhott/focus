import { useEffect } from 'react'

/**
 * Light / Dark / System (color rules handoff, "State"). Saved per user
 * (users.theme, PATCH /settings) and cached here so the first paint is right:
 * index.html reads the same key before the app loads.
 */
export type ThemePref = 'light' | 'dark' | 'system'

const KEY = 'focus.theme'
const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)')

let pref: ThemePref = readCached()
/** While > 0, a signed-out marketing page holds the page in light. */
let forcedLight = 0
let listening = false

function readCached(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function resolved(): 'light' | 'dark' {
  if (forcedLight > 0) return 'light'
  if (pref === 'system') return dark()?.matches ? 'dark' : 'light'
  return pref
}

function paint() {
  document.documentElement.dataset.theme = resolved()
}

function listen() {
  if (listening) return
  listening = true
  dark()?.addEventListener?.('change', () => {
    if (pref === 'system') paint()
  })
}

/** Apply (and remember) the user's choice. */
export function applyTheme(next: ThemePref | null | undefined) {
  pref = next === 'light' || next === 'dark' ? next : 'system'
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    // Storage off: the server copy still applies once the user loads.
  }
  listen()
  paint()
}

export function currentThemePref(): ThemePref {
  return pref
}

/** Follow the system setting from the start (before the user loads). */
export function initTheme() {
  listen()
  paint()
}

/**
 * Landing and the sign-in panel stay light: their print treatments (CMYK
 * plates, multiply blends) and Google's button rules only work on paper.
 */
export function useForcedLightTheme() {
  useEffect(() => {
    forcedLight++
    paint()
    return () => {
      forcedLight--
      paint()
    }
  }, [])
}

/** Keep the page in step with the signed-in user's saved theme. */
export function useUserTheme(theme: ThemePref | null | undefined) {
  useEffect(() => {
    if (theme) applyTheme(theme)
  }, [theme])
}

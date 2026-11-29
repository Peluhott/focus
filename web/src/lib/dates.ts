import { useEffect, useState } from 'react'

/** Dates are calendar days ("YYYY-MM-DD"), compared in the viewer's local time. */

const pad = (n: number) => String(n).padStart(2, '0')
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function todayISO(): string {
  return isoOf(new Date())
}

/** "2026-11-21" → a local Date at midnight. */
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** `iso` moved by `days` calendar days. */
export function addDays(iso: string, days: number): string {
  const d = dateOf(iso)
  d.setDate(d.getDate() + days)
  return isoOf(d)
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
const daysBetween = (from: string, to: string) =>
  Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000)

const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const shortYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const weekdayShort = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
const weekdayLong = new Intl.DateTimeFormat('en-US', { weekday: 'long' })
const weekdayMonthDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

/** "2026-11-21" → "Nov 21" */
export function shortDate(iso: string): string {
  return short.format(dateOf(iso))
}

/** "Nov 21", or "Nov 21, 2027" when it's not this year. */
const shortDateMaybeYear = (iso: string) => {
  const d = dateOf(iso)
  return d.getFullYear() === new Date().getFullYear() ? short.format(d) : shortYear.format(d)
}

/** A day before today. Never called "overdue" (catch-up handoff, copy rules). */
export function isPast(iso: string, today: string): boolean {
  return iso < today
}

/** Hard deadline, today or later: "Due today", "Due tomorrow", "Due Tue, Dec 1". */
export function hardLabel(iso: string, today: string): string {
  const days = daysBetween(today, iso)
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due ${weekdayMonthDay.format(dateOf(iso))}`
}

/** Soft target, today or later: "today", "tomorrow", "Thu" (this week), "Dec 12". */
export function softLabel(iso: string, today: string): string {
  const days = daysBetween(today, iso)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days <= 6) return weekdayShort.format(dateOf(iso))
  return shortDateMaybeYear(iso)
}

/**
 * A past day, for "from Wed" and "Due Tue · carried over": the weekday in
 * the last 6 days, "last week" for 7–13 days, otherwise "Nov 12". Never a
 * count of days.
 */
export function pastLabel(iso: string, today: string): string {
  const days = daysBetween(iso, today)
  if (days <= 6) return weekdayShort.format(dateOf(iso))
  if (days <= 13) return 'last week'
  return shortDateMaybeYear(iso)
}

/** Where a to-do went, for "“…” moved to Monday." */
export function moveLabel(iso: string, today: string): string {
  const days = daysBetween(today, iso)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days <= 6) return weekdayLong.format(dateOf(iso))
  return shortDateMaybeYear(iso)
}

/**
 * The picker's quick dates: Today, Tomorrow, Monday (the next Monday after
 * today) and Next week (the Monday after that), as in the prototype.
 */
export function quickDates(today: string): { label: string; date: string }[] {
  const dow = dateOf(today).getDay() // 0 = Sunday
  const monday = addDays(today, ((8 - dow) % 7) || 7)
  return [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'Monday', date: monday },
    { label: 'Next week', date: addDays(monday, 7) },
  ]
}

/**
 * Today's date that updates itself at local midnight and when the tab comes
 * back (a laptop that slept past midnight), so passed soft targets move to
 * Catch up without a reload.
 */
export function useToday(): string {
  const [today, setToday] = useState(todayISO)
  useEffect(() => {
    let timer: number | undefined
    const schedule = () => {
      window.clearTimeout(timer)
      const now = new Date()
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
      timer = window.setTimeout(() => {
        setToday(todayISO())
        schedule()
      }, next.getTime() - now.getTime())
    }
    const onVisible = () => {
      if (document.hidden) return
      setToday(todayISO())
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return today
}

/** A timestamp ("2026-11-21T15:04:05Z") → "Nov 21", in the viewer's local time. */
export function shortDay(timestamp: string): string {
  return short.format(new Date(timestamp))
}

/** A timestamp → "Nov 12", or "Nov 12, 2025" when it's not this year. */
export function shortDayMaybeYear(timestamp: string): string {
  const d = new Date(timestamp)
  return d.getFullYear() === new Date().getFullYear() ? short.format(d) : shortYear.format(d)
}

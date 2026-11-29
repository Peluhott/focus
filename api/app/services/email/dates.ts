import { DateTime } from 'luxon'

/**
 * Date words for the emails, in the user's timezone. They match the web
 * app (web/src/lib/dates.ts): passed dates are "Mon", "last week" or
 * "Nov 3", never a count of days.
 */

export const isoOf = (d: DateTime) => d.toISODate()!

export const dateIn = (iso: string, zone: string) => DateTime.fromISO(iso, { zone })

export const addDays = (iso: string, n: number) =>
  isoOf(DateTime.fromISO(iso, { zone: 'utc' }).plus({ days: n }))

const daysBetween = (from: string, to: string) =>
  Math.round(
    DateTime.fromISO(to, { zone: 'utc' }).diff(DateTime.fromISO(from, { zone: 'utc' }), 'days').days
  )

const fmt = (iso: string, pattern: string) =>
  DateTime.fromISO(iso, { zone: 'utc' }).setLocale('en-US').toFormat(pattern)

/** "Tue" */
export const weekdayShort = (iso: string) => fmt(iso, 'ccc')

/** "Tuesday" */
export const weekdayLong = (iso: string) => fmt(iso, 'cccc')

/** "Tue, Dec 1" */
export const weekdayMonthDay = (iso: string) => fmt(iso, 'ccc, LLL d')

/** "Dec 1", or "Dec 1, 2025" outside the current year. */
const shortDate = (iso: string, today: string) =>
  fmt(iso, iso.slice(0, 4) === today.slice(0, 4) ? 'LLL d' : 'LLL d, yyyy')

/** A passed date: "Mon" (this past week), "last week", or "Nov 3". */
export function pastLabel(iso: string, today: string): string {
  const days = daysBetween(iso, today)
  if (days <= 6) return weekdayShort(iso)
  if (days <= 13) return 'last week'
  return shortDate(iso, today)
}

/** "Nov 23–29", or "Nov 30–Dec 6" across months. */
export function weekRange(from: string, to: string): string {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7)
  return `${fmt(from, 'LLL d')}–${fmt(to, sameMonth ? 'd' : 'LLL d')}`
}

/** "7:00" → "7 AM", "18:30" → "6:30 PM" (footer cadence lines). */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h < 12 ? 'AM' : 'PM'
  const hour = h % 12 === 0 ? 12 : h % 12
  return m ? `${hour}:${String(m).padStart(2, '0')} ${suffix}` : `${hour} ${suffix}`
}

/** 1–20 as words for "Ten things done this week", digits after that. */
const WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
  'Twenty',
]
export const countWord = (n: number) => WORDS[n] ?? String(n)

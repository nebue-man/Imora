// Calendar days, and which one it is in Sri Lanka. Kept apart from index.ts so browser
// code can use it without pulling in the database client.
import type { Day } from './types.ts'

/** A day for people to read, e.g. "25 Dec 2027". */
export const formatDay = (day: Day) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(utcDate(day))

/** Midnight UTC on that day, for date arithmetic and for formatting with timeZone 'UTC'. */
export const utcDate = (day: Day) => new Date(`${day}T00:00:00Z`)

/** Whether this is a real day written as 'YYYY-MM-DD'. */
export function isDay(v: string): v is Day {
  const d = utcDate(v)
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}

export function addDays(day: Day, n: number): Day {
  const d = utcDate(day)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Today's date in Sri Lanka, which decides whether a Discount is active. */
export function todayInColombo(now: Date = new Date()): Day {
  // Built from parts rather than a locale's date pattern, which varies between browsers.
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

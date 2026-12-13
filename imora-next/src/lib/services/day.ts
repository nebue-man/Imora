// The current calendar day in Sri Lanka. Kept apart from index.ts so browser
// code can use it without pulling in the database client.
import type { Day } from './types.ts'

/** Today's date in Sri Lanka, which decides whether a Discount is active. */
export function todayInColombo(now: Date = new Date()): Day {
  // Built from parts rather than a locale's date pattern, which varies between browsers.
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

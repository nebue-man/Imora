// Which times a visitor can book: the calendar's rules for visitors. Pure functions used
// by the Space pages and the Basket to offer times, and by the server to check them again.
import { addDays, todayInColombo } from '../services/day.ts'
import type { Day } from '../services/types.ts'
import { MIN_HOURS, type SpaceSlug } from '../spaces/types.ts'
import { clashes, fits, MAX_DAYS_AHEAD, type SlotState, type SlotTime, type StudioHours } from './rules.ts'

/** How soon a hire can start. */
export const LEAD_HOURS = 24
/** How long a Hold lasts. */
export const HOLD_HOURS = 24
/** The most Holds one phone number can have that aren't Confirmed. */
export const MAX_HOLDS = 3

export const HOUR_MS = 60 * 60 * 1000

/** What GET /api/studio-times tells visitors: when the studio is open and what is taken, never by whom. */
export interface StudioTimes extends StudioHours {
  taken: (SlotTime & { state: SlotState })[]
}

const sameTime = (a: SlotTime, b: SlotTime) => a.space === b.space && a.day === b.day && a.startHour === b.startHour && a.endHour === b.endHour

/**
 * The times as one visitor sees them: what is in their Basket is as good as taken, and
 * what they hold now isn't, because it makes way when they change their Basket.
 */
export function timesFor(times: StudioTimes, inBasket: SlotTime[], holding: SlotTime[]): StudioTimes {
  const others = times.taken.filter((t) => !holding.some((h) => sameTime(h, t)))
  return { ...times, taken: [...others, ...inBasket.map((t) => ({ ...t, state: 'held' as const }))] }
}

/** The moment an hour of a day begins in Sri Lanka, which has no summer time. */
export const momentOf = (day: Day, hour: number) => new Date(Date.parse(`${day}T00:00:00+05:30`) + hour * HOUR_MS)

/** Whether a visitor can book this time now. */
export function canBook(time: SlotTime, times: StudioTimes, now: Date): boolean {
  return (
    time.endHour - time.startHour >= MIN_HOURS &&
    fits(time, times) &&
    momentOf(time.day, time.startHour).getTime() >= now.getTime() + LEAD_HOURS * HOUR_MS &&
    time.day <= addDays(todayInColombo(now), MAX_DAYS_AHEAD) &&
    !times.taken.some((t) => clashes(t, { ...time, state: 'held' }))
  )
}

/** Every time of this length that a visitor can book on one day. */
export function freeTimes(space: SpaceSlug, day: Day, hours: number, times: StudioTimes, now: Date): SlotTime[] {
  const starts = Array.from({ length: Math.max(0, times.closes - times.opens - hours + 1) }, (_, i) => times.opens + i)
  return starts.map((startHour) => ({ space, day, startHour, endHour: startHour + hours })).filter((t) => canBook(t, times, now))
}

/** What to offer when a time has gone: the free times that day, nearest first, or else those of the next day that has any. */
export function otherTimes(gone: SlotTime, times: StudioTimes, now: Date, max = 4): SlotTime[] {
  const today = todayInColombo(now)
  for (let day = gone.day < today ? today : gone.day; day <= addDays(today, MAX_DAYS_AHEAD); day = addDays(day, 1)) {
    const free = freeTimes(gone.space, day, gone.endHour - gone.startHour, times, now)
    const away = (t: SlotTime) => Math.abs(t.startHour - gone.startHour)
    if (free.length) return free.sort((a, b) => away(a) - away(b)).slice(0, max).sort((a, b) => a.startHour - b.startHour)
  }
  return []
}

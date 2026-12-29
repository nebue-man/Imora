// The Studio calendar's rules (docs/studio-spaces-plan.md, "Calendar rules"). Pure
// functions, so `npm test` runs them without a database. The database itself refuses
// two Slots that clash (drizzle/0006_calendar.sql); clashes() here is for explaining it.
import { normalizePhone } from '../members/phone.ts'
import { addDays, formatDay, isDay, utcDate } from '../services/day.ts'
import type { Day } from '../services/types.ts'
import { hoursText, isSpaceSlug, MIN_HOURS, type SpaceSlug } from '../spaces/types.ts'

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> }

/**
 * Held and confirmed belong to a customer; blocked is time the Shop owner keeps, such as
 * maintenance. Freed takes no time: its Hold ran out or its Booking was Cancelled, and it
 * stays on record so a Requested Booking can still be Confirmed.
 */
export type SlotState = 'held' | 'confirmed' | 'blocked' | 'freed'

/** What the Shop owner can add by hand. */
const OWNER_STATES: SlotState[] = ['confirmed', 'blocked']

/** Every state except blocked is a customer's. (The database's own constraints leave out freed Slots, which take no time.) */
export const isCustomers = (s: { state: SlotState }) => s.state !== 'blocked'

/** Between customers there are 30 minutes, and hires start on the hour, so the next one starts an hour later. */
export const GAP_HOURS = 1

/** Whole hours of the day, 0 to 24. A Slot ends when `endHour` begins. */
export interface SlotTime {
  space: SpaceSlug
  day: Day
  startHour: number
  endHour: number
}

/** What the Shop owner can type or pick. */
export interface SlotDetails extends SlotTime {
  state: SlotState
  /** Empty for blocked time. */
  customerName: string
  /** Digits with country code (members/phone.ts). */
  phone: string | null
  note: string
}

export interface Slot extends SlotDetails {
  id: number
  /** The Booking it belongs to, and which of its items it is. */
  bookingId: number | null
  slotNo: number | null
  /** When a Hold runs out. */
  expiresAt: Date | null
}

export interface OpeningHours {
  opens: number
  closes: number
}

export interface ClosedDay {
  day: Day
  note: string
}

/** The same for all four Spaces. */
export interface StudioHours extends OpeningHours {
  closedDays: ClosedDay[]
}

/** How far ahead a visitor can book. */
export const MAX_DAYS_AHEAD = 90

/** The longest hire: one opening day, in hours. */
export const longestHire = (hours: OpeningHours) => hours.closes - hours.opens

/** "8 am", "12 noon", "8 pm". */
export function hourLabel(hour: number): string {
  if (hour % 24 === 0) return 'midnight'
  if (hour === 12) return '12 noon'
  return `${hour % 12} ${hour < 12 ? 'am' : 'pm'}`
}

export const timeText = (t: Pick<SlotTime, 'startHour' | 'endHour'>) => `${hourLabel(t.startHour)} to ${hourLabel(t.endHour)}`

/** "20 Mar 2027, 10 am to 12 noon". */
export const whenText = (t: Pick<SlotTime, 'day' | 'startHour' | 'endHour'>) => `${formatDay(t.day)}, ${timeText(t)}`

/** What to call a Slot in the Admin. */
export const slotLabel = (s: Pick<Slot, 'state' | 'customerName' | 'note'>) => (isCustomers(s) ? s.customerName : s.note || 'Blocked')

export const isClosed = (studio: StudioHours, day: Day) => studio.closedDays.some((c) => c.day === day)

/** Whether a Slot still fits the opening hours and closed days, which can change after it was added. */
export const fits = (slot: SlotTime, studio: StudioHours) =>
  slot.startHour >= studio.opens && slot.endHour <= studio.closes && !isClosed(studio, slot.day)

/** For the Space pages: the opening hours, and any closed days a visitor could otherwise book. */
export function openingText(studio: StudioHours, today: Day): string {
  const last = addDays(today, MAX_DAYS_AHEAD)
  // Three or more days in a row read as one stretch.
  const runs: Day[][] = []
  for (const d of studio.closedDays.map((c) => c.day).filter((x) => x >= today && x <= last).sort()) {
    const run = runs.at(-1)
    if (run && addDays(run.at(-1)!, 1) === d) run.push(d)
    else runs.push([d])
  }
  const closed = runs.flatMap((run) => (run.length > 2 ? [`${formatDay(run[0])} to ${formatDay(run.at(-1)!)}`] : run.map(formatDay)))
  const except = closed.length ? `, except ${new Intl.ListFormat('en-GB').format(closed)}` : ''
  return `Open every day, ${hourLabel(studio.opens)} to ${hourLabel(studio.closes)}${except}.`
}

/** The Monday to Sunday that `day` is in. */
export function weekOf(day: Day): Day[] {
  const sinceMonday = (utcDate(day).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => addDays(day, i - sinceMonday))
}

/**
 * What the Shop owner typed to move a Booking's Slot: its Space, length and customer stay as they are.
 */
export function parseMove(input: Input, slot: Slot, studio: StudioHours, today: Day): Parsed<{ day: Day; startHour: number; note: string }> {
  const endHour = String(hour(input.startHour) + slot.endHour - slot.startHour)
  const parsed = parseSlot({ ...input, space: slot.space, endHour, state: 'confirmed', customerName: slot.customerName || 'Customer' }, studio, today, slot)
  if (parsed.ok) return { ok: true, value: { day: parsed.value.day, startHour: parsed.value.startHour, note: parsed.value.note } }
  const { endHour: tooLate, ...errors } = parsed.errors
  return { ok: false, errors: { ...(tooLate && { startHour: tooLate }), ...errors } }
}

/** Whether two Slots can't both be in the calendar. */
export function clashes(a: SlotTime & { state: SlotState }, b: SlotTime & { state: SlotState }): boolean {
  if (a.space !== b.space || a.day !== b.day) return false
  const gap = isCustomers(a) && isCustomers(b) ? GAP_HOURS : 0
  return a.startHour < b.endHour + gap && b.startHour < a.endHour + gap
}

export type Cell = { kind: 'slot'; slot: Slot } | { kind: 'rest' } | { kind: 'gap' } | { kind: 'free' }

/** What one hour of one Space's day is, for the day view. `slots` are that Space's on that day. */
export function cellAt(slots: Slot[], hour: number): Cell {
  const slot = slots.find((s) => s.startHour <= hour && hour < s.endHour)
  if (slot) return slot.startHour === hour ? { kind: 'slot', slot } : { kind: 'rest' }
  return { kind: slots.some((s) => isCustomers(s) && hour >= s.endHour && hour < s.endHour + GAP_HOURS) ? 'gap' : 'free' }
}

type Input = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const hour = (v: unknown) => (/^\d{1,2}$/.test(str(v)) ? Number(str(v)) : NaN)

export function parseOpeningHours(input: Input): Parsed<OpeningHours> {
  const errors: Record<string, string> = {}
  const opens = hour(input.opens)
  const closes = hour(input.closes)
  if (!(opens >= 0 && opens <= 23)) errors.opens = 'Choose when the studio opens.'
  if (!(closes >= 1 && closes <= 24)) errors.closes = 'Choose when the studio closes.'
  else if (closes - opens < MIN_HOURS) errors.closes = `It must close at least ${hoursText(MIN_HOURS)} after it opens.`
  // Slots on different days are never compared, so the gap between customers must not run past midnight.
  else if (closes - opens > 24 - GAP_HOURS) errors.closes = 'Leave at least one hour closed, for the gap between customers.'
  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { opens, closes } }
}

export function parseClosedDay(input: Input, today: Day): Parsed<ClosedDay> {
  const day = str(input.day)
  const note = str(input.note)
  const errors: Record<string, string> = {}
  if (!isDay(day)) errors.day = 'Pick a day.'
  else if (day < today) errors.day = 'That day is in the past.'
  if (note.length > 200) errors.note = 'Keep it under 200 characters.'
  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { day, note } }
}

/**
 * A Slot the Shop owner adds or changes. The limits on how soon and how far ahead are
 * for visitors, not for the owner. `current` is the Slot's time before the change: if
 * the time stays the same it isn't checked again, so an old Slot's note can be edited.
 */
export function parseSlot(input: Input, studio: StudioHours, today: Day, current?: SlotTime): Parsed<SlotDetails> {
  const errors: Record<string, string> = {}
  const space = str(input.space)
  const day = str(input.day)
  const startHour = hour(input.startHour)
  const endHour = hour(input.endHour)
  const state = str(input.state) as SlotState
  const customerName = str(input.customerName)
  const typedPhone = str(input.phone)
  const phone = typedPhone ? normalizePhone(typedPhone) : null
  const note = str(input.note)
  const blocked = state === 'blocked'

  if (!OWNER_STATES.includes(state)) errors.state = 'Choose a phone booking or blocked time.'
  if (!isSpaceSlug(space)) errors.space = 'Choose one of the four Spaces.'
  if (note.length > 200) errors.note = 'Keep it under 200 characters.'
  if (!blocked) {
    if (!customerName) errors.customerName = 'Who is it for?'
    else if (customerName.length > 80) errors.customerName = 'Keep the name under 80 characters.'
    if (typedPhone && !phone) errors.phone = 'Enter a phone number like 077 123 4567, or leave it empty.'
  }

  const sameTime = current && current.space === space && current.day === day && current.startHour === startHour && current.endHour === endHour
  if (!sameTime) {
    if (!isDay(day)) errors.day = 'Pick a day.'
    else if (day < today) errors.day = 'That day is in the past.'
    else if (isClosed(studio, day)) errors.day = 'The studio is closed that day. Open it first, under Opening hours.'

    const open = `The studio is open ${hourLabel(studio.opens)} to ${hourLabel(studio.closes)}.`
    const shortest = blocked ? 1 : MIN_HOURS
    if (!(startHour >= studio.opens && startHour < studio.closes)) errors.startHour = open
    if (!(endHour > studio.opens && endHour <= studio.closes)) errors.endHour = open
    else if (endHour <= startHour) errors.endHour = 'It must end after it starts.'
    else if (endHour - startHour < shortest) errors.endHour = `The shortest hire is ${hoursText(MIN_HOURS)}.`
  }

  if (Object.keys(errors).length || !isSpaceSlug(space)) return { ok: false, errors }
  return {
    ok: true,
    value: { space, day, startHour, endHour, state, customerName: blocked ? '' : customerName, phone: blocked ? null : phone, note },
  }
}

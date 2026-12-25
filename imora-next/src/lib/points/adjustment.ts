import type { Parsed } from '../bookings/validate.ts'

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export interface Adjustment {
  /** Positive adds Points, negative removes them. */
  points: number
  /** Shown in the Member's Points history. */
  note: string
}

/** A guard against typos such as 3000 for 30. */
export const MAX_ADJUSTMENT = 1000

/** Adding or removing Points by hand. `available` is what they have, leaving out Points held for a Reward. */
export function parseAdjustment(input: Record<string, unknown>, available: number): Parsed<Adjustment> {
  const errors: Record<string, string> = {}
  const typed = str(input.points).trim()
  const points = Number(typed)
  if (!/^[+-]?\d+$/.test(typed) || points === 0 || Math.abs(points) > MAX_ADJUSTMENT) {
    errors.points = `Enter a whole number like 3 or -2 (not 0, at most ${MAX_ADJUSTMENT.toLocaleString('en-US')} either way).`
  } else if (available + points < 0) {
    errors.points = `You can remove at most ${available}. Points held for a Reward don’t count.`
  }

  const note = str(input.note).trim()
  if (!note) errors.note = 'Add a note. The Member sees it in their Points history.'
  else if (note.length > 200) errors.note = 'Keep the note under 200 characters.'

  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { points, note } }
}

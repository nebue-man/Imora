import 'server-only'
// Receiving a Basket: what the browser sent becomes a Booking on record, with its Slots held
// and its Reward's Points kept, or nothing is saved and the answer says why. Prices are worked
// out here from the catalog; the browser only sends references and the total it showed.
import type { Member } from '../members/session.ts'
import { rewardForBasket } from '../points/ledger.ts'
import { rewardLabel, totalAfter, type PickedReward } from '../rewards/rules.ts'
import { todayInColombo } from '../services/day.ts'
import { loadCatalog } from '../services/repo.ts'
import { createBooking } from './db.ts'
import { bookingFromBasket, isBookingRef } from './record.ts'
import type { BasketAnswer } from './send.ts'
import { confirmedAmong, heldAlready, holdSlots, type HoldRequest, type HoldResult } from './slots.ts'
import { parseContact } from './validate.ts'

/** What POST /api/bookings gets from the Basket, before any of it is checked. */
interface Posted {
  ref?: unknown
  lines?: unknown
  /** The total the customer saw, after any Reward. Pages opened before 2027-01 don't send it. */
  total?: unknown
  /** The Reward level they picked, and its terms as they read (rewardLabel). */
  reward?: unknown
  terms?: unknown
  name?: unknown
  phone?: unknown
  /** What this Basket was sent as before it was changed. Knowing a reference is the proof. */
  replaces?: unknown
}

/** More earlier versions than any real Basket has. */
const MAX_REPLACED = 10

/** The Booking is the Member's from the start; `member` is null for a visitor. 'invalid' means this didn't come from our Basket. */
export async function receiveBasket(input: unknown, member: Pick<Member, 'id' | 'name' | 'phone'> | null): Promise<BasketAnswer | { kind: 'invalid' }> {
  const sent = (input ?? {}) as Posted
  const { ref } = sent
  if (typeof ref !== 'string' || !isBookingRef(ref)) return { kind: 'invalid' }
  const booking = bookingFromBasket(sent.lines, await loadCatalog(), todayInColombo())
  const keys = booking.ok ? booking.keys : []
  const replaces = Array.isArray(sent.replaces) ? sent.replaces.filter((r) => typeof r === 'string' && isBookingRef(r)).slice(0, MAX_REPLACED) : []
  const answer = (r: HoldResult): BasketAnswer => {
    if (r.ok) return { kind: 'held', until: r.heldUntil.toISOString() }
    if (r.reason === 'taken') return { kind: 'taken', keys: r.slotNos.map((n) => keys[n - 1]) }
    return r.reason === 'confirmed' ? { kind: 'confirmed', ref: r.ref } : { kind: r.reason }
  }
  /** Refuses, unless an earlier try of this very Booking got through: what was agreed then stands. */
  const refuse = async (kind: 'prices' | 'reward'): Promise<BasketAnswer> => {
    const already = await heldAlready(ref)
    return already && (already.ok || already.reason === 'confirmed') ? answer(already) : { kind }
  }
  const isOldPage = typeof sent.total !== 'number'
  const sawThis = (total: number, reward?: PickedReward) =>
    isOldPage || (sent.total === totalAfter(total, reward) && (!reward || sent.terms === rewardLabel(reward)))

  // Nothing in it is offered any more, but the customer still saw a Price.
  if (!booking.ok) return booking.gone && !sawThis(0) ? refuse('prices') : { kind: 'invalid' }
  const { items, total, slots } = booking

  if (slots.length === 0) {
    // Also when its Space is gone: the Services alone aren't what the customer asked for.
    if (!sawThis(total)) return refuse('prices')
    // WhatsApp is open already, so this is always saved. A Confirmed Booking stays as it is beside it.
    await createBooking({ source: 'basket', ref, memberId: member?.id ?? null, phone: member?.phone ?? null, customerName: member?.name ?? '', items, total, replaces })
    return { kind: (await confirmedAmong(replaces)).length ? 'apart' : 'saved' }
  }

  const contact = parseContact(member ?? sent)
  if (!contact.ok) return { kind: 'details', errors: contact.errors }
  const request: HoldRequest = { ref, memberId: member?.id ?? null, ...contact.value, items, total, slots, replaces }

  if (Number.isInteger(sent.reward)) {
    const reward = member && (await rewardForBasket(member.id, sent.reward as number, total))
    if (reward && !sawThis(total, reward)) return refuse('prices')
    const held = reward && (await holdSlots({ ...request, reward }))
    if (held && (held.ok || held.reason !== 'reward')) return answer(held)
    if (!isOldPage) return refuse('reward')
    // An older page can't show that refusal: it is held without its Reward, as it was then.
  } else if (!sawThis(total)) return refuse('prices')
  return answer(await holdSlots(request))
}

import { NextResponse, type NextRequest } from 'next/server'
import { createBooking } from '@/lib/bookings/db'
import { bookingFromBasket, isBookingRef } from '@/lib/bookings/record'
import type { HoldAnswer } from '@/lib/bookings/send'
import { holdSlots } from '@/lib/bookings/slots'
import { parseContact } from '@/lib/bookings/validate'
import { allowAttempt, clientIp } from '@/lib/members/limit'
import { currentMember } from '@/lib/members/session'
import { applyRewardToBooking } from '@/lib/points/ledger'
import { todayInColombo } from '@/lib/services/day'
import { loadCatalog } from '@/lib/services/repo'

// The Basket posts here as "Send booking on WhatsApp" opens WhatsApp, so the
// Booking is on record (Requested) with the reference that is in the message.
// With a Space in it, it posts before WhatsApp opens: its Slots are held first.
// Prices are worked out here from the catalog; the browser only sends references.

export const dynamic = 'force-dynamic'

const emptyResponse = (status: number) => new NextResponse(null, { status })
const holdResponse = (answer: HoldAnswer, status: number) => NextResponse.json(answer, { status })

/** The Origin header names this site. A missing or unreadable one ("null") doesn't. */
function fromThisSite(req: NextRequest): boolean {
  try {
    return new URL(req.headers.get('origin') ?? '').host === req.headers.get('host')
  } catch {
    return false
  }
}

export async function POST(req: NextRequest) {
  // Only the site itself: a page elsewhere can't post Bookings in a visitor's name.
  if (!fromThisSite(req)) return emptyResponse(403)
  if (!req.headers.get('content-type')?.startsWith('application/json')) return emptyResponse(415)

  let body: { ref?: unknown; lines?: unknown; reward?: unknown; name?: unknown; phone?: unknown; replaces?: unknown }
  try {
    body = await req.json()
  } catch {
    return emptyResponse(400)
  }
  if (typeof body.ref !== 'string' || !isBookingRef(body.ref)) return emptyResponse(400)
  if (!(await allowAttempt(`booking:ip:${await clientIp()}`, 20, 60 * 60))) return emptyResponse(429)

  const booking = bookingFromBasket(body.lines, await loadCatalog(), todayInColombo())
  if (!booking.ok) return emptyResponse(400)

  // A signed-in Member's Booking is theirs from the start (once their email is confirmed).
  const signedIn = await currentMember().catch(() => null)
  const member = signedIn?.emailVerified ? signedIn : null
  // The Reward they picked. If it can't be used after all (say its Points went to another
  // Booking a moment ago), the Booking stays saved at its price without it, and /admin shows no Reward.
  const useReward = async (bookingId: number) => {
    if (!member || !Number.isInteger(body.reward)) return
    const r = await applyRewardToBooking(bookingId, body.reward as number)
    if (!r.ok) console.warn(`[bookings] ${body.ref} saved without its Reward: ${r.error}`)
  }

  // What this Basket was sent as before it was changed. Knowing a reference is the proof.
  const replaces = Array.isArray(body.replaces) ? body.replaces.filter((r) => typeof r === 'string' && isBookingRef(r)).slice(0, 10) : []

  if (booking.slots.length > 0) {
    const contact = parseContact(member ?? body)
    if (!contact.ok) return holdResponse({ kind: 'details', errors: contact.errors }, 422)
    const { items, total, slots, keys } = booking
    const hold = await holdSlots({ ref: body.ref, memberId: member?.id ?? null, ...contact.value, items, total, slots, replaces })
    if (!hold.ok) {
      if (hold.reason === 'taken') return holdResponse({ kind: 'taken', keys: hold.slotNos.map((n) => keys[n - 1]) }, 409)
      return holdResponse(hold.reason === 'confirmed' ? { kind: 'confirmed', ref: hold.ref } : { kind: 'tooMany' }, 409)
    }
    if (hold.id) await useReward(hold.id)
    return holdResponse({ kind: 'held', until: hold.heldUntil.toISOString() }, 200)
  }

  const saved = await createBooking({
    source: 'basket',
    ref: body.ref,
    memberId: member?.id ?? null,
    phone: member?.phone ?? null,
    customerName: member?.name ?? '',
    items: booking.items,
    total: booking.total,
    replaces,
  })
  if (saved) await useReward(saved.id)
  return emptyResponse(204)
}

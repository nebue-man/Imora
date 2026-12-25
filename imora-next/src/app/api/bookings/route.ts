import { NextResponse, type NextRequest } from 'next/server'
import { createBooking } from '@/lib/bookings/db'
import { bookingFromBasket, isBookingRef } from '@/lib/bookings/record'
import { allowAttempt, clientIp } from '@/lib/members/limit'
import { currentMember } from '@/lib/members/session'
import { applyRewardToBooking } from '@/lib/points/ledger'
import { todayInColombo } from '@/lib/services/day'
import { loadCatalog } from '@/lib/services/repo'

// The Basket posts here as "Send booking on WhatsApp" opens WhatsApp, so the
// Booking is on record (Requested) with the reference that is in the message.
// Prices are worked out here from the catalog; the browser only sends references.

export const dynamic = 'force-dynamic'

const emptyResponse = (status: number) => new NextResponse(null, { status })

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

  let body: { ref?: unknown; lines?: unknown; reward?: unknown }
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
  const saved = await createBooking({
    source: 'basket',
    ref: body.ref,
    memberId: member?.id ?? null,
    phone: member?.phone ?? null,
    customerName: member?.name ?? '',
    items: booking.items,
    total: booking.total,
  })
  // The Reward they picked. If it can't be used after all (say its Points went to another
  // Booking a moment ago), the Booking stays saved at its price without it, and /admin shows no Reward.
  if (saved && member && Number.isInteger(body.reward)) {
    const r = await applyRewardToBooking(saved.id, body.reward as number)
    if (!r.ok) console.warn(`[bookings] ${saved.ref} saved without its Reward: ${r.error}`)
  }
  return emptyResponse(204)
}

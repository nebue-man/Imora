// The Basket session: everything that happens to a Basket as a Booking in this browser.
// It is told what happened (the Basket changed, a Reward was picked, "Hold my time" was
// pressed, another tab wrote something) and decides what the Basket shows, sends, replaces
// and remembers. The list of items and today's Prices belong to BasketProvider.
import type { SlotTime } from '../calendar/rules.ts'
import type { MemberSummary, PickedReward, RewardLevel } from '../rewards/rules.ts'
import { lineKey, type ResolvedBasket } from '../services/basket.ts'
import { todayInColombo } from '../services/day.ts'
import { isBookingRef } from './record.ts'
import { prepareSend, saveBooking, takeHold, type BookingSend, type HoldResult, type HoldStanding } from './send.ts'
import type { Contact } from './validate.ts'

/** What the session needs from the browser. Storage that is blocked reads as empty and drops what is written. */
export interface Outside {
  fetch: (url: string, init?: RequestInit) => Promise<Response>
  read: (key: string) => string | null
  /** Null removes it. */
  write: (key: string, value: string | null) => void
  /** Brings the newest Prices; they arrive through basketIs. Never throws. */
  refreshPrices: () => Promise<void>
  now: () => Date
  wait: (ms: number) => Promise<void>
}

/** Why a time wasn't held; 'failed' means we don't know. */
export type HoldProblem = Exclude<HoldResult, { kind: 'held' | 'confirmed' }>

/** What the end of the Basket offers. */
export type Stage =
  | 'empty'
  /** Services alone: straight to WhatsApp. */
  | 'send'
  /** It hires a Space, so its times are held first. */
  | 'hold'
  | 'held'
  | 'confirmed'

export interface SessionView {
  stage: Stage
  /** 'checking': a Hold was asked for before the page reloaded, and we're asking what came of it. */
  busy: 'holding' | 'checking' | null
  /** The WhatsApp message of this Basket, its Reward and its total; null while there is nothing to send. */
  message: string | null
  reward: PickedReward | null
  level: RewardLevel | null
  total: number | null
  /** The Member's Points, as far as this Basket can use them. */
  points: MemberSummary | null
  /** The Booking that is held or Confirmed, also once the Basket has changed. */
  booking: { standing: HoldStanding; message: string; /** Its time is up, but we couldn't ask how it stands. */ unsure: boolean } | null
  /** How the Booking held last stands, which may be an earlier version of this Basket. */
  keptState: HoldStanding['state'] | null
  /** Times held for this customer, which they can still pick. */
  holding: SlotTime[]
  problem: HoldProblem | null
  /** Lines (lineKey) whose time somebody else has. */
  goneKeys: string[]
  /** References sent over WhatsApp that aren't on record. */
  unsaved: string[]
  /** The Services just sent are on record beside a Booking that was Confirmed just before, and that stays. */
  apart: boolean
}

/** The Booking held last, kept in the browser for reloads and other tabs. */
interface KeptHold {
  send: BookingSend
  /** As last heard from the server. The clock alone can't tell: the owner may have Confirmed it. */
  standing: HoldStanding
}

const KEPT_KEY = 'imora-held-v1'
const TRIED_KEY = 'imora-tried-v1'
/** A Hold sent just before a reload may still be on its way to the database. */
const SECOND_LOOK_MS = 1500
/** A connection that hangs counts as no answer after this long. */
const PATIENCE_MS = 10_000

const markSent = (send: BookingSend): BookingSend => ({ ...send, sent: true })
const isSend = (s?: BookingSend) => !!s && isBookingRef(s.ref) && typeof s.message === 'string' && Array.isArray(s.lines)
const stands = (kept: KeptHold | null) => kept?.standing.state === 'held' || kept?.standing.state === 'confirmed'

function readJson(raw: string | null): unknown {
  try {
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
function parseKept(raw: string | null): KeptHold | null {
  const kept = readJson(raw) as KeptHold | null
  return kept && isSend(kept.send) && typeof kept.standing?.state === 'string' ? kept : null
}
function parseTried(raw: string | null): BookingSend[] {
  const tried = readJson(raw)
  return Array.isArray(tried) ? tried.filter(isSend) : []
}

/** A Member's Points as they will be once the held Booking has made way. */
function pointsWithout(kept: KeptHold | null, points: MemberSummary | null): MemberSummary | null {
  const back = kept?.send.reward?.points ?? 0
  if (!points?.signedIn || !back || !kept || !['held', 'ranOut'].includes(kept.standing.state)) return points
  return { ...points, available: points.available + back, held: Math.max(0, points.held - back) }
}

export function createBasketSession(outside: Outside) {
  let started = false
  /** Null until live Prices have arrived. */
  let basket: ResolvedBasket | null = null
  let points: MemberSummary | null = null
  let pickedId: number | null = null
  let send: BookingSend | null = null
  let kept: KeptHold | null = null
  let unsure = false
  /** Holds asked for whose answer never came. They may be on record, so the next one replaces them. */
  let tried: BookingSend[] = []
  let busy: SessionView['busy'] = null
  let problem: HoldProblem | null = null
  let goneKeys: string[] = []
  /** Whether each reference sent from this page is on record. */
  let saves: Record<string, boolean> = {}
  /** What the Basket was when it heard so ('' for empty); the next change takes the message away. */
  let apartFrom: string | null = null

  const listeners = new Set<() => void>()
  let view = buildView()

  function hires() {
    return !!basket?.items.some((i) => i.slot)
  }

  /** Every change ends here: works out what would be sent now, then tells the page. */
  function changed() {
    if (busy === 'checking' && hires()) {
      send = null // the Hold it finds may be this very Basket
    } else if (basket) {
      if (basket.items.length === 0) {
        // An emptied Basket starts over. A Hold that still stands is kept, so the next time picked replaces it.
        if (kept && !stands(kept)) keep(null)
        problem = null
        goneKeys = []
      }
      send = prepare(basket)
      // A picked Reward that can't be used is unpicked, so it doesn't come back by itself later.
      // The one on a Hold stays picked: this page's Basket or Points may not have caught up yet.
      if (send && !(stands(kept) && kept!.send.levelId === pickedId)) pickedId = send.levelId
    }
    view = buildView()
    listeners.forEach((tell) => tell())
  }

  /**
   * While a Hold (or the Confirmed Booking) stands and the Basket is still what was held, that is
   * what it sends. Otherwise the Booking replaces it, so the Points its Reward holds can be used again.
   */
  function prepare(now: ResolvedBasket): BookingSend | null {
    if (!kept) return prepareSend(send, now, points, pickedId)
    if (stands(kept) && prepareSend(kept.send, now, points, pickedId) === kept.send) return kept.send
    return prepareSend(send?.ref === kept.send.ref ? null : send, now, pointsWithout(kept, points), pickedId)
  }

  function buildView(): SessionView {
    const standing = kept?.standing.state ?? null
    const isHeld = standing === 'held' && kept!.send.ref === send?.ref
    return {
      stage: !basket?.items.length ? 'empty' : standing === 'confirmed' ? 'confirmed' : isHeld ? 'held' : hires() ? 'hold' : 'send',
      busy,
      message: send?.message ?? null,
      reward: send?.reward ?? null,
      level: (points?.signedIn && points.levels.find((l) => l.id === (send ? send.levelId : pickedId))) || null,
      total: send?.total ?? basket?.total ?? null,
      points: isHeld ? points : pointsWithout(kept, points),
      booking: kept && stands(kept) ? { standing: kept.standing, message: kept.send.message, unsure } : null,
      keptState: standing,
      holding: kept?.standing.state === 'held' ? kept.standing.times : [],
      problem,
      goneKeys,
      unsaved: Object.keys(saves).filter((ref) => !saves[ref]),
      apart: apartFrom !== null && apartFrom === (send?.ref ?? ''),
    }
  }

  /** A Hold brings its Reward along, also one read back after a reload or taken in another tab. */
  function adopt(next: KeptHold | null) {
    if (next && next.send.ref !== kept?.send.ref) pickedId = next.send.levelId
    kept = next
    unsure = false
  }
  function keep(next: KeptHold | null) {
    adopt(next)
    outside.write(KEPT_KEY, next && JSON.stringify(next))
  }
  /** Other tabs store their tries in the same place, so only this page's own change there. */
  function storeTried(mine: BookingSend[], remembered: BookingSend[]) {
    const others = parseTried(outside.read(TRIED_KEY)).filter((s) => !mine.some((m) => m.ref === s.ref))
    const all = [...others, ...remembered]
    outside.write(TRIED_KEY, all.length ? JSON.stringify(all) : null)
  }
  function setTried(next: BookingSend[]) {
    storeTried([...tried, ...next], next)
    tried = next
  }
  /** The references this Basket was sent under before, which a new Booking replaces. */
  const replaces = () => [kept?.send, ...tried].flatMap((s) => (s && s.ref !== send?.ref ? [s.ref] : []))

  async function fetchPoints(): Promise<MemberSummary | null> {
    try {
      const res = await outside.fetch('/api/rewards', { cache: 'no-store', signal: AbortSignal.timeout(PATIENCE_MS) })
      return res.ok ? await res.json() : null
    } catch {
      return null // offline: keep what we last knew; the server checks the Points anyway
    }
  }
  async function refreshPoints() {
    const fresh = await fetchPoints()
    if (!fresh) return
    points = fresh
    changed()
  }

  async function askStanding(ref: string): Promise<HoldStanding> {
    const res = await outside.fetch(`/api/holds?ref=${ref}`, { cache: 'no-store', signal: AbortSignal.timeout(PATIENCE_MS) })
    if (!res.ok) throw new Error(String(res.status))
    return res.json()
  }

  /** Asks how the Booking held last stands now. */
  async function checkHold() {
    const ref = kept?.send.ref
    if (!ref) return
    try {
      const standing = await askStanding(ref)
      if (kept?.send.ref !== ref) return // replaced while we asked
      const today = todayInColombo(outside.now())
      const past = standing.state === 'confirmed' && standing.times.every((t) => t.day < today)
      // With a try still unknown, 'closed' may mean that one replaced it, not that the owner Cancelled it.
      const replaced = standing.state === 'closed' && tried.length > 0
      keep(past || replaced ? null : { ...kept, standing })
    } catch {
      if (kept?.send.ref !== ref || kept.standing.state !== 'held' || new Date(kept.standing.until) > outside.now()) return
      unsure = true
    }
    changed()
  }

  /** After a reload: looks for a Hold whose answer never arrived, newest first. */
  async function findTried() {
    busy = 'checking'
    const find = async () => {
      for (const s of [...tried].reverse()) {
        const standing = await askStanding(s.ref)
        if (!tried.includes(s)) return true // replaced while we asked
        if (standing.state === 'closed') continue // not on record, as far as we can tell
        // It replaced the ones before it; later ones may still arrive.
        setTried(tried.slice(tried.findIndex((x) => x.ref === s.ref) + 1))
        keep({ send: markSent(s), standing })
        return true
      }
      return false
    }
    try {
      if (!(await find())) {
        await outside.wait(SECOND_LOOK_MS)
        // Looked for once, not on every page. This page still replaces them, in case they land after all.
        if (!(await find())) storeTried(tried, [])
      }
    } catch {
      problem = { kind: 'failed' }
    }
    busy = null
    changed()
  }

  return {
    view: () => view,
    subscribe(tell: () => void) {
      listeners.add(tell)
      return () => void listeners.delete(tell)
    },

    /** The page has loaded: reads back what this browser remembers, and asks how it stands. */
    start() {
      if (started) return
      started = true
      adopt(parseKept(outside.read(KEPT_KEY)))
      tried = parseTried(outside.read(TRIED_KEY))
      if (tried.length) findTried().then(checkHold)
      else checkHold()
      changed()
    },
    /** Another tab wrote to storage. Never written back: that tab may have moved on since. */
    storageChanged(key: string, value: string | null) {
      if (key !== KEPT_KEY) return
      const next = parseKept(value)
      const isNew = next?.send.ref !== kept?.send.ref
      adopt(next)
      if (isNew) checkHold()
      changed()
    },
    /** The items or Prices changed. Not called before live Prices have arrived. */
    basketIs(now: ResolvedBasket) {
      basket = now
      changed()
    },
    /** The panel was opened. */
    opened() {
      refreshPoints()
      checkHold()
    },
    checkHold,
    pickReward(id: number | null) {
      pickedId = id
      changed()
    },
    /** The customer is putting right what was refused, so its message can go. */
    clearProblem() {
      problem = null
      changed()
    },

    /** "Hold my time". The answer's problem, if any, is in the view. */
    async hold(contact: Contact) {
      if (!send || !basket || busy) return
      const mine = send
      const times = basket.items.flatMap((i) => i.slot ?? [])
      const old = replaces()
      const triedBefore = tried
      busy = 'holding'
      problem = null
      // Remembered before it is sent: a reload now would lose the answer, not the Hold.
      setTried([...tried.filter((s) => s.ref !== mine.ref), mine])
      changed()
      const answer = await takeHold(mine, contact, old, outside.fetch)
      if (answer.kind === 'held') {
        // All at once: on their own, the new Points would drop the Reward they are now held for.
        const fresh = await fetchPoints()
        if (fresh) points = fresh
        goneKeys = []
        setTried([])
        keep({ send: markSent(mine), standing: { state: 'held', until: answer.until, times } })
      } else if (answer.kind === 'confirmed') {
        const own = [...triedBefore, mine].find((s) => s.ref === answer.ref)
        setTried(triedBefore.filter((s) => s !== own))
        if (own) keep({ send: markSent(own), standing: { state: 'confirmed', times } })
        checkHold()
      } else {
        // Refused means not on record, unless an earlier try was.
        if (answer.kind !== 'failed') setTried(triedBefore)
        if (answer.kind === 'taken') goneKeys = answer.keys
        if (answer.kind === 'reward' && pickedId === mine.levelId) pickedId = null
        if (answer.kind === 'reward' || answer.kind === 'prices') {
          // The message goes with the new total, so that comes first.
          const [fresh] = await Promise.all([fetchPoints(), outside.refreshPrices()])
          if (fresh) points = fresh
        }
        problem = answer
      }
      busy = null
      changed()
    },

    /** The link opens WhatsApp for a Basket of Services; this puts it on record meanwhile. */
    async sendServices() {
      if (!send) return
      const mine = send
      const old = replaces()
      send = markSent(mine)
      pickedId = mine.levelId
      // Its Points are taken now, so a quick change to the Basket can't use them twice.
      if (mine.reward && !mine.sent && points?.signedIn) {
        points = { ...points, available: points.available - mine.reward.points, held: points.held + mine.reward.points }
      }
      changed()
      const result = await saveBooking(mine, old, outside.fetch)
      const saved = result !== 'failed'
      // Once saved, always saved: a later try that fails, or an answer that arrives late, doesn't undo it.
      saves = { ...saves, [mine.ref]: saves[mine.ref] || saved }
      if (saved) {
        setTried([])
        if (kept && kept.send.ref !== mine.ref) keep(null)
      }
      changed()
      if (result === 'apart') {
        apartFrom = send?.ref ?? ''
        changed()
      }
      await refreshPoints()
    },

    /** Leaves the Booking that was held as it is. Gives the lines (lineKey) that went with it, to take out of the Basket. */
    startNew(): string[] {
      const keys = kept?.send.lines.map(lineKey) ?? []
      keep(null)
      setTried([])
      pickedId = null
      changed()
      return keys
    },
  }
}

export type BasketSession = ReturnType<typeof createBasketSession>

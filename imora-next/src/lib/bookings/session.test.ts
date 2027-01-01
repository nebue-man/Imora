import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { MemberSummary } from '../rewards/rules.ts'
import { resolveBasket } from '../services/basket.ts'
import type { Catalog } from '../services/types.ts'
import type { BasketAnswer, HoldStanding } from './send.ts'
import { createBasketSession, type Outside } from './session.ts'

const catalog: Catalog = {
  services: [],
  subServices: [
    { id: 'retouch', service: 'post-production', name: 'Photo retouching', description: '', inclusions: [], price: 2500, repeatable: true, visible: true },
  ],
  packages: [],
  spaces: [{ slug: 'color-wall', name: 'Color Wall', summary: '', description: '', photos: ['/a.jpg'], coverFocus: 'center', inclusions: [], hourlyPrice: 2500 }],
  studioPackages: [],
  discounts: [],
}
const dearer: Catalog = { ...catalog, spaces: [{ ...catalog.spaces[0], hourlyPrice: 3000 }] }
const time = (hours: number) => ({ day: '2027-03-20', startHour: 8, endHour: 8 + hours })
const hire = (hours: number) => ({ kind: 'spaceHour' as const, id: 'color-wall', quantity: 1, time: time(hours) })
/** A Basket with the Space for so many hours; 0 is an empty one. */
const space = (hours: number) => resolveBasket(hours ? [hire(hours)] : [], catalog, '2027-03-15')
const services = resolveBasket([{ kind: 'subService', id: 'retouch', quantity: 4 }], catalog, '2027-03-15')
const slot = (hours: number) => ({ space: 'color-wall' as const, ...time(hours) })

const NOW = new Date('2027-03-15T06:00:00Z')
const UNTIL = '2027-03-16T06:00:00.000Z'
const held = (hours: number): HoldStanding => ({ state: 'held', until: UNTIL, times: [slot(hours)] })
const contact = { name: 'Nimal', phone: '077 123 4567' }
const member = (available: number, heldPoints = 0): MemberSummary => ({
  signedIn: true, available, held: heldPoints, levels: [{ id: 7, points: 10, percent: 15, maxOff: 25000 }],
})

interface Posted { ref: string; total: number; reward?: number; replaces?: string[] }

/** A browser with its storage, and a server that answers as told. Each `tab()` is a page that loads. */
function browser() {
  const stored = new Map<string, string>()
  const tabs: { session: ReturnType<typeof createBasketSession>; outside: Outside }[] = []
  const world = {
    posts: [] as Posted[],
    asked: [] as string[],
    points: { signedIn: false } as MemberSummary,
    /** What the server answers a Booking; an Error is a lost connection. */
    answer: (_: Posted): BasketAnswer | number | Promise<Response> | Error => ({ kind: 'held', until: UNTIL }),
    /** Where each reference stands; anything else is 'closed'. */
    standing: {} as Record<string, HoldStanding>,
    offline: false,
    now: NOW,
    waited: 0,
    onWait: () => {},
    onRefreshPrices: () => {},
    stored,
    tab() {
      const outside: Outside = {
        async fetch(url, init) {
          if (world.offline) throw new TypeError('offline')
          if (url === '/api/rewards') return Response.json(world.points)
          if (url.startsWith('/api/holds')) {
            const ref = url.split('ref=')[1]
            world.asked.push(ref)
            return Response.json(world.standing[ref] ?? { state: 'closed' })
          }
          const post = JSON.parse(String(init?.body)) as Posted
          world.posts.push(post)
          const answer = world.answer(post)
          if (answer instanceof Error) throw answer
          if (answer instanceof Promise) return answer
          return typeof answer === 'number' ? new Response(null, { status: answer }) : Response.json(answer)
        },
        read: (key) => stored.get(key) ?? null,
        write(key, value) {
          if ((stored.get(key) ?? null) === value) return
          if (value === null) stored.delete(key)
          else stored.set(key, value)
          for (const t of tabs) if (t.outside !== outside) t.session.storageChanged(key, value)
        },
        now: () => world.now,
        refreshPrices: async () => world.onRefreshPrices(),
        wait: async (ms) => { world.waited += ms; world.onWait() },
      }
      const session = createBasketSession(outside)
      tabs.push({ session, outside })
      return session
    },
  }
  return world
}
/** Lets everything that is under way finish. */
const settled = () => new Promise((r) => setTimeout(r))
const never = new Promise<Response>(() => {})

/** A page that asked for a Hold and was left before the answer came. Gives the reference. */
async function leftDuringHold(b: ReturnType<typeof browser>, hours = 2) {
  const t = b.tab()
  t.start()
  t.basketIs(space(hours))
  b.answer = () => never
  t.hold(contact)
  await settled()
  b.answer = () => ({ kind: 'held', until: UNTIL })
  return b.posts.at(-1)!.ref
}
/** The same page, loaded again. */
async function reloadedDuringHold(b: ReturnType<typeof browser>) {
  const ref = await leftDuringHold(b)
  const after = b.tab()
  after.start()
  return { after, ref }
}

test('a reload before the answer to a Hold arrives finds the Hold again', async () => {
  const b = browser()
  const ref = await leftDuringHold(b)
  b.standing[ref] = held(2)

  const after = b.tab()
  after.start()
  after.basketIs(space(2))
  assert.equal(after.view().busy, 'checking')
  await settled()
  assert.equal(after.view().busy, null)
  assert.equal(after.view().stage, 'held')
  assert.equal(after.view().booking?.standing.state, 'held')
  assert.ok(after.view().booking?.message.includes(ref))
})

test('another tab takes over a Hold together with its Reward', async () => {
  const b = browser()
  b.points = member(30)
  const [one, two] = [b.tab(), b.tab()]
  for (const t of [one, two]) {
    t.start()
    t.basketIs(space(4))
    t.opened()
  }
  await settled()
  one.pickReward(7)
  b.points = member(20, 10)
  await one.hold(contact)
  assert.equal(two.view().stage, 'held')
  assert.equal(two.view().reward?.percent, 15)
  assert.equal(two.view().total, one.view().total)
})

test('a Hold that reaches the database just after the reload is found too', async () => {
  const b = browser()
  const { after, ref } = await reloadedDuringHold(b)
  b.onWait = () => { b.standing[ref] = held(2) }
  after.basketIs(space(2))
  await settled()
  assert.equal(after.view().stage, 'held')
})

test('a Hold that never arrived: the plain button is back, and the next Hold replaces the try', async () => {
  const b = browser()
  const { after, ref } = await reloadedDuringHold(b)
  after.basketIs(space(2))
  await settled()
  const v = after.view()
  assert.deepEqual([v.stage, v.busy, v.problem, v.keptState, v.booking], ['hold', null, null, null, null])
  await after.hold(contact)
  assert.deepEqual(b.posts.at(-1)!.replaces, [ref])
  assert.equal(after.view().stage, 'held')
})

test('no connection after the reload: it says we don’t know, and trying again is safe', async () => {
  const b = browser()
  const { after, ref } = await reloadedDuringHold(b)
  b.offline = true
  const offline = b.tab()
  offline.start()
  offline.basketIs(space(2))
  await settled()
  assert.deepEqual(offline.view().problem, { kind: 'failed' })
  assert.equal(offline.view().busy, null)
  b.offline = false
  await offline.hold(contact)
  assert.deepEqual(b.posts.at(-1)!.replaces, [ref])

})

test('while it checks, nothing can be held, but Services still go out with their message', async () => {
  const b = browser()
  const { after } = await reloadedDuringHold(b)
  after.basketIs(space(2))
  after.hold(contact)
  assert.equal(b.posts.length, 1)
  after.basketIs(services)
  assert.equal(after.view().busy, 'checking')
  assert.match(after.view().message ?? '', /Photo retouching/)
})

test('a try that was replaced while it was being looked up doesn’t come back', async () => {
  const b = browser()
  b.standing[await leftDuringHold(b)] = held(2)
  const t = b.tab()
  t.start()
  t.basketIs(services)
  t.startNew()
  await settled()
  assert.equal(t.view().booking, null)
})

/** A page with this Basket, held. */
async function holding(b: ReturnType<typeof browser>, hours = 2) {
  const t = b.tab()
  t.start()
  t.basketIs(space(hours))
  await t.hold(contact)
  const ref = b.posts.at(-1)!.ref
  b.standing[ref] = held(hours)
  return { t, ref }
}

test('a held Basket survives a reload, and changing it back brings the Hold back', async () => {
  const b = browser()
  const { ref } = await holding(b)
  const after = b.tab()
  after.start()
  after.basketIs(space(2))
  await settled()
  assert.equal(after.view().stage, 'held')
  assert.deepEqual(after.view().holding, [slot(2)])
  after.basketIs(space(3))
  assert.deepEqual([after.view().stage, after.view().keptState], ['hold', 'held'])
  after.basketIs(space(2))
  assert.equal(after.view().stage, 'held')
  assert.ok(after.view().message!.includes(ref))
})

test('holding a changed Basket replaces the Hold before it', async () => {
  const b = browser()
  const { t, ref } = await holding(b)
  t.basketIs(space(3))
  await t.hold(contact)
  assert.deepEqual(b.posts[1].replaces, [ref])
  assert.notEqual(b.posts[1].ref, ref)
  assert.equal(t.view().stage, 'held')
})

test('once a Hold ran out or was Cancelled, the same Basket is a new Booking', async () => {
  for (const state of ['ranOut', 'closed'] as const) {
    const b = browser()
    const { t, ref } = await holding(b)
    b.standing[ref] = { state }
    await t.checkHold()
    assert.deepEqual([t.view().stage, t.view().keptState], ['hold', state])
    await t.hold(contact)
    assert.notEqual(b.posts.at(-1)!.ref, ref)
    assert.deepEqual(b.posts.at(-1)!.replaces, [ref])
  }
})

test('a Confirmed Booking can’t be changed from the Basket, and is forgotten once its day has passed', async () => {
  const b = browser()
  const { t, ref } = await holding(b)
  b.standing[ref] = { state: 'confirmed', times: [slot(2)] }
  await t.checkHold()
  t.basketIs(space(3))
  assert.equal(t.view().stage, 'confirmed')
  b.now = new Date('2027-03-21T06:00:00Z')
  await t.checkHold()
  assert.equal(t.view().booking, null)
})

test('a Booking the owner Confirmed meanwhile is shown instead of a second one', async () => {
  const b = browser()
  const { t, ref } = await holding(b)
  t.basketIs(space(3))
  b.standing[ref] = { state: 'confirmed', times: [slot(2)] }
  b.answer = () => ({ kind: 'confirmed', ref })
  await t.hold(contact)
  await settled()
  assert.equal(t.view().stage, 'confirmed')
  assert.ok(t.view().booking!.message.includes(ref))
})

test('a Hold whose time is up while offline says it isn’t sure', async () => {
  const b = browser()
  const { t } = await holding(b)
  b.offline = true
  await t.checkHold()
  assert.equal(t.view().booking!.unsure, false)
  b.now = new Date('2027-03-16T07:00:00Z')
  await t.checkHold()
  assert.equal(t.view().booking!.unsure, true)
})

test('a time that just went is named; a lost answer is tried again under the same reference', async () => {
  const b = browser()
  const t = b.tab()
  t.start()
  t.basketIs(space(2))
  b.answer = () => ({ kind: 'taken', keys: ['x'] })
  await t.hold(contact)
  assert.deepEqual([t.view().problem?.kind, t.view().goneKeys], ['taken', ['x']])
  t.clearProblem()
  assert.equal(t.view().problem, null)
  b.answer = () => new TypeError('lost')
  await t.hold(contact)
  assert.equal(t.view().problem?.kind, 'failed')
  b.answer = () => ({ kind: 'held', until: UNTIL })
  await t.hold(contact)
  assert.equal(new Set(b.posts.map((p) => p.ref)).size, 1)
  assert.deepEqual([t.view().stage, t.view().goneKeys], ['held', []])
})

test('a refused Hold isn’t looked for after a reload; one that was lost before it still is', async () => {
  const b = browser()
  const t = b.tab()
  t.start()
  t.basketIs(space(2))
  b.answer = () => ({ kind: 'tooMany' })
  await t.hold(contact)
  const clean = b.tab()
  clean.start()
  assert.equal(clean.view().busy, null)
  b.answer = () => new TypeError('lost')
  await t.hold(contact)
  b.answer = () => 429
  await t.hold(contact)
  assert.equal(t.view().problem?.kind, 'tooOften')
  const looking = b.tab()
  looking.start()
  assert.equal(looking.view().busy, 'checking')
})

test('a changed Basket keeps its Reward, because the held Booking gives its Points back', async () => {
  const b = browser()
  b.points = member(10)
  const t = b.tab()
  t.start()
  t.basketIs(space(4))
  t.opened()
  await settled()
  t.pickReward(7)
  b.points = member(0, 10)
  await t.hold(contact)
  assert.equal(t.view().reward?.percent, 15)
  t.basketIs(space(5))
  assert.equal(t.view().reward?.percent, 15)
  assert.deepEqual(t.view().points, member(10))
  // Cancelled: the server has given them back already, so they aren't counted twice.
  b.standing[b.posts[0].ref] = { state: 'closed' }
  await t.checkHold()
  assert.deepEqual(t.view().points, member(0, 10))
  assert.equal(t.view().reward, null)
})

test('Services go on record as they are sent, and say so until one try succeeds', async () => {
  const b = browser()
  const t = b.tab()
  t.start()
  t.basketIs(services)
  assert.equal(t.view().stage, 'send')
  b.answer = () => 500
  await t.sendServices()
  assert.deepEqual(t.view().unsaved, [b.posts[0].ref])
  b.answer = () => 204
  await t.sendServices()
  assert.deepEqual(t.view().unsaved, [])
  b.answer = () => 500
  await t.sendServices()
  assert.deepEqual(t.view().unsaved, [])
  assert.equal(new Set(b.posts.map((p) => p.ref)).size, 1)
})

test('sending Services alone replaces the time held before, once that is on record', async () => {
  const b = browser()
  const { t, ref } = await holding(b)
  t.basketIs(services)
  b.answer = () => 500
  await t.sendServices()
  assert.equal(t.view().booking?.standing.state, 'held')
  b.answer = () => 204
  await t.sendServices()
  assert.deepEqual(b.posts.at(-1)!.replaces, [ref])
  assert.equal(t.view().booking, null)
  assert.equal(b.stored.has('imora-held-v1'), false)
})

test('an emptied Basket still says what is held, but forgets what ran out', async () => {
  const b = browser()
  const { t, ref } = await holding(b)
  t.basketIs(space(0))
  assert.deepEqual([t.view().stage, t.view().booking?.standing.state], ['empty', 'held'])
  b.standing[ref] = { state: 'ranOut' }
  await t.checkHold()
  assert.equal(t.view().keptState, null)
})

test('a new Basket leaves the held Booking alone and says which lines went with it', async () => {
  const b = browser()
  const { t } = await holding(b)
  const other = b.tab()
  other.start()
  assert.equal(t.startNew().length, 1)
  assert.equal(other.view().booking, null)
  t.basketIs(space(3))
  await t.hold(contact)
  assert.equal(b.posts.at(-1)!.replaces, undefined)
})

test('what an earlier version of the site stored still works; anything damaged is left out', async () => {
  const b = browser()
  const { ref } = await holding(b)
  const kept = JSON.parse(b.stored.get('imora-held-v1')!)
  assert.deepEqual(Object.keys(kept), ['send', 'standing'])
  b.stored.set('imora-tried-v1', JSON.stringify([kept.send, null, { ref: 'x' }]))
  b.stored.delete('imora-held-v1')
  const t = b.tab()
  t.start()
  t.basketIs(space(2))
  await settled()
  assert.ok(t.view().booking!.message.includes(ref))
  for (const bad of ['', '{', '{}', '{"send":{"ref":"x"}}']) {
    b.stored.set('imora-held-v1', bad)
    b.stored.set('imora-tried-v1', bad)
    const damaged = b.tab()
    damaged.start()
    assert.deepEqual([damaged.view().booking, damaged.view().busy], [null, null], bad)
  }
})

test('another tab with yesterday’s Prices takes over the Reward once its Prices are current', async () => {
  const b = browser()
  b.points = member(30)
  const [one, two] = [b.tab(), b.tab()]
  one.start()
  one.basketIs(space(4))
  one.opened()
  await settled()
  two.start()
  two.basketIs(space(3))
  one.pickReward(7)
  await one.hold(contact)
  assert.equal(two.view().stage, 'hold')
  two.basketIs(space(4))
  assert.equal(two.view().stage, 'held')
  assert.equal(two.view().reward?.percent, 15)
})

test('a Reward unpicked from a held Basket stays unpicked, and replaces the Hold', async () => {
  const b = browser()
  b.points = member(30)
  const t = b.tab()
  t.start()
  t.basketIs(space(4))
  t.opened()
  await settled()
  t.pickReward(7)
  await t.hold(contact)
  t.pickReward(null)
  assert.deepEqual([t.view().stage, t.view().reward], ['hold', null])
  await t.hold(contact)
  assert.deepEqual([b.posts[1].reward, b.posts[1].replaces], [undefined, [b.posts[0].ref]])
})

test('Services sent while a Hold with a Reward stands keep their reference when sent again', async () => {
  const b = browser()
  b.points = member(30)
  const t = b.tab()
  t.start()
  t.basketIs(space(4))
  t.opened()
  await settled()
  t.pickReward(7)
  await t.hold(contact)
  t.basketIs(services)
  b.answer = () => 500
  await t.sendServices()
  await t.sendServices()
  assert.equal(b.posts[1].ref, b.posts[2].ref)
})

test('a Hold that replaced another and ran out while the page was closed says so, not “cancelled”', async () => {
  const b = browser()
  const { ref } = await holding(b)
  const second = await leftDuringHold(b, 3)
  b.standing = { [ref]: { state: 'closed' }, [second]: { state: 'ranOut' } }
  const t = b.tab()
  t.start()
  t.basketIs(space(3))
  await settled()
  assert.deepEqual([t.view().stage, t.view().keptState], ['hold', 'ranOut'])
})

test('a Hold that is gone while a later try is still unknown doesn’t say “cancelled”', async () => {
  const b = browser()
  const { ref } = await holding(b)
  await leftDuringHold(b, 3)
  b.standing = { [ref]: { state: 'closed' } }
  const t = b.tab()
  t.start()
  t.basketIs(space(3))
  await settled()
  assert.deepEqual([t.view().stage, t.view().keptState], ['hold', null])
})

test('a try that isn’t on record is looked for once, not on every page', async () => {
  const b = browser()
  const { after, ref } = await reloadedDuringHold(b)
  await settled()
  const next = b.tab()
  next.start()
  assert.equal(next.view().busy, null)
  // The page that looked still replaces it, in case it lands after all.
  after.basketIs(space(2))
  await after.hold(contact)
  assert.deepEqual(b.posts.at(-1)!.replaces, [ref])
})

test('two tabs remember their tries side by side', async () => {
  const b = browser()
  const other = b.tab()
  other.start()
  other.basketIs(space(4))
  const ref = await leftDuringHold(b)
  await other.hold(contact)
  b.standing[ref] = held(2)
  const t = b.tab()
  t.start()
  await settled()
  assert.ok(b.asked.includes(ref))
})

test('a Space added while it checks shows its own total, without the Reward of what was there before', async () => {
  const b = browser()
  const { after } = await reloadedDuringHold(b)
  after.basketIs(services)
  after.basketIs(space(2))
  assert.equal(after.view().busy, 'checking')
  assert.deepEqual([after.view().total, after.view().message], [5000, null])
})

test('a Price that changed: nothing is held, the Basket is priced again, and the next press sends the new total', async () => {
  const b = browser()
  const t = b.tab()
  t.start()
  t.basketIs(space(2))
  b.answer = () => ({ kind: 'prices' })
  b.onRefreshPrices = () => t.basketIs(resolveBasket([hire(2)], dearer, '2027-03-15'))
  await t.hold(contact)
  assert.deepEqual([t.view().stage, t.view().problem?.kind, t.view().total, t.view().busy], ['hold', 'prices', 6000, null])
  b.answer = () => ({ kind: 'held', until: UNTIL })
  await t.hold(contact)
  assert.deepEqual(b.posts.map((p) => p.total), [5000, 6000])
  assert.equal(new Set(b.posts.map((p) => p.ref)).size, 2)
  assert.equal(t.view().stage, 'held')
})

test('a Reward that can’t be used is taken off, and the next press holds the time without it', async () => {
  const b = browser()
  b.points = member(10)
  const t = b.tab()
  t.start()
  t.basketIs(space(4))
  t.opened()
  await settled()
  t.pickReward(7)
  b.points = member(0, 10)
  b.answer = () => ({ kind: 'reward' })
  await t.hold(contact)
  assert.deepEqual([t.view().problem?.kind, t.view().reward, t.view().total], ['reward', null, 10000])
  b.answer = () => ({ kind: 'held', until: UNTIL })
  await t.hold(contact)
  assert.deepEqual([b.posts[1].reward, b.posts[1].total], [undefined, 10000])
})

test('Services sent just after the owner Confirmed the time: says both stand, until the Basket changes', async () => {
  const b = browser()
  const { t } = await holding(b)
  t.basketIs(services)
  assert.equal(t.view().apart, false)
  b.answer = () => ({ kind: 'apart' })
  await t.sendServices()
  assert.deepEqual([t.view().apart, t.view().unsaved, t.view().booking, t.view().stage], [true, [], null, 'send'])
  t.basketIs(space(3))
  assert.equal(t.view().apart, false)
  // The Confirmed Booking isn't this Basket's any more.
  b.answer = () => ({ kind: 'held', until: UNTIL })
  await t.hold(contact)
  assert.equal(b.posts.at(-1)!.replaces, undefined)
})

test('it still says both stand when the Basket changed before the answer came', async () => {
  for (const next of [space(3), space(0)]) {
    const b = browser()
    const { t } = await holding(b)
    t.basketIs(services)
    b.answer = () => ({ kind: 'apart' })
    const sending = t.sendServices()
    t.basketIs(next)
    await sending
    assert.equal(t.view().apart, true)
    t.basketIs(space(4))
    assert.equal(t.view().apart, false)
  }
})

// Two things at the same moment, on a real Neon database: the in-process one used by
// `npm test` handles one request at a time, so it can't prove these.
// Run with `npm run test:live`. Preview database only; everything it adds is removed.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { eq, like, sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { bookings, members, pointsEntries } from '../db/schema.ts'
import { addMember, book } from '../db/testing.ts'
import { pointsHistory } from '../members/rewards-db.ts'
import { applyRewardToBooking, pointsStanding, rewardLevels } from '../rewards/db.ts'
import { adjustPoints, cancelBookingById, getBooking, markBookingDone } from './db.ts'

const PREVIEW_HOST = 'ep-bitter-brook'
if (!new URL(process.env.DATABASE_URL ?? 'none://').hostname.startsWith(PREVIEW_HOST)) {
  throw new Error('test:live only runs on the preview database. Check DATABASE_URL in .env.development.local.')
}

const ID = `live-test-${Date.now()}`
const newBooking = () => book(ID)
const times = <T>(n: number, run: () => Promise<T>) => Promise.all(Array.from({ length: n }, run))
const entries = async (note: RegExp) => (await pointsHistory(ID)).filter((e) => note.test(e.note)).map((e) => e.points)

/** Also clears what an interrupted run left behind. */
async function removeTestData() {
  await db().delete(bookings).where(like(bookings.memberId, 'live-test-%'))
  await db().delete(members).where(like(members.id, 'live-test-%'))
}

before(async () => {
  await removeTestData()
  await addMember(ID, `000${Date.now()}`)
})
after(removeTestData)

test('the same Points can’t be held for several Bookings at once', async () => {
  const [level] = await rewardLevels()
  await adjustPoints(ID, level.points, 'start')
  const ids = await times(5, newBooking)
  const results = await Promise.all(ids.map((id) => applyRewardToBooking(id, level.id)))
  assert.equal(results.filter((r) => r.ok).length, 1)
  assert.deepEqual(await pointsStanding(ID).then(({ available, held }) => [available, held]), [0, level.points])
})

test('Job done pressed several times at once gives its Points once', async () => {
  const id = await newBooking()
  const { ref } = (await getBooking(id))!.booking
  const results = await times(4, () => markBookingDone(id, '', false))
  assert.equal(results.filter((r) => r.ok).length, 1)
  assert.deepEqual(await entries(new RegExp(ref)), [1])
})

test('Job done and Cancel at the same moment: one wins, and Points follow only Job done', async () => {
  for (let round = 0; round < 4; round++) {
    const id = await newBooking()
    const both = [() => markBookingDone(id, '', false), () => cancelBookingById(id)]
    const results = await Promise.all((round % 2 ? both.reverse() : both).map((run) => run()))
    assert.equal(results.filter((r) => r.ok).length, 1)
    const { state, ref } = (await getBooking(id))!.booking
    assert.deepEqual(await entries(new RegExp(ref)), state === 'done' ? [1] : [])
  }
})

test('several page loads expire the same Points once', async () => {
  await markBookingDone(await newBooking(), '7', false)
  // 13 months pass, for this Member only.
  const back = sql`interval '13 months'`
  await db().update(bookings).set({ updatedAt: sql`${bookings.updatedAt} - ${back}`, doneAt: sql`${bookings.doneAt} - ${back}` }).where(eq(bookings.memberId, ID))
  await db().update(pointsEntries).set({ createdAt: sql`${pointsEntries.createdAt} - ${back}` }).where(eq(pointsEntries.memberId, ID))
  await times(5, () => pointsStanding(ID))
  assert.equal((await entries(/^Points expired$/)).length, 1)
  assert.equal((await pointsStanding(ID)).available, 0)
})

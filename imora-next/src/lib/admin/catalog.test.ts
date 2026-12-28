import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { clearTables, useTestDatabase } from '../db/testing.ts'
import { loadCatalog } from '../services/repo.ts'
import type { Discount, DiscountTarget } from '../services/types.ts'
import { deleteItem, hiddenByDeleting, savePackage, saveDiscount, saveSpace, saveStudioPackage, saveSubService, setVisible } from './catalog.ts'

const extraHour = { service: 'photography' as const, name: 'Extra hour', description: '', inclusions: [], price: 5000, repeatable: true, visible: true }
const album = { ...extraHour, name: 'Album', price: 20000 }
const pkg = (items: string[]) => ({
  service: 'photography' as const, name: 'Gold', description: '', inclusions: [], price: 90000, visible: true,
  items: items.map((subServiceId) => ({ subServiceId, quantity: 1 })),
})
const sale = (target: DiscountTarget): Omit<Discount, 'id'> => ({ name: 'New Year Sale', kind: 'percent', value: 10, target, visible: true })

const subServices = () => db().select().from(t.subServices)
const discounts = () => db().select().from(t.discounts)
const idOf = async (name: string) => (await subServices()).find((s) => s.name === name)!.id
const add = async (value: typeof extraHour) => {
  assert.equal(await saveSubService(null, value), null)
  return idOf(value.name)
}
const addSale = async (target: DiscountTarget) => {
  assert.equal(await saveDiscount(null, sale(target)), null)
  return (await discounts())[0].id
}
const addPackage = async (items: string[]) => {
  assert.equal(await savePackage(null, pkg(items)), null)
  return (await db().select().from(t.packages))[0].id
}

before(useTestDatabase)
beforeEach(async () => {
  await clearTables()
  await db().insert(t.services).values({ slug: 'photography', name: 'Photography', summary: '', description: '', coverImage: '' })
})

test('saving changes what is there', async () => {
  const id = await add(extraHour)
  assert.equal(await saveSubService(id, { ...extraHour, price: 6000 }), null)
  assert.deepEqual((await subServices()).map((s) => [s.id, s.price]), [[id, 6000]])
})

test('saving something deleted in another tab says so, and doesn’t bring it back', async () => {
  const id = await add(extraHour)
  const p = await addPackage([await add(album)])
  const d = await addSale({ type: 'everything' })
  for (const [kind, x] of [['subService', id], ['package', p], ['discount', d]] as const) assert.deepEqual(await deleteItem(kind, x), {})
  assert.match((await saveSubService(id, extraHour))?.error ?? '', /deleted in the meantime/)
  assert.match((await savePackage(p, pkg([await idOf('Album')])))?.error ?? '', /deleted in the meantime/)
  assert.match((await saveDiscount(d, sale({ type: 'everything' })))?.error ?? '', /deleted in the meantime/)
  assert.equal((await subServices()).length, 1)
  assert.equal((await discounts()).length, 0)
})

test('the Visible switch says when the item is gone', async () => {
  const id = await add(extraHour)
  assert.deepEqual(await setVisible('subService', id, false), {})
  assert.equal((await subServices())[0].visible, false)
  await deleteItem('subService', id)
  assert.match((await setVisible('subService', id, true)).message ?? '', /deleted in the meantime/)
})

test('a Discount can’t name something that was deleted', async () => {
  const id = await add(extraHour)
  const kept = await add(album)
  const p = await addPackage([kept])
  await deleteItem('subService', id)
  assert.match((await saveDiscount(null, sale({ type: 'subServices', ids: [kept, id] })))?.errors?.target ?? '', /no longer exists/)
  assert.match((await saveDiscount(null, sale({ type: 'packages', ids: [id] })))?.errors?.target ?? '', /no longer exists/)
  assert.equal(await saveDiscount(null, sale({ type: 'packages', ids: [p] })), null)
})

test('deleting an item takes it out of its Discounts, and hides one left with nothing', async () => {
  const [a, b] = [await add(extraHour), await add(album)]
  await addSale({ type: 'subServices', ids: [a, b] })
  await deleteItem('subService', a)
  assert.deepEqual((await discounts()).map((d) => [d.target, d.visible]), [[{ type: 'subServices', ids: [b] }, true]])
  await deleteItem('subService', b)
  assert.deepEqual((await discounts()).map((d) => [d.target, d.visible]), [[{ type: 'subServices', ids: [] }, false]])
})

test('deleting an item leaves other Discounts alone', async () => {
  const [a, b] = [await add(extraHour), await add(album)]
  for (const target of [{ type: 'everything' }, { type: 'service', service: 'photography' }, { type: 'subServices', ids: [b] }] as DiscountTarget[]) await saveDiscount(null, sale(target))
  await saveDiscount(null, { ...sale({ type: 'subServices', ids: [a, b] }), visible: false })
  await deleteItem('subService', a)
  assert.deepEqual((await discounts()).filter((d) => d.visible).map((d) => d.target).sort((x, y) => x.type.localeCompare(y.type)), [
    { type: 'everything' }, { type: 'service', service: 'photography' }, { type: 'subServices', ids: [b] },
  ])
  assert.equal((await discounts()).filter((d) => !d.visible).length, 1, 'a hidden one stays hidden')
})

test('if a Discount can’t be changed, the item isn’t deleted either', async () => {
  const id = await add(extraHour)
  await addSale({ type: 'subServices', ids: [id] })
  await db().execute(sql`create function no_changes() returns trigger language plpgsql as $$ begin raise exception 'down'; end $$`)
  await db().execute(sql`create trigger no_changes before update on discounts for each row execute function no_changes()`)
  try {
    await assert.rejects(deleteItem('subService', id))
  } finally {
    await db().execute(sql`drop function no_changes cascade`)
  }
  assert.equal((await subServices()).length, 1)
})

test('a Sub-service that is part of a Package can’t be deleted, and its Discounts stay', async () => {
  const id = await add(extraHour)
  await addPackage([id])
  await addSale({ type: 'subServices', ids: [id] })
  assert.match((await deleteItem('subService', id)).message ?? '', /part of Gold/)
  assert.equal((await subServices()).length, 1)
  assert.deepEqual((await discounts())[0].target, { type: 'subServices', ids: [id] })
})

test('the Delete question names only the visible Discounts that would be left with nothing', () => {
  const d = (name: string, target: DiscountTarget, visible = true): Discount => ({ ...sale(target), id: name, name, visible })
  const all = [
    d('only a', { type: 'subServices', ids: ['a'] }), d('a and b', { type: 'subServices', ids: ['a', 'b'] }), d('everything', { type: 'everything' }),
    d('hidden', { type: 'subServices', ids: ['a'] }, false), d('empty', { type: 'subServices', ids: [] }), d('package a', { type: 'packages', ids: ['a'] }),
  ]
  const c = { discounts: all, packages: [] }
  assert.deepEqual(hiddenByDeleting(c, 'subService', 'a'), ['only a'])
  assert.deepEqual(hiddenByDeleting(c, 'package', 'a'), ['package a'])
  assert.deepEqual(hiddenByDeleting(c, 'subService', 'b'), [])
  // One in a Package can't be deleted, so nothing gets hidden.
  assert.deepEqual(hiddenByDeleting({ ...c, packages: [{ id: 'p', ...pkg(['a']) }] }, 'subService', 'a'), [])
})

const audioStudio = { summary: 'Quiet', description: 'A treated Space.', photos: ['/spaces/audio-studio.jpg'], coverFocus: 'center' as const, inclusions: ['Wi-Fi'], hourlyPrice: 8000 }
const session = { space: 'audio-studio' as const, name: 'Voice session', hours: 2, inclusions: ['Microphone'], price: 18000, visible: true }
const addSpace = () => db().insert(t.spaces).values({ slug: 'audio-studio', name: 'Audio Studio', ...audioStudio })
const studioPackages = async () => (await loadCatalog()).studioPackages
const addSession = async (value = session) => {
  assert.equal(await saveStudioPackage(null, value), null)
  return (await studioPackages()).find((p) => p.name === value.name)!.id
}

test('saving a Space changes what is in it, but not its name or address', async () => {
  await addSpace()
  const changed = { ...audioStudio, hourlyPrice: 9000, photos: ['https://x.public.blob.vercel-storage.com/a.jpg', ...audioStudio.photos], coverFocus: 'left' as const }
  assert.equal(await saveSpace('audio-studio', changed), null)
  assert.deepEqual((await loadCatalog()).spaces, [{ slug: 'audio-studio', name: 'Audio Studio', ...changed }])
})

test('saving a Space that isn’t in the database says so', async () => {
  assert.match((await saveSpace('color-wall', audioStudio))?.error ?? '', /set up/)
})

test('Studio packages are saved, changed and listed shortest first', async () => {
  await addSpace()
  await addSession({ ...session, name: 'Album day', hours: 8, price: 60000 })
  const id = await addSession()
  assert.equal(await saveStudioPackage(id, { ...session, price: 19000 }), null)
  assert.deepEqual((await studioPackages()).map((p) => [p.name, p.price]), [['Voice session', 19000], ['Album day', 60000]])
})

test('a Studio package can be hidden and deleted, and saving a deleted one says so', async () => {
  await addSpace()
  const id = await addSession()
  assert.deepEqual(await setVisible('studioPackage', id, false), {})
  assert.equal((await studioPackages())[0].visible, false)
  assert.deepEqual(await deleteItem('studioPackage', id), {})
  assert.match((await saveStudioPackage(id, session))?.error ?? '', /deleted in the meantime/)
  assert.deepEqual(await studioPackages(), [])
})

test('deleting a Studio package takes it out of its Discounts, and hides one left with nothing', async () => {
  await addSpace()
  const [a, b] = [await addSession(), await addSession({ ...session, name: 'Album day' })]
  await addSale({ type: 'studioPackages', ids: [a, b] })
  await deleteItem('studioPackage', a)
  assert.deepEqual((await discounts()).map((d) => [d.target, d.visible]), [[{ type: 'studioPackages', ids: [b] }, true]])
  assert.deepEqual(hiddenByDeleting(await loadCatalog(), 'studioPackage', b), ['New Year Sale'])
  await deleteItem('studioPackage', b)
  assert.deepEqual((await discounts()).map((d) => [d.target, d.visible]), [[{ type: 'studioPackages', ids: [] }, false]])
  assert.match((await saveDiscount(null, sale({ type: 'studioPackages', ids: [a] })))?.errors?.target ?? '', /no longer exists/)
})

import { before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import * as t from '../db/schema.ts'
import { clearTables, useTestDatabase } from '../db/testing.ts'
import type { Discount, DiscountTarget } from '../services/types.ts'
import { deleteItem, hiddenByDeleting, savePackage, saveDiscount, saveSubService, setVisible } from './catalog.ts'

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

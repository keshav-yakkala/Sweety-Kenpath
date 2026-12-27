import { beforeAll, afterAll, it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../server/app.js'
import { isolatedDatabase } from './db.js'
import { messages, slots } from '../shared/model.js'
import { todayInIndia, shiftDay } from '../shared/calendar.js'

let store: Awaited<ReturnType<typeof isolatedDatabase>>
let alice: ReturnType<typeof request.agent>
let bob: typeof alice
let userId: string
const sample = { date: '2024-02-29', slot: 'After lunch', value: 119 }

beforeAll(async () => {
  store = await isolatedDatabase()
  const app = createApp(store.db, false)
  alice = request.agent(app).set('X-Sweety', '1')
  bob = request.agent(app).set('X-Sweety', '1')
  const password = 'fictional@123'
  const res = await alice
    .post('/auth/register')
    .send({ name: 'Alice', email: 'a@example.org', password })
    .expect(201)
  userId = res.body.user.id
  await bob
    .post('/auth/register')
    .send({ name: 'Bob', email: 'b@example.org', password })
    .expect(201)
})
afterAll(async () => {
  await store?.close()
})

it('enforces owner filters on read, list, create, edit and delete', async () => {
  const { body } = await bob
    .post('/readings')
    .send({ ...sample, userId })
    .expect(201)
  const path = '/readings/' + body.id
  expect((await bob.get(path)).body).toEqual({ ...sample, id: body.id })
  expect((await alice.get('/readings')).body.readings).toEqual([])
  await alice.get(path).expect(404)
  await alice
    .put(path)
    .send({ ...sample, value: 200 })
    .expect(404)
  await alice.delete(path).expect(404)
  expect((await bob.get(path)).body.value).toBe(119)
  const updated = await bob
    .put(path)
    .send({ ...sample, slot: slots[0], date: '2024-03-01', value: 40 })
    .expect(200)
  expect(updated.body).toMatchObject({ slot: slots[0], date: '2024-03-01', value: 40 })
  await bob.delete(path).expect(204)
  await bob.get(path).expect(404)
  await bob.get('/readings/bad-id').expect(404)
})

it('accepts both limits and validates every field on create and edit', async () => {
  const { body } = await alice
    .post('/readings')
    .send({ ...sample, value: 40 })
    .expect(201)
  const path = '/readings/' + body.id
  await alice
    .put(path)
    .send({ ...sample, value: 600 })
    .expect(200)
  for (const [patch, message] of [
    [{ value: undefined }, messages.missing],
    [{ value: null }, messages.missing],
    [{ value: ' ' }, messages.missing],
    [{ value: 39 }, messages.range],
    [{ value: 601 }, messages.range],
    [{ value: 89.9 }, messages.range],
    [{ value: '99' }, messages.range],
    [{ slot: 'morning' }, messages.slot],
    [{ slot: undefined }, messages.slot],
    [{ date: '2023-02-29' }, messages.date],
    [{ date: shiftDay(todayInIndia(), 1) }, messages.future],
  ] as const) {
    for (const req of [alice.post('/readings'), alice.put(path)]) {
      const res = await req.send({ ...sample, ...patch }).expect(400)
      expect(res.body.error).toBe(message)
    }
  }
  expect((await alice.get(path)).body.value).toBe(600)
  await alice.delete(path).expect(204)
})

it('admits one concurrent insert, resolves full-day conflicts and lets an existing row change', async () => {
  const attempts = await Promise.all(
    Array.from({ length: 6 }, () => alice.post('/readings').send(sample)),
  )
  expect(attempts.filter((r) => r.status === 201)).toHaveLength(1)
  for (const res of attempts.filter((r) => r.status !== 201)) {
    expect(res.status).toBe(409)
    expect(res.body.error).toBe('You already have an After lunch reading for this date.')
  }
  const path = '/readings/' + attempts.find((r) => r.status === 201)!.body.id
  const other = await alice
    .post('/readings')
    .send({ ...sample, slot: slots[0] })
    .expect(201)
  await alice
    .put('/readings/' + other.body.id)
    .send(sample)
    .expect(409)
  await alice
    .post('/readings')
    .send({ ...sample, slot: slots[1] })
    .expect(201)
  const last = await Promise.all(
    [3, 3].map((i) => alice.post('/readings').send({ ...sample, slot: slots[i] })),
  )
  expect(last.map((r) => r.status).sort()).toEqual([201, 409])
  expect(last.find((r) => r.status === 409)!.body.error).toBe(messages.full)
  await alice
    .put(path)
    .send({ ...sample, value: 120 })
    .expect(200)
  const extra = await alice
    .post('/readings')
    .send({ ...sample, date: '2024-02-28' })
    .expect(201)
  const move = await alice
    .put('/readings/' + extra.body.id)
    .send(sample)
    .expect(409)
  expect(move.body.error).toBe(messages.full)
  const daily = (await alice.get('/reports?date=2024-02-29')).body.daily
  expect(daily.readings.map((x: { slot: string }) => x.slot)).toEqual(slots)
  expect(daily.count).toBe(4)
})

it('guards constraints even if a client bypasses Express', async () => {
  const insert = (date: string, slot: string, value: number | null) =>
    store.db.query('INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [
      userId,
      date,
      slot,
      value,
    ])
  for (const value of [39, 600.1, 121.5, 601, null])
    await expect(insert('2021-02-01', slots[0], value)).rejects.toMatchObject({
      code: value === null ? '23502' : '23514',
    })
  await expect(insert('2021-02-01', 'Unknown', 80)).rejects.toMatchObject({ code: '22P02' })
  await expect(insert(shiftDay(todayInIndia(), 1), slots[0], 80)).rejects.toMatchObject({
    constraint: 'reading_date_in_future',
  })
  await insert('2021-02-01', slots[0], 80)
  await expect(insert('2021-02-01', slots[0], 80)).rejects.toMatchObject({ code: '23505' })
})

it('anchors ranges, rounds by reading, excludes later dates and other users, and handles empty dates', async () => {
  const add = (date: string, value: number, i = 0) =>
    alice.post('/readings').send({ date, value, slot: slots[i] }).expect(201)
  await add('2023-12-01', 100)
  await add('2023-12-31', 120)
  await add('2024-01-01', 99)
  await add('2024-01-15', 102)
  await add('2024-01-15', 107, 1)
  await add('2024-01-16', 590)
  await bob
    .post('/readings')
    .send({ ...sample, date: '2024-01-15', value: 540 })
    .expect(201)
  const { body } = await alice.get('/reports?date=2024-01-15').expect(200)
  expect(body.previousMonth).toEqual({
    from: '2023-12-01',
    to: '2023-12-31',
    count: 2,
    highest: 120,
    lowest: 100,
    average: 110,
  })
  expect(body.monthToDate).toEqual({
    from: '2024-01-01',
    to: '2024-01-15',
    count: 3,
    highest: 107,
    lowest: 99,
    average: 102.7,
  })
  expect(body.daily).toMatchObject({ count: 2, highest: 107, lowest: 102, average: 104.5 })
  const march = (await alice.get('/reports?date=2024-03-01')).body
  expect(march.previousMonth.to).toBe('2024-02-29')
  expect(march.daily).toMatchObject({
    count: 0,
    highest: null,
    lowest: null,
    average: null,
    readings: [],
  })
  await alice.get('/reports?date=2023-02-29').expect(400)
  await alice.get('/reports?date=9999-12-31').expect(400)
})

it('paginates per user in stable slot order and validates bounds', async () => {
  const day = '2020-06-05'
  const person = request.agent(createApp(store.db, false)).set('X-Sweety', '1')
  await person
    .post('/auth/register')
    .send({ name: 'Pages', email: 'pages@example.org', password: 'testing-pages' })
    .expect(201)
  for (const slot of [...slots].reverse())
    await person.post('/readings').send({ date: day, slot, value: 95 }).expect(201)
  const first = (await person.get('/readings?page=1&limit=2')).body
  const second = (await person.get('/readings?page=2&limit=2')).body
  expect(first).toMatchObject({ page: 1, limit: 2, total: 4 })
  expect([...first.readings, ...second.readings].map((r) => r.slot)).toEqual(slots)
  expect((await person.get('/readings?page=9&limit=2')).body).toEqual({
    page: 9,
    limit: 2,
    total: 4,
    readings: [],
  })
  for (const bad of ['page=-1', 'limit=101', 'limit=0', 'page=abc', 'page=1&page=2', 'limit=1.5'])
    await person.get('/readings?' + bad).expect(400)
})

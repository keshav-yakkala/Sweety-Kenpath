import { afterAll, beforeAll, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../server/app.js'
import { isolatedDatabase } from './db.js'
import { slots } from '../shared/model.js'
import { todayInIndia, shiftDay } from '../shared/calendar.js'

let storage: Awaited<ReturnType<typeof isolatedDatabase>>
let app: ReturnType<typeof createApp>
let a: ReturnType<typeof request.agent>, b: typeof a
beforeAll(async () => {
  storage = await isolatedDatabase()
  app = createApp(storage.db, false)
  a = request.agent(app).set('X-Sweety', '1')
  b = request.agent(app).set('X-Sweety', '1')
  for (const [i, account] of [a, b].entries()) {
    await account
      .post('/auth/register')
      .send({ name: 'Example', email: 'user' + i + '@example.org', password: 'fictional-only' })
      .expect(201)
  }
  for (const [date, slot, value] of [
    ['2024-02-28', slots[0], 94],
    ['2024-02-29', slots[0], 105],
    ['2024-02-29', slots[2], 111],
    ['2024-03-01', slots[2], 120],
  ]) {
    await a.post('/readings').send({ date, slot, value }).expect(201)
  }
  await b.post('/readings').send({ date: '2024-02-29', slot: slots[2], value: 599 }).expect(201)
})
afterAll(async () => {
  await storage?.close()
})
it('exports the signed-in account only and includes every matching page', async () => {
  await request(app).get('/readings/export.csv').expect(401)
  const file = await a.get('/readings/export.csv?limit=1&page=3&userId=other').expect(200)
  expect(file.headers['content-disposition']).toContain('attachment')
  expect(file.headers['content-type']).toContain('text/csv')
  expect(file.headers['cache-control']).toBe('no-store')
  expect(file.text).toBe(
    'Date,Time slot,Glucose (mg/dl)\r\n2024-03-01,"After lunch",120\r\n2024-02-29,"Morning (fasting)",105\r\n2024-02-29,"After lunch",111\r\n2024-02-28,"Morning (fasting)",94\r\n',
  )
  const other = await b.get('/readings/export.csv').expect(200)
  expect(other.text).toContain('599')
  expect(other.text).not.toContain('111')
})
it('uses inclusive dates and combines search with exact time slot filters', async () => {
  const filters = { from: '2024-02-29', to: '2024-03-01', slot: slots[2], q: 'LUNCH' }
  const page = await a
    .get('/readings')
    .query({ ...filters, limit: 1 })
    .expect(200)
  expect(page.body.total).toBe(2)
  expect(page.body.readings[0].value).toBe(120)
  const csv = await a
    .get('/readings/export.csv')
    .query({ ...filters, q: '111' })
    .expect(200)
  expect(csv.text).toBe('Date,Time slot,Glucose (mg/dl)\r\n2024-02-29,"After lunch",111\r\n')
  const day = await a.get('/readings').query({ from: '2024-02-29', to: '2024-02-29' }).expect(200)
  expect(day.body.total).toBe(2)
  expect((await a.get('/readings').query({ q: '%' })).body.total).toBe(0)
  expect((await a.get('/readings/export.csv').query({ q: 'not present' })).text).toBe(
    'Date,Time slot,Glucose (mg/dl)\r\n',
  )
})
it('rejects malformed, reversed or future ranges and invalid slots in both routes', async () => {
  for (const path of ['/readings', '/readings/export.csv']) {
    for (const filters of [
      { from: '2023-02-29' },
      { to: shiftDay(todayInIndia(), 1) },
      { from: '2024-03-01', to: '2024-02-29' },
      { slot: 'noon' },
      { q: 'x'.repeat(61) },
      { q: ['two', 'queries'] },
    ]) {
      await a.get(path).query(filters).expect(400)
    }
  }
})

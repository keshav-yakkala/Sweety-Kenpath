import { beforeAll, afterAll, it, expect } from 'vitest'
import request from 'supertest'
import bcrypt from 'bcrypt'
import { createApp } from '../server/app.js'
import { isolatedDatabase } from './db.js'

let storage: Awaited<ReturnType<typeof isolatedDatabase>>
let app: ReturnType<typeof createApp>
const details = { name: 'Test Reader', email: 'Test@Example.org ', password: 'for-test-only' }
beforeAll(async () => {
  storage = await isolatedDatabase()
  app = createApp(storage.db, false)
})
afterAll(async () => {
  await storage?.close()
})

it('hashes passwords, normalizes email and revokes the session at logout', async () => {
  const browser = request.agent(app).set('X-Sweety', '1')
  const rsp = await browser.post('/auth/register').send(details).expect(201)
  expect(rsp.body.user).toEqual({
    id: expect.any(String),
    name: details.name,
    role: 'patient',
    email: 'test@example.org',
  })
  const cookie = String(rsp.headers['set-cookie']![0])
  expect(cookie).toContain('HttpOnly')
  expect(cookie).toContain('SameSite=Lax')
  const saved = (
    await storage.db.query(
      'SELECT password_hash, token_hash FROM users JOIN sessions ON id=user_id',
    )
  ).rows[0]
  expect(await bcrypt.compare(details.password, saved.password_hash)).toBe(true)
  expect(cookie).not.toContain(saved.token_hash)
  expect((await browser.get('/auth/me')).body.user).toEqual(rsp.body.user)
  await browser
    .post('/auth/register')
    .send({ ...details, email: 'test@example.org' })
    .expect(409)
  await browser.post('/auth/logout').expect(204)
  await request(app).get('/readings').set('Cookie', cookie.split(';')[0]!).expect(401)
  await browser
    .post('/auth/login')
    .send({ ...details, password: 'wrong' })
    .expect(401)
  const login = await browser.post('/auth/login').send(details).expect(200)
  expect(login.body.user).toEqual(rsp.body.user)
  await storage.db.query("UPDATE sessions SET expires_at=now()-interval '1 second'")
  expect((await browser.get('/auth/me')).body.user).toBeNull()
})
it('rejects unauthenticated access, unsafe requests, malformed data and overlong bcrypt input', async () => {
  await request(app).get('/reports').expect(401)
  await request(app).post('/auth/login').send(details).expect(403)
  const agent = request.agent(app).set('X-Sweety', '1')
  for (const bad of [
    { name: ' ' },
    { password: 'short' },
    { password: '🎁'.repeat(19) },
    { email: 'two@@example.org' },
  ]) {
    await agent
      .post('/auth/register')
      .send({ ...details, ...bad })
      .expect(400)
  }
  await agent.post('/auth/login').type('json').send('{').expect(400)
})

import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import request from 'supertest'
import { it, expect } from 'vitest'
import { ReportCache } from '../server/cache.js'
import { createApp } from '../server/app.js'
import { isolatedDatabase } from './db.js'
import { slots } from '../shared/model.js'

const url = process.env.TEST_REDIS_URL

it.skipIf(!url)(
  'caches authorized snapshots, invalidates writes and ignores stale refills and Redis outages',
  async () => {
    const storage = await isolatedDatabase()
    const prefix = 'cachetest-' + randomUUID()
    const cache = new ReportCache(url!, prefix)
    try {
      if (cache.redis.status !== 'ready') await once(cache.redis, 'ready')
      const app = createApp(storage.db, false, cache)
      const agent = request.agent(app).set('X-Sweety', '1')
      const other = request.agent(app).set('X-Sweety', '1')
      const register = async (account: typeof agent, name: string) =>
        (
          await account
            .post('/auth/register')
            .send({ name, email: name + '@example.org', password: 'test-password' })
            .expect(201)
        ).body.user.id
      const patient = await register(agent, 'patient')
      const second = await register(other, 'other')
      const date = '2024-02-29',
        path = '/reports?date=' + date
      const reading = { date, slot: slots[1], value: 111 }
      const get = async (expected: string) =>
        (await agent.get(path).expect(200).expect('X-Report-Cache', expected)).body
      const old = await get('MISS')
      expect((await get('HIT')).daily.count).toBe(0)
      const id = (await agent.post('/readings').send(reading).expect(201)).body.id
      expect(await cache.read(patient, '0', date)).toBeUndefined()
      // A reader finishing after invalidation can only write the old generation.
      await cache.store(patient, '0', date, old)
      expect((await get('MISS')).daily.average).toBe(111)
      expect((await get('HIT')).daily.average).toBe(111)
      expect((await other.get(path)).body.daily.count).toBe(0)
      await storage.db.query("UPDATE users SET role='doctor' WHERE id=$1", [second])
      const doctorPath = '/doctor/patients/' + patient + path
      await other.get(doctorPath).expect(404)
      await storage.db.query('INSERT INTO doctor_patients(doctor_id,patient_id) VALUES ($1,$2)', [
        second,
        patient,
      ])
      await other.get(doctorPath).expect('X-Report-Cache', 'HIT')
      await storage.db.query('DELETE FROM doctor_patients')
      await other.get(doctorPath).expect(404)
      await agent
        .put('/readings/' + id)
        .send({ ...reading, value: 123 })
        .expect(200)
      expect((await get('MISS')).daily.average).toBe(123)
      await agent
        .put('/readings/' + id)
        .send({ ...reading, date: '2024-03-01' })
        .expect(200)
      expect((await get('MISS')).daily.count).toBe(0)
      const march = '/reports?date=2024-03-01'
      expect((await agent.get(march)).body.daily.average).toBe(111)
      await agent.delete('/readings/' + id).expect(204)
      expect((await agent.get(march).expect('X-Report-Cache', 'MISS')).body.daily.count).toBe(0)
      await cache.clear(patient, '0')
      await cache.clear(patient, '4')
      await cache.clear(second, '0')
      cache.close()
      await agent.post('/readings').send(reading).expect(201)
      expect((await get('BYPASS')).daily.average).toBe(111)
    } finally {
      cache.close()
      await storage.close()
    }
  },
  30000,
)

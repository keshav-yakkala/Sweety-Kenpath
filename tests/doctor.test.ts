import { afterAll, beforeAll, it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../server/app.js'
import { isolatedDatabase } from './db.js'
import { slots } from '../shared/model.js'

let storage: Awaited<ReturnType<typeof isolatedDatabase>>
let app: ReturnType<typeof createApp>
let a: ReturnType<typeof request.agent>, b: typeof a, doctor: typeof a
let patient: string, other: string, physician: string
const reading = { date: '2024-02-29', slot: slots[2], value: 111 }
beforeAll(async () => {
  storage = await isolatedDatabase()
  app = createApp(storage.db, false)
  async function register(name: string) {
    const agent = request.agent(app).set('X-Sweety', '1')
    const rsp = await agent
      .post('/auth/register')
      .send({ name, email: name + '@example.org', password: 'fictional-only', role: 'doctor' })
      .expect(201)
    expect(rsp.body.user.role).toBe('patient')
    return { agent, id: rsp.body.user.id as string }
  }
  const one = await register('One'),
    two = await register('Two'),
    three = await register('Three')
  a = one.agent
  b = two.agent
  doctor = three.agent
  patient = one.id
  other = two.id
  physician = three.id
  await storage.db.query("UPDATE users SET role='doctor' WHERE id=$1", [physician])
  await storage.db.query('INSERT INTO doctor_patients(doctor_id,patient_id) VALUES ($1,$2)', [
    physician,
    patient,
  ])
  await a.post('/readings').send(reading).expect(201)
  await b
    .post('/readings')
    .send({ ...reading, value: 599 })
    .expect(201)
}, 30000)
afterAll(async () => {
  await storage?.close()
})
it('permits a doctor to see only the assigned names and reports', async () => {
  await request(app).get('/doctor/patients').expect(401)
  await a.get('/doctor/patients').expect(403)
  await b.get('/doctor/patients/' + patient + '/reports').expect(403)
  const roster = await doctor.get('/doctor/patients').expect(200)
  expect(roster.body).toEqual({ patients: [{ id: patient, name: 'One' }] })
  const path = '/doctor/patients/' + patient + '/reports'
  const report = await doctor.get(path).query({ date: reading.date, userId: other }).expect(200)
  expect(report.body.daily.average).toBe(111)
  expect(report.text).not.toContain('"value":599')
  for (const id of [other, physician, 'not-a-uuid'])
    await doctor.get('/doctor/patients/' + id + '/reports').expect(404)
  await doctor.post(path).send(reading).expect(404)
  for (const endpoint of ['/readings', '/readings/export.csv', '/reports'])
    await doctor.get(endpoint).expect(403)
  await doctor.post('/readings').send(reading).expect(403)
  const id = report.body.daily.readings[0].id
  await doctor
    .put('/readings/' + id)
    .send(reading)
    .expect(403)
  await doctor.delete('/readings/' + id).expect(403)
})
it('rejects invalid role pairings and enforces revocation with an existing session', async () => {
  const sql = 'INSERT INTO doctor_patients(doctor_id,patient_id) VALUES ($1,$2)'
  await expect(storage.db.query(sql, [other, patient])).rejects.toMatchObject({ code: '23503' })
  await expect(storage.db.query(sql, [physician, physician])).rejects.toMatchObject({
    code: '23503',
  })
  await storage.db.query('DELETE FROM doctor_patients WHERE doctor_id=$1', [physician])
  await doctor.get('/doctor/patients/' + patient + '/reports').expect(404)
  expect((await doctor.get('/doctor/patients')).body.patients).toEqual([])
})

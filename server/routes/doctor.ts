import type { ReportCache } from '../cache.js'
import { Router } from 'express'
import type { Pool } from 'pg'
import { HttpError } from '../errors.js'
import { reportsRouter } from './reports.js'

// Route-specific only. Doctors have no path to patient mutations, history or exports.
export function doctorRouter(db: Pool, cache?: ReportCache) {
  const router = Router()
  router.get('/patients', async (_req, res) => {
    const { rows } = await db.query(
      `SELECT u.id,u.name FROM doctor_patients a JOIN users u ON u.id=a.patient_id
       WHERE a.doctor_id=$1 ORDER BY u.name,u.id`,
      [res.locals.userId],
    )
    res.json({ patients: rows })
  })
  router.use(
    '/patients/:patientId/reports',
    async (req, res, next) => {
      const { rows } = await db.query(
        `SELECT patient_id,u.report_revision AS revision FROM doctor_patients a JOIN users u ON u.id=a.patient_id
        WHERE doctor_id=$1 AND patient_id::text=$2`,
        [res.locals.userId, req.params.patientId],
      )
      if (!rows[0]) throw new HttpError(404, 'Patient not found.')
      res.locals.userId = rows[0].patient_id
      res.locals.revision = rows[0].revision
      next()
    },
    reportsRouter(db, cache),
  )
  return router
}

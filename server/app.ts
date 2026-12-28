import type { ReportCache } from './cache.js'
import { doctorRouter } from './routes/doctor.js'
import { readingsRouter } from './routes/readings.js'
import { reportsRouter } from './routes/reports.js'
import express from 'express'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import type { Pool } from 'pg'
import { authRouter, currentUser } from './routes/auth.js'
import { handleError, HttpError } from './errors.js'

export function createApp(
  db: Pool,
  secure = process.env.COOKIE_SECURE === 'true',
  cache?: ReportCache,
) {
  const app = express()
  app.disable('x-powered-by')
  app.use(
    helmet({
      strictTransportSecurity: secure ? undefined : false,
      contentSecurityPolicy: {
        directives: { 'upgrade-insecure-requests': secure ? [] : null, 'connect-src': ["'self'"] },
      },
    }),
  )
  app.use(cookieParser())
  // Cross-origin forms cannot supply this header. No cross-origin requests are enabled.
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('X-Sweety') !== '1') {
      throw new HttpError(403, 'Please submit this request from Sweety.')
    }
    next()
  })
  app.use(express.json({ limit: '12kb' }))
  app.get('/health', async (_req, res) => {
    await db.query('SELECT 1')
    res.json({ ok: true })
  })
  app.use('/auth', authRouter(db, secure))
  function requireRole(role: 'patient' | 'doctor'): express.RequestHandler {
    return async (req, res, next) => {
      const user = await currentUser(db, req)
      if (!user) throw new HttpError(401, 'Please sign in again.')
      if (user.role !== role) throw new HttpError(403, 'This account does not have access.')
      res.locals.userId = user.id
      res.locals.revision = user.revision
      next()
    }
  }
  app.use('/doctor', requireRole('doctor'), doctorRouter(db, cache))
  app.use(['/readings', '/reports'], requireRole('patient'))
  app.use('/readings', readingsRouter(db, cache))
  app.use('/reports', reportsRouter(db, cache))
  // Fingerprinted Vite files are public and content-addressed. All data routes stay no-store.
  app.use(
    '/assets',
    express.static('dist/client/assets', {
      setHeaders(res) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      },
    }),
  )
  app.use(express.static('dist/client'))
  app.use((_req, res) => {
    res.status(404).json({ error: 'Page not found.' })
  })
  app.use(handleError)
  return app
}

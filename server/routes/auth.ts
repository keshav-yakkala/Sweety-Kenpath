import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { Router, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Pool } from 'pg'
import { todayInIndia } from '../../shared/calendar.js'
import type { User } from '../../shared/model.js'
import { transaction } from '../db/connection.js'
import { HttpError } from '../errors.js'

export const passwordCost = 12
const cookie = 'sweety.sid'
const lifetime = 7 * 24 * 60 * 60 * 1000
const dummyHash = bcrypt.hashSync(randomBytes(32).toString('hex'), passwordCost)
const userColumns = 'id, name, email, role'

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}
function sessionId(req: Request) {
  const token = req.cookies[cookie]
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? tokenHash(token) : null
}
export async function currentUser(
  db: Pool,
  req: Request,
): Promise<(User & { revision: string }) | null> {
  const id = sessionId(req)
  if (!id) return null
  const { rows } = await db.query<User & { revision: string }>(
    'SELECT u.id, u.name, u.email, u.role, u.report_revision AS revision FROM users u JOIN sessions s ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',
    [id],
  )
  return rows[0] ?? null
}

export function authRouter(db: Pool, secure: boolean) {
  const router = Router()
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure, path: '/' } as const
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  })
  async function signIn(req: Request, res: Response, user: User, status: number) {
    const token = randomBytes(32).toString('hex')
    await transaction(db, async (client) => {
      await client.query('DELETE FROM sessions WHERE token_hash=$1 OR expires_at<=now()', [
        sessionId(req),
      ])
      await client.query(
        "INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '7 days')",
        [tokenHash(token), user.id],
      )
    })
    res.cookie(cookie, token, { ...cookieOptions, maxAge: lifetime })
    res.status(status).json({ user, today: todayInIndia() })
  }

  router.get('/me', async (req, res) => {
    const current = await currentUser(db, req)
    const user = current && {
      id: current.id,
      email: current.email,
      name: current.name,
      role: current.role,
    }
    res.json({ user, today: todayInIndia() })
  })
  router.post('/register', limiter, async (req, res) => {
    const { name, email, password } = req.body ?? {}
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80)
      throw new HttpError(400, 'Enter your name (up to 80 characters).', 'name')
    if (
      typeof email !== 'string' ||
      email.trim().length > 254 ||
      !/^\S+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      email.split('@').length !== 2
    )
      throw new HttpError(400, 'Enter a valid email address.', 'email')
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      !password.trim() ||
      Buffer.byteLength(password) > 72
    )
      throw new HttpError(400, 'Use at least 8 characters and at most 72 bytes.', 'password')
    const hash = await bcrypt.hash(password, passwordCost)
    const { rows } = await db.query<User>(
      `INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING ${userColumns}`,
      [name.trim(), email.trim().toLowerCase(), hash],
    )
    if (!rows[0]) throw new HttpError(409, 'An account already exists for this email.', 'email')
    await signIn(req, res, rows[0], 201)
  })
  router.post('/login', limiter, async (req, res) => {
    const { email, password } = req.body ?? {}
    const denied = new HttpError(401, 'Incorrect email or password.')
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      Buffer.byteLength(password) > 72
    )
      throw denied
    const { rows } = await db.query<User & { password_hash: string }>(
      `SELECT ${userColumns}, password_hash FROM users WHERE email=$1`,
      [email.trim().toLowerCase()],
    )
    const row = rows[0]
    const valid = await bcrypt.compare(password, row?.password_hash ?? dummyHash)
    if (!valid || !row) throw denied
    await signIn(req, res, { id: row.id, name: row.name, email: row.email, role: row.role }, 200)
  })
  router.post('/logout', async (req, res) => {
    await db.query('DELETE FROM sessions WHERE token_hash=$1', [sessionId(req)])
    res.clearCookie(cookie, cookieOptions).sendStatus(204)
  })
  return router
}

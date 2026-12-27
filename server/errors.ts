import type { ErrorRequestHandler } from 'express'
import { DatabaseError } from 'pg'
import { messages } from '../shared/model.js'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public field?: string,
  ) {
    super(message)
  }
}

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, field: error.field })
  } else if (error instanceof DatabaseError && error.constraint === 'reading_date_in_future') {
    res.status(400).json({ error: messages.future, field: 'date' })
  } else if (error?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Please send valid JSON.' })
  } else if (error?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request is too large.' })
  } else {
    // Avoid writing SQL, submitted data or credentials to logs.
    console.error('Request failed', error?.code ?? error?.name)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  }
}

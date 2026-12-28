import { useEffect, useState } from 'react'
import type { User } from '../../shared/model.js'

export type Session = { user: User | null; today: string }
export class ApiError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message)
  }
}
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Please try again.'

export async function api<T>(
  url: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const deadline = new AbortController()
  const stop = () => deadline.abort()
  if (signal?.aborted) stop()
  signal?.addEventListener('abort', stop, { once: true })
  const timer = window.setTimeout(stop, 30000)
  let response: Response
  try {
    response = await fetch(url, {
      method,
      signal: deadline.signal,
      headers: { 'X-Sweety': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    if (deadline.signal.aborted && !signal?.aborted)
      throw new ApiError(
        method === 'GET'
          ? 'That took too long. Check your connection and try again.'
          : 'The request timed out. Check the saved readings before retrying.',
      )
    throw new ApiError('Unable to connect. Check your connection and try again.')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!signal?.aborted && response.status === 401 && !url.startsWith('/auth/'))
    window.dispatchEvent(new Event('session-expired'))
  if (!response.ok || !data)
    throw new ApiError(data?.error ?? 'Something went wrong. Try again.', data?.field)
  return data
}

// Never display an old date's or page's results under a new heading.
export function useResource<T>(url: string | null, version: number, revalidate = 0) {
  const [retry, setRetry] = useState(0)
  const key = `${url}:${version}:${retry}`
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>()
  useEffect(() => {
    if (!url) {
      setState(undefined)
      return
    }
    const controller = new AbortController()
    api<T>(url, 'GET', undefined, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ key, data })
      },
      (err) => {
        if (!controller.signal.aborted) setState({ key, error: errorMessage(err) })
      },
    )
    return () => controller.abort()
  }, [key, url, revalidate])
  return { ...(state?.key === key ? state : {}), retry: () => setRetry((n) => n + 1) }
}

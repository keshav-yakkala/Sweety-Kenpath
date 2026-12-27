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
  let response: Response
  try {
    response = await fetch(url, {
      method,
      signal,
      headers: { 'X-Sweety': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Unable to connect. Check your connection and try again.')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (response.status === 401 && !url.startsWith('/auth/'))
    window.dispatchEvent(new Event('session-expired'))
  if (!response.ok || !data)
    throw new ApiError(data?.error ?? 'Something went wrong. Try again.', data?.field)
  return data
}

// Never display an old date's or page's results under a new heading.
export function useResource<T>(url: string, version: number) {
  const [retry, setRetry] = useState(0)
  const key = `${url}:${version}:${retry}`
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>()
  useEffect(() => {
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
  }, [key, url])
  return { ...(state?.key === key ? state : {}), retry: () => setRetry((n) => n + 1) }
}

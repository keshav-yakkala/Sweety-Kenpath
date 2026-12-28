import { setTimeout as sleep } from 'node:timers/promises'

// Keep the first Vite page load from racing the API and its database connection.
const url = 'http://127.0.0.1:' + (process.env.PORT ?? 3000) + '/health'
const deadline = Date.now() + 60000
while (Date.now() < deadline) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) })
    if (response.ok && (await response.json()).ok) process.exit(0)
  } catch {
    /* The API is still starting. */
  }
  await sleep(250)
}
throw new Error('The API did not become ready. Check the server output and DATABASE_URL.')

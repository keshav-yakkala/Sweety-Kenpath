import { useState } from 'react'
import { Download } from 'lucide-react'

export function Export({
  query,
  disabled = false,
  label = 'Export CSV',
}: {
  query: string
  disabled?: boolean
  label?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function download() {
    setBusy(true)
    setError(false)
    try {
      const res = await fetch('/readings/export.csv?' + query, { cache: 'no-store' })
      if (res.status === 401) {
        window.dispatchEvent(new Event('session-expired'))
        return
      }
      if (!res.ok || !res.headers.get('content-type')?.includes('text/csv')) throw new Error()
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = 'sweety-readings.csv'
      document.body.append(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="export">
      <button className="button secondary" onClick={download} disabled={disabled || busy}>
        <Download size={17} />
        {busy ? 'Preparing…' : label}
      </button>
      {error && (
        <span role="alert" className="error">
          Export failed. Try again.
        </span>
      )}
    </div>
  )
}

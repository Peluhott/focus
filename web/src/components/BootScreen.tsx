import { useEffect, useState } from 'react'

/**
 * Shown while the app waits on the API before the first page (GET /auth/me).
 * The API is on Render and sleeps when idle, so a cold start can take up to a
 * minute. Hidden for the first moment so a warm API doesn't flash it.
 */
export default function BootScreen({ error, onRetry }: { error?: boolean; onRetry?: () => void }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 400)
    return () => window.clearTimeout(t)
  }, [])

  if (error) {
    return (
      <main className="boot">
        <p role="alert">Can't reach the server.</p>
        {onRetry && (
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            Try again
          </button>
        )}
      </main>
    )
  }

  return (
    <main className="boot" aria-busy="true">
      {shown && (
        <>
          <span className="boot-spinner" aria-hidden />
          <div className="boot-text" role="status" aria-live="polite">
            <p>Waking up the server…</p>
            <p className="boot-note">This can take up to a minute the first time.</p>
          </div>
        </>
      )}
    </main>
  )
}

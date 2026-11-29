import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { post } from '../lib/api'

type State = 'ask' | 'working' | 'unsubscribed' | 'expired' | 'failed'

/**
 * The reminder emails' "Unsubscribe" link. Nothing happens until the
 * button is pressed, so a link checker opening the page can't unsubscribe
 * anyone. Mail apps' own one-click unsubscribe posts to the API directly.
 */
export default function Unsubscribe() {
  const { token = '' } = useParams()
  const [state, setState] = useState<State>('ask')

  async function confirm() {
    setState('working')
    try {
      const { result } = await post<{ result: string }>(`/unsubscribe/${encodeURIComponent(token)}`)
      setState(result === 'unsubscribed' ? 'unsubscribed' : 'expired')
    } catch {
      setState('failed')
    }
  }

  return (
    <main className="email-landing" data-screen-label="Unsubscribe">
      <div className="email-landing-card" aria-live="polite">
        <p className="email-landing-mark">Focus</p>
        {state === 'unsubscribed' ? (
          <>
            <h1 className="email-landing-head">You’re unsubscribed.</h1>
            <p className="email-landing-sub">Focus won’t send you reminder emails. You can turn any of them back on in Settings.</p>
            <div className="email-landing-actions">
              <Link className="btn btn-secondary" to="/settings#email">
                Email settings
              </Link>
            </div>
          </>
        ) : state === 'expired' ? (
          <>
            <h1 className="email-landing-head">This link has expired.</h1>
            <p className="email-landing-sub">You can turn the emails off in Settings instead.</p>
            <div className="email-landing-actions">
              <Link className="btn btn-primary" to="/settings#email">
                Email settings
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="email-landing-head">Stop the reminder emails?</h1>
            <p className="email-landing-sub">
              {state === 'failed'
                ? 'Couldn’t reach Focus. Nothing changed; try again in a moment.'
                : 'This turns off Due today, Due tomorrow and the weekly review.'}
            </p>
            <div className="email-landing-actions">
              <button type="button" className="btn btn-primary" onClick={confirm} disabled={state === 'working'}>
                Unsubscribe
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  )
}

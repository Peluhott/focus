import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowUUpLeftIcon } from '@phosphor-icons/react'
import { post } from '../lib/api'
import { moveLabel, useToday } from '../lib/dates'

type Result = 'done' | 'moved' | 'kept' | 'let_go' | 'undone' | 'already' | 'gone' | 'expired'

type Outcome = {
  result: Result
  action?: 'done' | 'move' | 'keep' | 'letgo'
  undo_token?: string
  todo_id?: number
  workspace_id?: number
  title?: string
  done?: boolean
  off_track?: boolean
  someday?: boolean
  date?: string | null
}

/**
 * A tap lands here once per token, even under StrictMode's double effect
 * or a quick second render, so the action is sent a single time.
 */
const sent = new Map<string, Promise<Outcome>>()
function performOnce(token: string): Promise<Outcome> {
  let p = sent.get(token)
  if (!p) {
    p = post<Outcome>(`/email-actions/${encodeURIComponent(token)}`)
    sent.set(token, p)
  }
  return p
}

/** "Marked done: Pay rent" and the line under it, for each outcome. */
function wording(o: Outcome, today: string): { head: string; sub?: string } {
  const title = o.title ? `“${o.title}”` : 'that to-do'
  const when = o.date ? moveLabel(o.date, today) : null
  switch (o.result) {
    case 'done':
      return o.off_track
        ? { head: `Set aside: ${title}`, sub: 'It didn’t fit a goal, so it’s in your off-track list.' }
        : { head: `Marked done: ${title}` }
    case 'moved':
      return { head: `Moved to ${when ?? 'later'}: ${title}` }
    case 'kept':
      return { head: `Kept: ${title}`, sub: 'It’s back in your list for today.' }
    case 'let_go':
      return { head: `Let go of ${title}`, sub: 'It’s in Someday if you ever want it back.' }
    case 'undone':
      return { head: `Put back: ${title}`, sub: 'It’s as it was before.' }
    case 'already':
      if (o.done) return { head: `${title} is already done.`, sub: 'Nothing changed.' }
      if (o.someday) return { head: `${title} is in Someday.`, sub: 'Nothing changed.' }
      return {
        head: `${title} changed since this email.`,
        sub: when ? `It’s set for ${when} now. Nothing else changed.` : 'Nothing else changed.',
      }
    case 'gone':
      return { head: 'That to-do isn’t in Focus any more.', sub: 'Nothing changed.' }
    case 'expired':
      return { head: 'This link has expired.', sub: 'Links in Focus emails work for 7 days. Open Focus to make the change there.' }
  }
}

/**
 * Where a one-tap email button lands (emails handoff "Interactions"): the
 * change is made on arrival, then confirmed with Undo and Open Focus. No
 * login needed; the token is the permission. A second tap just says how
 * the to-do stands now.
 */
export default function EmailAction() {
  const { token = '' } = useParams()
  const today = useToday()
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [failed, setFailed] = useState(false)
  const [undoing, setUndoing] = useState(false)

  useEffect(() => {
    let live = true
    performOnce(token)
      .then((o) => live && setOutcome(o))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [token])

  async function undo() {
    if (!outcome?.undo_token || undoing) return
    setUndoing(true)
    try {
      setOutcome(await post<Outcome>(`/email-actions/undo/${encodeURIComponent(outcome.undo_token)}`))
    } catch {
      setFailed(true)
    } finally {
      setUndoing(false)
    }
  }

  const open =
    outcome?.todo_id && outcome.workspace_id && !outcome.done && !outcome.someday
      ? `/todos?focus=${outcome.todo_id}&ws=${outcome.workspace_id}`
      : '/todos'
  const words = failed
    ? { head: 'Couldn’t reach Focus.', sub: 'Nothing changed. Try the link again in a moment.' }
    : outcome
      ? wording(outcome, today)
      : null

  return (
    <main className="email-landing" data-screen-label="Email action">
      <div className="email-landing-card" aria-live="polite">
        <p className="email-landing-mark">Focus</p>
        {words ? (
          <>
            <h1 className="email-landing-head">{words.head}</h1>
            {words.sub && <p className="email-landing-sub">{words.sub}</p>}
            <div className="email-landing-actions">
              {outcome?.undo_token && outcome.result !== 'undone' && (
                <button type="button" className="btn btn-secondary" onClick={undo} disabled={undoing}>
                  <ArrowUUpLeftIcon size={16} aria-hidden />
                  Undo
                </button>
              )}
              <Link className="btn btn-primary" to={open}>
                Open Focus
              </Link>
            </div>
          </>
        ) : (
          <p className="email-landing-sub">One moment…</p>
        )}
      </div>
    </main>
  )
}

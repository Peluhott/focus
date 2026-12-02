import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeftIcon,
  CheckIcon,
  CheckSquareIcon,
  PencilSimpleIcon,
  SparkleIcon,
  TargetIcon,
  TrayIcon,
  WarningCircleIcon,
  XIcon,
} from '@phosphor-icons/react'
import { activeOf, goalsKey, useFocusLimit, useGoals } from '../lib/goals'
import { notesKey, useNotes } from '../lib/notes'
import {
  confirmSort,
  saveLabel,
  savedMessage,
  sortNote,
  splitThoughts,
  type SortKind,
} from '../lib/noteSort'
import { errorMessage } from '../lib/optimistic'
import { flushPendingDeletes } from '../lib/pendingDeletes'
import { useToast } from '../lib/toast'
import { todosKey } from '../lib/todos'
import type { Goal, Note } from '../lib/types'

type Item = {
  id: number
  kind: SortKind
  title: string
  goalId: number | null
  raw: string
  decision: 'keep' | 'discard'
  editing: boolean
}

/**
 * The Review screen for Notes → "Turn into goals & to-dos" (quick-add &
 * note-sort handoff §2b–2d). Opens sorting, then lists the AI's suggestions
 * to keep, edit or discard. Nothing is saved until Save; leaving drops them.
 */
export default function NoteReview() {
  const noteId = Number(useParams().id)
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: notes } = useNotes()
  const { data: goals } = useGoals()
  const limit = useFocusLimit()
  const note = notes?.find((n) => n.id === noteId)
  const active = activeOf(goals).filter((g) => g.id > 0)

  // The editor's text is in the cache as typed (it may be ahead of the autosave).
  const sorting = useQuery({
    queryKey: ['note-sort', noteId],
    queryFn: () => sortNote(noteId, qc.getQueryData<Note[]>(notesKey)?.find((n) => n.id === noteId)?.body),
    enabled: Number.isFinite(noteId),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  const [items, setItems] = useState<Item[] | null>(null)
  useEffect(() => {
    if (!sorting.data) return
    setItems(
      sorting.data.items.map((s, i) => ({
        id: i,
        kind: s.kind,
        title: s.title,
        goalId: s.goal_id,
        raw: s.raw,
        decision: 'keep',
        editing: false,
      }))
    )
  }, [sorting.data])

  const [saving, setSaving] = useState(false)
  const back = () => navigate('/notes', { state: { selectNote: noteId } })
  const update = (id: number, patch: Partial<Item>) =>
    setItems((old) => old?.map((it) => (it.id === id ? { ...it, ...patch } : it)) ?? old)

  const kept = (items ?? []).filter((i) => i.decision === 'keep')
  const keptOf = (kind: SortKind) => kept.filter((i) => i.kind === kind)
  const discarded = (items ?? []).length - kept.length

  async function save() {
    if (!items || saving) return
    setSaving(true)
    try {
      // A goal deleted a moment ago still counts toward the limit until it's sent.
      await flushPendingDeletes('goal')
      const saved = await confirmSort(noteId, {
        todos: keptOf('todo').map((i) => ({ title: titleOf(i), goal_id: i.goalId })),
        goals: keptOf('goal').map((i) => ({ title: titleOf(i) })),
        parking: keptOf('park').map((i) => ({ title: titleOf(i) })),
      })
      void qc.invalidateQueries({ queryKey: todosKey })
      void qc.invalidateQueries({ queryKey: goalsKey })
      void qc.invalidateQueries({ queryKey: notesKey })
      back()
      toast(savedMessage(saved))
    } catch (error) {
      setSaving(false)
      toast(errorMessage(error))
    }
  }

  const thoughts = note ? splitThoughts(note.body).length : null
  const title = note?.title || 'Untitled note'
  const goalName = (id: number | null) => active.find((g) => g.id === id)?.title

  let body: ReactNode
  if (sorting.isError) {
    body = (
      <div className="review-error-row">
        <p className="review-error" role="alert">
          <WarningCircleIcon size={18} aria-hidden />
          {errorMessage(sorting.error)}
        </p>
        <button className="btn btn-ghost" onClick={() => sorting.refetch()}>
          Try again
        </button>
      </div>
    )
  } else if (!items || sorting.isFetching) {
    body = (
      <div className="review-status" role="status">
        <SparkleIcon size={32} className="review-status-icon" aria-hidden />
        <h2>
          Sorting {thoughts === null ? '' : `${thoughts} `}
          {thoughts === 1 ? 'thought' : 'thoughts'}…
        </h2>
        <p>Matching each one to your goals.</p>
      </div>
    )
  } else {
    const openSlots = Math.max(0, limit - active.length)
    const groups: { kind: SortKind; icon: ReactNode; label: string; note: string }[] = [
      {
        kind: 'todo',
        icon: <CheckSquareIcon aria-hidden />,
        label: 'Suggested to-dos',
        note: 'Each one is tagged with the goal it seems to serve. Edit to change it.',
      },
      {
        kind: 'goal',
        icon: <TargetIcon aria-hidden />,
        label: 'Suggested new goals',
        note:
          openSlots > 0
            ? `You have ${openSlots} open goal ${openSlots === 1 ? 'slot' : 'slots'}.`
            : `All ${limit} goal slots are in use, so goals you keep wait in Archived until one opens.`,
      },
      {
        kind: 'park',
        icon: <TrayIcon aria-hidden />,
        label: 'Parking lot',
        note: 'These don’t fit a goal right now. Kept items go into a note called Parking lot, off your list.',
      },
    ]
    body = (
      <>
        <p className="review-sub">
          From your note “{title}”. {items.length} {items.length === 1 ? 'thought' : 'thoughts'} sorted. Keep, edit
          or discard each one. Nothing is saved until you confirm.
        </p>
        {groups.map((g) => {
          const rows = items.filter((i) => i.kind === g.kind)
          if (rows.length === 0) return null
          return (
            <section key={g.kind} className={`review-group${g.kind === 'park' ? ' is-park' : ''}`} aria-label={g.label}>
              <div className="review-group-head">
                <span className="review-group-label">
                  {g.icon}
                  {g.label}
                </span>
                <p className="review-group-note">{g.note}</p>
              </div>
              {rows.map((item) => (
                <ReviewRow
                  key={item.id}
                  item={item}
                  goals={active}
                  goalName={goalName(item.goalId)}
                  onChange={(patch) => update(item.id, patch)}
                />
              ))}
            </section>
          )
        })}
        <div className="review-footer">
          <button className="btn btn-primary review-save" disabled={kept.length === 0 || saving} onClick={save}>
            <CheckIcon size={18} aria-hidden />
            {saveLabel(keptOf('todo').length, keptOf('goal').length, keptOf('park').length)}
          </button>
          <button className="btn btn-ghost" onClick={back}>
            Back to the note
          </button>
          {discarded > 0 && <span className="review-discarded">{discarded} discarded</span>}
        </div>
      </>
    )
  }

  return (
    <section className="review" data-screen-label="Turn into goals & to-dos">
      <button type="button" className="review-back" onClick={back}>
        <ArrowLeftIcon aria-hidden />
        Back to the note
      </button>
      <h1 className="page-title">Review</h1>
      {body}
    </section>
  )
}

/** The title as saved: an edit left blank falls back to the suggestion's line. */
const titleOf = (item: Item) => item.title.trim() || item.raw

function ReviewRow({
  item,
  goals,
  goalName,
  onChange,
}: {
  item: Item
  goals: Goal[]
  goalName: string | undefined
  onChange: (patch: Partial<Item>) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const keep = item.decision === 'keep'
  const stopEditing = () => onChange({ editing: false, title: titleOf(item) })

  useEffect(() => {
    if (item.editing) input.current?.focus()
  }, [item.editing])

  const where = item.kind === 'todo' && item.goalId !== null ? `goal:${item.goalId}` : 'park'

  return (
    <div className={`review-row${keep ? '' : ' is-discarded'}`}>
      <div className="review-line">
        {item.editing ? (
          <div className="review-edit">
            <input
              ref={input}
              className="input review-edit-title"
              aria-label="Title"
              maxLength={item.kind === 'goal' ? 300 : 500}
              value={item.title}
              onChange={(e) => onChange({ title: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault()
                  stopEditing()
                }
              }}
            />
            {item.kind !== 'goal' && (
              <label className="review-where">
                Where it goes
                <select
                  className="input"
                  value={where}
                  onChange={(e) => {
                    const v = e.target.value
                    if (v === 'park') onChange({ kind: 'park', goalId: null })
                    else onChange({ kind: 'todo', goalId: Number(v.slice(5)) })
                  }}
                >
                  {goals.map((g) => (
                    <option key={g.id} value={`goal:${g.id}`}>
                      To-do for {g.title}
                    </option>
                  ))}
                  <option value="park">Parking lot</option>
                </select>
              </label>
            )}
          </div>
        ) : (
          <>
            <span className="review-title">{item.title}</span>
            {item.kind === 'todo' && goalName && (
              <span className="tag tag-accent review-goal-tag" title={goalName}>
                <TargetIcon aria-hidden />
                <span>{goalName}</span>
              </span>
            )}
          </>
        )}
        <div className="review-actions">
          <button
            type="button"
            className={`btn btn-ghost${keep ? ' is-on' : ''}`}
            aria-pressed={keep}
            onClick={() => onChange({ decision: 'keep' })}
          >
            <CheckIcon aria-hidden />
            Keep
          </button>
          <button
            type="button"
            className={`btn btn-ghost${item.editing ? ' is-on' : ''}`}
            onClick={() => (item.editing ? stopEditing() : onChange({ editing: true }))}
          >
            <PencilSimpleIcon aria-hidden />
            {item.editing ? 'Done' : 'Edit'}
          </button>
          <button
            type="button"
            className={`btn btn-ghost is-discard${keep ? '' : ' is-on'}`}
            aria-pressed={!keep}
            onClick={() => onChange({ decision: 'discard', editing: false, title: titleOf(item) })}
          >
            <XIcon aria-hidden />
            Discard
          </button>
        </div>
      </div>
      <p className="review-from">From “{item.raw}”</p>
    </div>
  )
}

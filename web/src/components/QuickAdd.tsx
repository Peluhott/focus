import { useEffect, useId, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarBlankIcon, PlusCircleIcon, PlusIcon, RepeatIcon, TargetIcon } from '@phosphor-icons/react'
import { del } from '../lib/api'
import { addDays, todayISO } from '../lib/dates'
import { inTextField } from '../lib/dom'
import { activeOf, useGoals } from '../lib/goals'
import { tempId } from '../lib/optimistic'
import { closeOverlay, openQuickAdd, useOverlay } from '../lib/overlays'
import { hideItems } from '../lib/pendingDeletes'
import { useToast } from '../lib/toast'
import { todosKey, useAddTodo, type NewTodo } from '../lib/todos'
import type { DateKind, Todo } from '../lib/types'

const HINT: Record<DateKind, string> = {
  soft: 'A day you’d like to get to it. If it slips, it waits in Catch up.',
  hard: 'A real deadline. It stays in your list until it’s done.',
}

/**
 * Quick add (quick-add & note-sort handoff, feature 1): the round + in the
 * bottom-right corner of every signed-in page, and the Q key, open a small
 * dialog that saves a to-do without leaving the page. It's an extra way in:
 * the same create path as the To-dos page (useAddTodo), but the new to-do
 * goes to the end of the list so it never jumps ahead of your order.
 */
export default function QuickAdd() {
  const overlay = useOverlay()
  const open = overlay === 'quickadd'
  const add = useAddTodo()
  const qc = useQueryClient()
  const toast = useToast()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'q' && e.key !== 'Q') return
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (inTextField(document.activeElement)) return
      // Another dialog (search, feedback, a confirm) is open.
      if (document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      openQuickAdd()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /** Save, close, and offer Undo (which deletes the new to-do). */
  function save(todo: Omit<NewTodo, 'tempId' | 'at'>) {
    const temp = tempId()
    let savedId: number | null = null
    let undone = false

    /** Drop the saved to-do; hidden until the list has refetched without it. */
    const remove = (id: number) => {
      const show = hideItems('todo', [id])
      qc.setQueryData<Todo[]>(todosKey, (old) => old?.filter((t) => t.id !== id))
      del(`/todos/${id}`)
        .catch(() => toast('Couldn’t undo. Try again.'))
        .finally(async () => {
          await qc.invalidateQueries({ queryKey: todosKey })
          if (todo.date) void qc.invalidateQueries({ queryKey: ['calendar'] })
          show()
        })
    }

    add
      .mutateAsync({ ...todo, tempId: temp, at: 'end' })
      .then((saved) => {
        savedId = saved.id
        if (undone) remove(saved.id)
      })
      // A failure rolls back and shows its own toast.
      .catch(() => {})
    closeOverlay()
    toast('Saved to the end of To-dos', () => {
      undone = true
      qc.setQueryData<Todo[]>(todosKey, (old) => old?.filter((t) => t.id !== temp))
      if (savedId !== null) remove(savedId)
    })
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-primary btn-icon quick-add-fab"
        aria-label="Quick add (Q)"
        title="Quick add · Q"
        onClick={openQuickAdd}
      >
        <PlusIcon size={26} aria-hidden />
      </button>
      {open && <QuickAddDialog onSave={save} />}
    </>
  )
}

function QuickAddDialog({ onSave }: { onSave: (todo: Omit<NewTodo, 'tempId' | 'at'>) => void }) {
  const { data: goals } = useGoals()
  const active = activeOf(goals).filter((g) => g.id > 0)
  const [text, setText] = useState('')
  const [goalId, setGoalId] = useState<number | null>(null)
  const [date, setDate] = useState('')
  const [kind, setKind] = useState<DateKind>('soft')
  const [recurring, setRecurring] = useState(false)
  const [notes, setNotes] = useState('')
  const kindName = useId()
  const today = todayISO()
  const tomorrow = addDays(today, 1)
  const custom = date !== '' && date !== today && date !== tomorrow

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOverlay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const pickDate = (next: string) => {
    setDate((cur) => (cur === next ? '' : next))
  }

  function submit(e?: FormEvent) {
    e?.preventDefault()
    const title = text.trim()
    if (!title) return
    const goal = active.find((g) => g.id === goalId)
    onSave({
      title,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(goal ? { goal: { id: goal.id, title: goal.title } } : {}),
      // Repeating to-dos have no date (same rule as the To-dos page).
      ...(recurring ? { recurring: true } : date ? { date, date_kind: kind } : {}),
    })
  }

  return (
    <>
      <div className="overlay-backdrop" onClick={closeOverlay} />
      <div className="overlay-dialog quick-add-dialog" role="dialog" aria-modal="true" aria-label="Quick add">
        <form className="quick-add-row" onSubmit={submit}>
          <PlusCircleIcon size={24} className="quick-add-icon" aria-hidden />
          <input
            className="quick-add-input"
            autoFocus
            maxLength={500}
            placeholder="What's on your mind?"
            aria-label="To-do"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary quick-add-save" disabled={!text.trim()}>
            Save
          </button>
        </form>
        <div className="quick-add-chips">
          {active.length > 0 && (
            <div className="quick-add-chip-row" role="group" aria-label="Goal">
              <span className="quick-add-label">Goal</span>
              {active.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="quick-chip"
                  aria-pressed={goalId === g.id}
                  title={g.title}
                  onClick={() => setGoalId((cur) => (cur === g.id ? null : g.id))}
                >
                  <TargetIcon aria-hidden />
                  <span className="quick-chip-text">{g.title}</span>
                </button>
              ))}
            </div>
          )}
          {!recurring && (
            <>
              <div className="quick-add-chip-row" role="group" aria-label="When">
                <span className="quick-add-label">When</span>
                <button
                  type="button"
                  className="quick-chip"
                  aria-pressed={date === today}
                  onClick={() => pickDate(today)}
                >
                  <CalendarBlankIcon aria-hidden />
                  Today
                </button>
                <button
                  type="button"
                  className="quick-chip"
                  aria-pressed={date === tomorrow}
                  onClick={() => pickDate(tomorrow)}
                >
                  <CalendarBlankIcon aria-hidden />
                  Tomorrow
                </button>
                <input
                  type="date"
                  className={`input quick-add-date${custom ? ' is-on' : ''}`}
                  aria-label="Another day"
                  value={custom ? date : ''}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              {/* Pick the kind before or after the day, as on the To-dos page. */}
              <div className="quick-add-kind">
                <div className="seg date-kind" role="radiogroup" aria-label="Kind of date">
                  <label className="seg-opt">
                    <input type="radio" name={kindName} checked={kind === 'soft'} onChange={() => setKind('soft')} />
                    <span className="kind-mark is-soft" aria-hidden />
                    Soft target
                  </label>
                  <label className="seg-opt">
                    <input type="radio" name={kindName} checked={kind === 'hard'} onChange={() => setKind('hard')} />
                    <span className="kind-mark is-hard" aria-hidden />
                    Hard deadline
                  </label>
                </div>
                <p className="quick-add-hint">{HINT[kind]}</p>
              </div>
            </>
          )}
          <div className="quick-add-chip-row">
            <span className="quick-add-label">Repeat</span>
            <label className="repeat-toggle">
              <input
                type="checkbox"
                role="switch"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
              />
              <RepeatIcon size={16} aria-hidden />
              Repeat
            </label>
          </div>
          {recurring && (
            <p className="repeat-note quick-add-repeat-note">
              Stays on the list. Each check-off logs one completion. Repeating to-dos have no date, so they
              don't appear on the calendar.
            </p>
          )}
          <div className="quick-add-chip-row quick-add-notes-row">
            <span className="quick-add-label">Notes</span>
            <textarea
              className="input quick-add-notes"
              placeholder="Notes"
              aria-label="Notes"
              maxLength={10000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
        <div className="quick-add-footer">
          <span>↵ to save</span>
          <span>esc to close</span>
          <span>
            <kbd className="quick-add-kbd">Q</kbd> opens this from any page
          </span>
        </div>
      </div>
    </>
  )
}

import { useId, type MouseEvent } from 'react'
import { CalendarBlankIcon, RepeatIcon, TargetIcon } from '@phosphor-icons/react'
import { addDays, useToday } from '../lib/dates'
import { activeOf, useGoals } from '../lib/goals'
import type { TodoDraft } from '../lib/todoDraft'
import type { DateKind } from '../lib/types'

const HINT: Record<DateKind, string> = {
  soft: 'A day you’d like to get to it. If it slips, it waits in Catch up.',
  hard: 'A real deadline. It stays in your list until it’s done.',
}

/** Clicking a chip leaves focus where it was (the title field). */
const keepFocus = (e: MouseEvent) => e.preventDefault()

/**
 * The options under Quick add and the To-dos add line (layout handoff 2a,
 * with Notes and an always-shown Soft/Hard as in Quick add): Goal chips,
 * When (Today, Tomorrow or a day), the kind of date, Repeat and Notes.
 */
export default function TodoOptions({
  value,
  onChange,
}: {
  value: TodoDraft
  onChange: (fn: (d: TodoDraft) => TodoDraft) => void
}) {
  const { data: goals } = useGoals()
  const active = activeOf(goals).filter((g) => g.id > 0)
  const kindName = useId()
  const today = useToday()
  const tomorrow = addDays(today, 1)
  const { date, kind, recurring } = value
  const custom = date !== '' && date !== today && date !== tomorrow
  const set = (patch: Partial<TodoDraft>) => onChange((d) => ({ ...d, ...patch }))
  const pickDate = (next: string) => onChange((d) => ({ ...d, date: d.date === next ? '' : next }))

  return (
    <div className="todo-options">
      {active.length > 0 && (
        <div className="todo-options-row" role="group" aria-label="Goal">
          <span className="todo-options-label">Goal</span>
          {active.map((g) => (
            <button
              key={g.id}
              type="button"
              className="quick-chip"
              aria-pressed={value.goalId === g.id}
              title={g.title}
              onMouseDown={keepFocus}
              onClick={() => onChange((d) => ({ ...d, goalId: d.goalId === g.id ? null : g.id }))}
            >
              <TargetIcon aria-hidden />
              <span className="quick-chip-text">{g.title}</span>
            </button>
          ))}
        </div>
      )}
      {!recurring && (
        <>
          <div className="todo-options-row" role="group" aria-label="When">
            <span className="todo-options-label">When</span>
            <button
              type="button"
              className="quick-chip"
              aria-pressed={date === today}
              onMouseDown={keepFocus}
              onClick={() => pickDate(today)}
            >
              <CalendarBlankIcon aria-hidden />
              Today
            </button>
            <button
              type="button"
              className="quick-chip"
              aria-pressed={date === tomorrow}
              onMouseDown={keepFocus}
              onClick={() => pickDate(tomorrow)}
            >
              <CalendarBlankIcon aria-hidden />
              Tomorrow
            </button>
            <input
              type="date"
              className={`input todo-options-date${custom ? ' is-on' : ''}`}
              aria-label="Another day"
              value={custom ? date : ''}
              onChange={(e) => set({ date: e.target.value })}
            />
          </div>
          {/* Pick the kind before or after the day. */}
          <div className="todo-options-kind">
            <div className="seg date-kind" role="radiogroup" aria-label="Kind of date">
              <label className="seg-opt" onMouseDown={keepFocus}>
                <input type="radio" name={kindName} checked={kind === 'soft'} onChange={() => set({ kind: 'soft' })} />
                <span className="kind-mark is-soft" aria-hidden />
                Soft target
              </label>
              <label className="seg-opt" onMouseDown={keepFocus}>
                <input type="radio" name={kindName} checked={kind === 'hard'} onChange={() => set({ kind: 'hard' })} />
                <span className="kind-mark is-hard" aria-hidden />
                Hard deadline
              </label>
            </div>
            <p className="todo-options-hint">{HINT[kind]}</p>
          </div>
        </>
      )}
      <div className="todo-options-row">
        <span className="todo-options-label">Repeat</span>
        <label className="repeat-toggle" onMouseDown={keepFocus}>
          <input
            type="checkbox"
            className="check"
            role="switch"
            checked={recurring}
            onChange={(e) => set({ recurring: e.target.checked })}
          />
          <RepeatIcon size={16} aria-hidden />
          Repeat
        </label>
      </div>
      {recurring && (
        <p className="repeat-note todo-options-indent">
          Stays on the list. Each check-off logs one completion. Repeating to-dos have no date, so they
          don't appear on the calendar.
        </p>
      )}
      <div className="todo-options-row todo-options-notes-row">
        <span className="todo-options-label">Notes</span>
        <textarea
          className="input todo-options-notes"
          placeholder="Notes"
          aria-label="Notes"
          maxLength={10000}
          value={value.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </div>
    </div>
  )
}

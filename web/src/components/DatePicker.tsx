import { useId, useRef, useState } from 'react'
import { CalendarDotsIcon } from '@phosphor-icons/react'
import { quickDates } from '../lib/dates'
import type { DateKind } from '../lib/types'

const HINT: Record<DateKind, string> = {
  soft: 'A day you’d like to get to it. If it slips, it waits in Catch up.',
  hard: 'A real deadline. It stays in your list until it’s done.',
}

/**
 * The date picker (catch-up handoff §2): soft target or hard deadline, then
 * one tap on a quick date saves with that kind. Soft is preselected (or the
 * item's own kind), so a soft date is one tap and a hard date two.
 *
 * - `panel`: inside a to-do's row panel. Switching the kind of a to-do that
 *   already has a date saves it at once (`onKind`).
 * - `popover`: on its own under a Catch up row ("Move to later").
 */
export default function DatePicker({
  today,
  kind: initialKind,
  variant,
  onPick,
  onKind,
  onClear,
  onClose,
}: {
  today: string
  kind: DateKind
  variant: 'panel' | 'popover'
  onPick: (date: string, kind: DateKind) => void
  /** Save a new kind on the current date (only when there is one). */
  onKind?: (kind: DateKind) => void
  /** "No date"; left out in Catch up. */
  onClear?: () => void
  onClose: () => void
}) {
  const [kind, setKind] = useState<DateKind>(initialKind)
  const name = useId()
  const dateInput = useRef<HTMLInputElement>(null)

  function choose(next: DateKind) {
    setKind(next)
    onKind?.(next)
  }

  function openCalendar() {
    const input = dateInput.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      // No showPicker (or not allowed here): the field takes the focus instead.
      input.focus()
    }
  }

  return (
    <div className={`date-picker is-${variant}`} data-screen-label="Date picker">
      <div className="seg date-kind" role="radiogroup" aria-label="Kind of date">
        <label className="seg-opt">
          <input type="radio" name={name} checked={kind === 'soft'} onChange={() => choose('soft')} />
          <span className="kind-mark is-soft" aria-hidden />
          Soft target
        </label>
        <label className="seg-opt">
          <input type="radio" name={name} checked={kind === 'hard'} onChange={() => choose('hard')} />
          <span className="kind-mark is-hard" aria-hidden />
          Hard deadline
        </label>
      </div>
      <p className="date-picker-hint">{HINT[kind]}</p>
      <div className="date-picker-quick">
        {quickDates(today).map((q) => (
          <button key={q.label} type="button" className="btn btn-secondary" onClick={() => onPick(q.date, kind)}>
            {q.label}
          </button>
        ))}
        <span className="date-picker-pick">
          <button type="button" className="btn btn-ghost" onClick={openCalendar}>
            <CalendarDotsIcon aria-hidden />
            Pick a date
          </button>
          <input
            ref={dateInput}
            type="date"
            className="date-picker-native"
            aria-label="Pick a date"
            tabIndex={-1}
            min={variant === 'popover' ? today : undefined}
            onChange={(e) => {
              if (e.target.value) onPick(e.target.value, kind)
            }}
          />
        </span>
      </div>
      <div className={`date-picker-foot${onClear ? '' : ' is-end'}`}>
        {onClear && (
          <button type="button" className="btn btn-ghost date-picker-clear" onClick={onClear}>
            No date
          </button>
        )}
        <button type="button" className="btn btn-ghost date-picker-close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}

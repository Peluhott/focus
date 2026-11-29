import { useEffect, useState } from 'react'
import { ArrowClockwiseIcon, CalendarPlusIcon, CaretRightIcon, FeatherIcon } from '@phosphor-icons/react'
import DatePicker from './DatePicker'
import { moveLabel, pastLabel } from '../lib/dates'
import { useToast } from '../lib/toast'
import { useBackToList, useLetGo, useUpdateTodo } from '../lib/todos'
import type { DateKind, Todo } from '../lib/types'

/** Tray toasts stay a little shorter than the usual Undo toast (handoff §4). */
const TRAY_TOAST_MS = 9_000

/** How many titles the collapsed tray names before "and a few more". */
const PREVIEW = 2

/**
 * Catch up (catch-up handoff §3): every to-do whose soft target has passed
 * waits here, in its list order, instead of piling up in the list. Collapsed
 * by default; never shows a count. Keep, Move to later and Let it go each
 * toast with Undo. The tray only hides items: they keep their place in the
 * list and come back to it.
 */
export default function CatchUp({
  items,
  today,
  open,
  onToggle,
  onOpenSomeday,
  pick,
}: {
  items: Todo[]
  today: string
  open: boolean
  onToggle: () => void
  onOpenSomeday: () => void
  /** Open this row's "Move to later" picker (a reminder email's link). */
  pick?: { id: number } | null
}) {
  const [pickerFor, setPickerFor] = useState<number | null>(null)
  useEffect(() => {
    if (pick) setPickerFor(pick.id)
  }, [pick])
  const update = useUpdateTodo()
  const letGo = useLetGo()
  const backToList = useBackToList()
  const toast = useToast()

  if (items.length === 0) return null

  /** Undo puts back the date and kind it had. */
  const restoreDate = (todo: Todo) => () =>
    update.mutate({ id: todo.id, patch: { date: todo.date, date_kind: todo.date_kind } })

  function onKeep(todo: Todo) {
    setPickerFor(null)
    update.mutate({ id: todo.id, patch: { date: today, date_kind: 'soft' } })
    toast(`Kept. “${todo.title}” is back in your list.`, restoreDate(todo), { duration: TRAY_TOAST_MS })
  }

  function onMove(todo: Todo, date: string, kind: DateKind) {
    setPickerFor(null)
    update.mutate({ id: todo.id, patch: { date, date_kind: kind } })
    toast(`“${todo.title}” moved to ${moveLabel(date, today)}.`, restoreDate(todo), {
      duration: TRAY_TOAST_MS,
    })
  }

  function onLetGo(todo: Todo) {
    setPickerFor(null)
    letGo.mutate({ todo })
    toast(
      `Let go of “${todo.title}.”`,
      () => backToList.mutate({ todo, date: todo.date, date_kind: todo.date_kind }),
      { sub: 'It’s in Someday if you ever want it back.', duration: TRAY_TOAST_MS }
    )
  }

  return (
    <section className="catch-up" data-screen-label="Catch up" aria-label="Catch up">
      <button
        type="button"
        className={`catch-up-toggle${open ? ' is-open' : ''}`}
        aria-expanded={open}
        onClick={() => {
          setPickerFor(null)
          onToggle()
        }}
      >
        <CaretRightIcon className="catch-up-caret" aria-hidden />
        <span className="catch-up-title">Catch up</span>
        <span className="catch-up-kicker">a few things from earlier</span>
      </button>

      {!open && (
        <div className="catch-up-preview">
          {items.slice(0, PREVIEW).map((t) => (
            <span key={t.id} className="catch-up-preview-item">
              <span className="amber-dot" aria-hidden />
              {t.title}
            </span>
          ))}
          {items.length > PREVIEW && <span className="catch-up-more">and a few more</span>}
        </div>
      )}

      {open && (
        <>
          <p className="catch-up-intro">
            No rush. Keep what still matters, move what can wait, and let go of the rest.
          </p>
          <div className="catch-up-list">
            {items.map((t) => (
              <div key={t.id} id={`todo-${t.id}`} className="catch-up-row">
                <div className="catch-up-line">
                  <span className="catch-up-text">
                    <span className="catch-up-name">
                      <span className="amber-dot" aria-hidden />
                      {t.title}
                    </span>
                    {t.date && <span className="catch-up-from">from {pastLabel(t.date, today)}</span>}
                  </span>
                  <span className="catch-up-actions">
                    <button type="button" className="btn btn-ghost catch-up-action" onClick={() => onKeep(t)}>
                      <ArrowClockwiseIcon aria-hidden />
                      Keep
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost catch-up-action"
                      aria-expanded={pickerFor === t.id}
                      onClick={() => setPickerFor((id) => (id === t.id ? null : t.id))}
                    >
                      <CalendarPlusIcon aria-hidden />
                      Move to later
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost catch-up-action is-letgo"
                      onClick={() => onLetGo(t)}
                    >
                      <FeatherIcon aria-hidden />
                      Let it go
                    </button>
                  </span>
                </div>
                {pickerFor === t.id && (
                  <DatePicker
                    variant="popover"
                    today={today}
                    kind="soft"
                    onPick={(date, kind) => onMove(t, date, kind)}
                    onClose={() => setPickerFor(null)}
                  />
                )}
              </div>
            ))}
          </div>
          <p className="catch-up-foot">
            Things you let go wait in{' '}
            <button type="button" className="link-button" onClick={onOpenSomeday}>
              Someday
            </button>
            .
          </p>
        </>
      )}
    </section>
  )
}

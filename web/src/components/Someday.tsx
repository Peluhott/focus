import { forwardRef } from 'react'
import { ArrowUUpLeftIcon, CaretRightIcon, TrashIcon } from '@phosphor-icons/react'
import { useToast } from '../lib/toast'
import { useBackToList, useDeleteSomeday, useLetGo, useSomeday } from '../lib/todos'
import type { Todo } from '../lib/types'

/**
 * Someday: the to-dos you let go from Catch up. Not done, not deleted;
 * "Back to list" returns one to its old spot (with no date). Collapsed by
 * default, and never shows a count. Shown when it has something, or when
 * Catch up's "Someday" link opened it.
 */
const Someday = forwardRef<HTMLElement, { open: boolean; onToggle: () => void; forced: boolean }>(
  function Someday({ open, onToggle, forced }, ref) {
    const { data: items } = useSomeday()
    const backToList = useBackToList()
    const letGo = useLetGo()
    const remove = useDeleteSomeday()
    const toast = useToast()
    if (!items || (items.length === 0 && !forced)) return null

    function onBack(todo: Todo) {
      backToList.mutate({ todo })
      toast(`“${todo.title}” is back in your list.`, () => letGo.mutate({ todo: { ...todo, someday_at: null } }))
    }

    return (
      <section ref={ref} className="someday" aria-label="Someday" data-screen-label="Someday">
        <button
          type="button"
          className={`catch-up-toggle someday-toggle${open ? ' is-open' : ''}`}
          aria-expanded={open}
          onClick={onToggle}
        >
          <CaretRightIcon className="catch-up-caret" aria-hidden />
          <span className="someday-title">Someday</span>
        </button>
        {open && (
          <>
            <p className="someday-intro">Things you let go. Bring one back whenever you like.</p>
            {items.length === 0 ? (
              <p className="someday-empty">Nothing here yet.</p>
            ) : (
              <ul className="someday-list">
                {items.map((t) => (
                  <li key={t.id} className="someday-row">
                    <span className="someday-name">{t.title}</span>
                    <span className="someday-actions">
                      <button type="button" className="btn btn-ghost catch-up-action" onClick={() => onBack(t)}>
                        <ArrowUUpLeftIcon aria-hidden />
                        Back to list
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-danger btn-icon tiny-icon"
                        aria-label={`Delete “${t.title}”`}
                        title="Delete"
                        onClick={() => remove(t)}
                      >
                        <TrashIcon aria-hidden />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    )
  }
)

export default Someday

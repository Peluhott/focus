import { useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { PlusCircleIcon, PlusIcon } from '@phosphor-icons/react'
import { del } from '../lib/api'
import { inTextField } from '../lib/dom'
import { useGoals } from '../lib/goals'
import { tempId } from '../lib/optimistic'
import { closeOverlay, openQuickAdd, useOverlay } from '../lib/overlays'
import { hideItems } from '../lib/pendingDeletes'
import { useToast } from '../lib/toast'
import { todosKey, useAddTodo, type NewTodo } from '../lib/todos'
import type { Todo } from '../lib/types'
import TodoOptions from './TodoOptions'
import { draftToNewTodo, EMPTY_DRAFT, type TodoDraft } from '../lib/todoDraft'

/**
 * "Add to-do" at the top of the sidebar (a fixed pill on phones). Lives in
 * the sidebar; the dialog it opens is rendered by QuickAdd at the shell root.
 */
export function QuickAddButton() {
  return (
    <button type="button" className="quick-add-btn" title="Add a to-do from any page · Q" onClick={openQuickAdd}>
      <PlusIcon size={18} weight="bold" className="quick-add-btn-icon" aria-hidden />
      <span className="quick-add-btn-label">Add to-do</span>
      <kbd className="quick-add-btn-key" aria-hidden>
        Q
      </kbd>
    </button>
  )
}

/**
 * Quick add (quick-add & note-sort handoff, feature 1): the "Add to-do"
 * button (QuickAddButton) and the Q key open a small dialog that saves a
 * to-do without leaving the page. It's an extra way in: the same create path
 * as the To-dos page (useAddTodo), but the new to-do goes to the end of the
 * list so it never jumps ahead of your order.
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

  return open ? <QuickAddDialog onSave={save} /> : null
}

function QuickAddDialog({ onSave }: { onSave: (todo: Omit<NewTodo, 'tempId' | 'at'>) => void }) {
  const { data: goals } = useGoals()
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<TodoDraft>(EMPTY_DRAFT)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOverlay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function submit(e?: FormEvent) {
    e?.preventDefault()
    const title = text.trim()
    if (!title) return
    onSave(draftToNewTodo(title, draft, goals))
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
          <TodoOptions value={draft} onChange={setDraft} />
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

import { post } from './api'

/**
 * Notes → "Turn into goals & to-dos" (quick-add & note-sort handoff,
 * feature 2). The AI sorts a note's lines (POST /notes/:id/sort, nothing
 * saved); the Review screen saves what's kept (POST /notes/:id/sort/confirm).
 */

export type SortKind = 'todo' | 'goal' | 'park'
export type SortItem = { kind: SortKind; title: string; goal_id: number | null; raw: string }

export type SortConfirm = {
  todos: { title: string; goal_id: number | null }[]
  goals: { title: string }[]
  parking: { title: string }[]
}

export type SortSaved = {
  todos: number
  goals: number
  archived_goals: number
  parking: number
  parking_note_id: number | null
}

/** Leading bullets, numbers ("1." / "1)"), checkboxes and heading marks (same as the server). */
const BULLET = /^(?:[-*•·]\s*|\d+[.)]\s*|#{1,6}\s+)*(?:\[[ xX]?\]\s*)?/

/** The note's thoughts: one per line (newlines and ";"), bullets stripped, empty ones skipped. */
export const splitThoughts = (body: string) =>
  body
    .split(/[\n;]/)
    .map((line) => line.trim().replace(BULLET, '').trim())
    .filter((line) => line.length > 0)

export const sortNote = (noteId: number, body?: string) =>
  post<{ items: SortItem[] }>(`/notes/${noteId}/sort`, body === undefined ? {} : { body })

export const confirmSort = (noteId: number, body: SortConfirm) =>
  post<SortSaved>(`/notes/${noteId}/sort/confirm`, body)

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "a, b and c" */
export const joinAnd = (parts: string[]) =>
  parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

/** The Save button: "Save 3 to-dos, 1 goal and 2 to the parking lot". */
export function saveLabel(todos: number, goals: number, park: number) {
  const parts = [
    todos ? plural(todos, 'to-do', 'to-dos') : '',
    goals ? plural(goals, 'goal', 'goals') : '',
    park ? `${park} to the parking lot` : '',
  ].filter(Boolean)
  return parts.length ? `Save ${joinAnd(parts)}` : 'Nothing to save'
}

/** The toast after saving: "Saved 3 to-dos, 1 goal and 2 items to the parking lot." */
export function savedMessage(saved: SortSaved) {
  const parts = [
    saved.todos ? plural(saved.todos, 'to-do', 'to-dos') : '',
    saved.goals ? plural(saved.goals, 'goal', 'goals') : '',
    saved.parking ? `${plural(saved.parking, 'item', 'items')} to the parking lot` : '',
  ].filter(Boolean)
  let message = `Saved ${joinAnd(parts)}.`
  if (saved.archived_goals > 0) message += ' New goals wait in Archived until a slot opens.'
  return message
}

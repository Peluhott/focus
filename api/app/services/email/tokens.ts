import encryption from '@adonisjs/core/services/encryption'
import type { DateKind } from '#models/todo'
import { appUrl } from '#services/email/config'

/**
 * One-tap email links. Each token is encrypted and signed with APP_KEY,
 * expires on its own and is single-purpose, so no table is needed. They
 * act without a login, so each one can do only the one thing it names, to
 * the one to-do it names, and only while it still looks as it did in the
 * email (see controllers/email_actions_controller.ts).
 */

export const EMAIL_ACTIONS = ['done', 'move', 'keep', 'letgo'] as const
export type EmailAction = (typeof EMAIL_ACTIONS)[number]

/** u: user, t: to-do, a: action, d: the date the email showed. */
export type ActionToken = { u: number; t: number; a: EmailAction; d: string | null }

/** Undo of one action: put back the date and kind the to-do had. */
export type UndoToken = { u: number; t: number; a: EmailAction; d: string | null; k: DateKind }

const ACTION = 'email-action'
const UNDO = 'email-undo'
const UNSUBSCRIBE = 'email-unsubscribe'

/** The footer says links work for 7 days. */
const ACTION_TTL = '7 days'
const UNDO_TTL = '1 day'
const UNSUBSCRIBE_TTL = '60 days'

export function actionToken(payload: ActionToken): string {
  return encryption.encrypt(payload, ACTION_TTL, ACTION)
}

export function readActionToken(token: string): ActionToken | null {
  return encryption.decrypt<ActionToken>(token, ACTION)
}

export function undoToken(payload: UndoToken): string {
  return encryption.encrypt(payload, UNDO_TTL, UNDO)
}

export function readUndoToken(token: string): UndoToken | null {
  return encryption.decrypt<UndoToken>(token, UNDO)
}

export function unsubscribeToken(userId: number): string {
  return encryption.encrypt({ u: userId }, UNSUBSCRIBE_TTL, UNSUBSCRIBE)
}

export function readUnsubscribeToken(token: string): { u: number } | null {
  return encryption.decrypt<{ u: number }>(token, UNSUBSCRIBE)
}

/** The web page a one-tap button opens (it makes the change, then confirms). */
export const actionUrl = (payload: ActionToken) =>
  `${appUrl()}/a/${encodeURIComponent(actionToken(payload))}`

export const unsubscribePageUrl = (userId: number) =>
  `${appUrl()}/unsubscribe/${encodeURIComponent(unsubscribeToken(userId))}`

/** For the List-Unsubscribe header: mail apps POST here directly (RFC 8058). */
export const unsubscribeApiUrl = (userId: number) =>
  `${appUrl()}/api/v1/unsubscribe/${encodeURIComponent(unsubscribeToken(userId))}`

/**
 * A link into the app that opens one to-do (in its workspace) with its date
 * picker open: "Pick a new date" and "Move to later". Changes nothing itself.
 */
export const pickDateUrl = (todoId: number, workspaceId: number) =>
  `${appUrl()}/todos?focus=${todoId}&ws=${workspaceId}&pick=1`

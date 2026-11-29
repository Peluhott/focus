import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import mail from '@adonisjs/mail/services/main'
import ReminderMail from '#mails/reminder_mail'
import User from '#models/user'
import type { EmailKind } from '#services/email/config'
import { BUILDERS } from '#services/email/digest'
import { isoOf } from '#services/email/dates'

/**
 * Sends the reminder emails, run by the worker every few minutes. Each
 * email goes out once a send time has passed in the user's timezone, and
 * at most once per local day: the email_sends row is claimed first, so a
 * restart or a second worker can't send it again. A send that failed is
 * tried again after a while; one that was mid-send when a worker died is
 * left alone (better none than two).
 */

/** How often the worker looks. */
export const TICK_MS = 5 * 60 * 1000

/** After this, a missed send time waits for tomorrow (no 7 AM email at noon). */
const LATE_WINDOW_HOURS = 3

const SETTINGS: Record<EmailKind, { on: keyof User; at: keyof User }> = {
  due_today: { on: 'emailDueToday', at: 'emailDueTodayAt' },
  due_tomorrow: { on: 'emailDueTomorrow', at: 'emailDueTomorrowAt' },
  weekly: { on: 'emailWeekly', at: 'emailWeeklyAt' },
}

/** The user's local day if `kind` is due for them now, else null. */
function dueDay(user: User, kind: EmailKind, now: DateTime): string | null {
  if (!user.timezone || !user[SETTINGS[kind].on]) return null
  const local = now.setZone(user.timezone)
  if (!local.isValid) return null
  if (kind === 'weekly' && local.weekday !== 7) return null
  const [h, m] = String(user[SETTINGS[kind].at]).split(':').map(Number)
  const at = local.set({ hour: h, minute: m, second: 0, millisecond: 0 })
  if (local < at || local > at.plus({ hours: LATE_WINDOW_HOURS })) return null
  return isoOf(local)
}

/** Claim one email for one local day. False when it was sent (or is being sent) already. */
async function claim(userId: number, kind: EmailKind, day: string): Promise<number | null> {
  const result = await db.rawQuery(
    `INSERT INTO email_sends (user_id, kind, local_date, status)
     VALUES (?, ?, ?, 'sending')
     ON CONFLICT (user_id, kind, local_date) DO UPDATE
       SET status = 'sending', error = NULL, updated_at = now()
       WHERE email_sends.status = 'failed' AND email_sends.updated_at < now() - interval '15 minutes'
     RETURNING id`,
    [userId, kind, day]
  )
  return result.rows[0]?.id ?? null
}

const finish = (id: number, values: Record<string, unknown>) =>
  db
    .from('email_sends')
    .where('id', id)
    .update({ ...values, updated_at: new Date() })

/** Build and send one email now (no claim). Null when there's nothing to send. */
export async function sendNow(user: User, kind: EmailKind, today: string) {
  const email = await BUILDERS[kind](user, today)
  if (!email) return null
  const info: unknown = await mail.send(new ReminderMail(user, email))
  const messageId = (info as { messageId?: string } | undefined)?.messageId ?? null
  return { messageId }
}

/** Send one email for one local day, once. */
export async function sendOnce(user: User, kind: EmailKind, day: string) {
  const id = await claim(user.id, kind, day)
  if (id === null) return 'already'
  try {
    const sent = await sendNow(user, kind, day)
    if (!sent) {
      await finish(id, { status: 'skipped' })
      return 'skipped'
    }
    await finish(id, { status: 'sent', message_id: sent.messageId })
    return 'sent'
  } catch (err) {
    await finish(id, {
      status: 'failed',
      error: String((err as Error)?.message ?? err).slice(0, 2000),
    })
    logger.error({ err, userId: user.id, kind, day }, 'reminder email failed')
    return 'failed'
  }
}

/** One pass: every email that's due for anyone right now. */
export async function sendDueEmails(now = DateTime.now()) {
  const users = await User.query()
    .whereNotNull('timezone')
    .where((q) =>
      q
        .where('email_due_today', true)
        .orWhere('email_due_tomorrow', true)
        .orWhere('email_weekly', true)
    )
  const counts = { sent: 0, skipped: 0, failed: 0 }
  for (const user of users) {
    for (const kind of Object.keys(SETTINGS) as EmailKind[]) {
      const day = dueDay(user, kind, now)
      if (!day) continue
      const result = await sendOnce(user, kind, day)
      if (result !== 'already') counts[result]++
    }
  }
  if (counts.sent || counts.failed) logger.info(`reminder emails: ${JSON.stringify(counts)}`)
  return counts
}

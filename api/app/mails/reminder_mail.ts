import { BaseMail } from '@adonisjs/mail'
import type User from '#models/user'
import type { Email } from '#services/email/digest'
import { unsubscribeApiUrl } from '#services/email/tokens'

const VIEWS: Record<Email['kind'], string> = {
  due_today: 'emails/due_today',
  due_tomorrow: 'emails/due_tomorrow',
  weekly: 'emails/weekly_review',
}

/**
 * One reminder email (Due today, Due tomorrow or Weekly review), built by
 * services/email/digest.ts. HTML and plain text, with the one-click
 * List-Unsubscribe headers Gmail and Yahoo ask senders for (RFC 8058).
 */
export default class ReminderMail extends BaseMail {
  constructor(
    private user: User,
    private email: Email
  ) {
    super()
    this.subject = email.subject
  }

  prepare() {
    const view = VIEWS[this.email.kind]
    this.message
      .to(this.user.email, this.user.displayName ?? undefined)
      .htmlView(view, { email: this.email })
      .textView(`${view}.txt`, { email: this.email })
      .header('List-Unsubscribe', `<${unsubscribeApiUrl(this.user.id)}>`)
      .header('List-Unsubscribe-Post', 'List-Unsubscribe=One-Click')
  }
}

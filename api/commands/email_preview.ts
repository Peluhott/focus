import { mkdir, writeFile } from 'node:fs/promises'
import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Render one reminder email for a user, as it would go out now, to
 * tmp/email-<kind>.html (and .txt). --send also sends it through SES
 * (it doesn't count as that day's email, and ignores the on/off settings).
 *
 *   node ace email:preview due_today --user=1
 *   node ace email:preview weekly --user=1 --date=2026-11-29 --send
 */
export default class EmailPreview extends BaseCommand {
  static commandName = 'email:preview'
  static description =
    'Render (and optionally send) a reminder email: due_today, due_tomorrow or weekly'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'due_today, due_tomorrow or weekly' })
  declare kind: string

  @flags.number({ description: 'User id (default: the first user)' })
  declare user?: number

  @flags.string({
    description: "The user's local date to build it for (YYYY-MM-DD; default: today there)",
  })
  declare date?: string

  @flags.boolean({ description: 'Also send it to the user through SES' })
  declare send?: boolean

  async run() {
    const { DateTime } = await import('luxon')
    const { default: edge } = await import('edge.js')
    const { default: User } = await import('#models/user')
    const { EMAIL_KINDS, mailConfigured } = await import('#services/email/config')
    const { BUILDERS } = await import('#services/email/digest')
    const { isoOf } = await import('#services/email/dates')
    const { sendNow } = await import('#services/email/scheduler')

    const kind = this.kind as (typeof EMAIL_KINDS)[number]
    if (!EMAIL_KINDS.includes(kind)) {
      this.logger.error(`Kind must be one of: ${EMAIL_KINDS.join(', ')}`)
      this.exitCode = 1
      return
    }
    const user = this.user ? await User.find(this.user) : await User.query().orderBy('id').first()
    if (!user) {
      this.logger.error('No such user.')
      this.exitCode = 1
      return
    }
    const today = this.date ?? isoOf(DateTime.now().setZone(user.timezone ?? 'utc'))

    const email = await BUILDERS[kind](user, today)
    if (!email) {
      this.logger.info(`Nothing to send: user ${user.id} gets no ${kind} email for ${today}.`)
      return
    }
    const view = kind === 'weekly' ? 'emails/weekly_review' : `emails/${kind}`
    await mkdir(this.app.makePath('tmp'), { recursive: true })
    const html = this.app.makePath('tmp', `email-${kind}.html`)
    const text = this.app.makePath('tmp', `email-${kind}.txt`)
    await writeFile(html, await edge.render(view, { email }))
    await writeFile(text, await edge.render(`${view}.txt`, { email }))
    this.logger.info(`Subject: ${email.subject}`)
    this.logger.info(`Wrote ${html}`)
    this.logger.info(`Wrote ${text}`)

    if (this.send) {
      if (!mailConfigured()) {
        this.logger.error('Email isn’t set up (AWS_* and MAIL_* in api/.env).')
        this.exitCode = 1
        return
      }
      const sent = await sendNow(user, kind, today)
      this.logger.info(`Sent to ${user.email}${sent?.messageId ? ` (${sent.messageId})` : ''}`)
    }
  }
}

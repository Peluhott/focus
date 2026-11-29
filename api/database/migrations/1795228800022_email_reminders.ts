import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Reminder emails (docs/design_handoff_focus_emails):
 * - users.timezone: IANA zone the web app reports (null: nothing is sent).
 * - users.email_*: each email on/off, and its local send time ("HH:MM").
 * - email_sends: one row per email per user per local day, claimed before
 *   sending, so a restart or a second worker never sends it twice.
 * Additive only, so it's safe on the shared database before a deploy.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.string('timezone', 64).nullable()
      table.boolean('email_due_today').notNullable().defaultTo(true)
      table.boolean('email_due_tomorrow').notNullable().defaultTo(true)
      table.boolean('email_weekly').notNullable().defaultTo(true)
      table.string('email_due_today_at', 5).notNullable().defaultTo('07:00')
      table.string('email_due_tomorrow_at', 5).notNullable().defaultTo('18:00')
      table.string('email_weekly_at', 5).notNullable().defaultTo('18:00')
    })

    this.schema.createTable('email_sends', (table) => {
      table.increments('id')
      table.integer('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('kind', 16).notNullable()
      table.date('local_date').notNullable()
      table.string('status', 8).notNullable().defaultTo('sending')
      table.string('message_id', 255).nullable()
      table.text('error').nullable()
      table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(this.now())
      table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(this.now())
      table.unique(['user_id', 'kind', 'local_date'])
    })
    this.schema.raw(
      "ALTER TABLE email_sends ADD CONSTRAINT email_sends_kind_check CHECK (kind IN ('due_today', 'due_tomorrow', 'weekly'))"
    )
    this.schema.raw(
      "ALTER TABLE email_sends ADD CONSTRAINT email_sends_status_check CHECK (status IN ('sending', 'sent', 'failed', 'skipped'))"
    )
  }

  async down() {
    this.schema.dropTable('email_sends')
    this.schema.alterTable('users', (table) => {
      table.dropColumn('timezone')
      table.dropColumn('email_due_today')
      table.dropColumn('email_due_tomorrow')
      table.dropColumn('email_weekly')
      table.dropColumn('email_due_today_at')
      table.dropColumn('email_due_tomorrow_at')
      table.dropColumn('email_weekly_at')
    })
  }
}

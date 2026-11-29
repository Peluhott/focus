import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Catch up (docs/design_handoff_focus_catch_up):
 * - date_kind: a dated to-do is a soft target (the default; once it passes
 *   it waits in Catch up) or a hard deadline (stays in the list).
 * - someday_at: "Let it go" moved it to Someday. Not done, not deleted;
 *   it keeps its position so "Back to list" puts it where it was.
 * Additive only, so it's safe on the shared database before a deploy.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('todos', (table) => {
      table.string('date_kind', 8).notNullable().defaultTo('soft')
      table.timestamp('someday_at', { useTz: true }).nullable()
    })
    this.schema.raw(
      "ALTER TABLE todos ADD CONSTRAINT todos_date_kind_check CHECK (date_kind IN ('soft', 'hard'))"
    )
  }

  async down() {
    this.schema.raw('ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_date_kind_check')
    this.schema.alterTable('todos', (table) => {
      table.dropColumn('date_kind')
      table.dropColumn('someday_at')
    })
  }
}

import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Color rules handoff: the user's theme, 'light' | 'dark' | 'system'
 * (the default follows the device). Additive, so safe on the shared database.
 */
export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('theme', 10).notNullable().defaultTo('system')
    })
    this.schema.raw(
      "ALTER TABLE users ADD CONSTRAINT users_theme_check CHECK (theme IN ('light', 'dark', 'system'))"
    )
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('theme')
    })
  }
}

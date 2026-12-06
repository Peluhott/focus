import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Light is the default theme (was 'system'). The column is a few minutes old
 * (024), so every 'system' row is the old default, not a choice: move them
 * to light too. Safe on the shared database before a deploy.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw("ALTER TABLE users ALTER COLUMN theme SET DEFAULT 'light'")
    this.defer(async (db) => {
      await db.from('users').where('theme', 'system').update({ theme: 'light' })
    })
  }

  async down() {
    this.schema.raw("ALTER TABLE users ALTER COLUMN theme SET DEFAULT 'system'")
  }
}

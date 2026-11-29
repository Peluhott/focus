import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Sign in with Google:
 * - users.google_id: the Google account's "sub", linked on first Google login.
 * - users.password: nullable, since accounts made with Google have none
 *   until they set one in Settings.
 * Only loosens constraints, so it's safe on the shared database before a deploy.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.string('google_id', 255).nullable().unique()
    })
    this.schema.raw('ALTER TABLE users ALTER COLUMN password DROP NOT NULL')
  }

  async down() {
    this.schema.alterTable('users', (table) => {
      table.dropColumn('google_id')
    })
  }
}

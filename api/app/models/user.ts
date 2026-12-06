import { DateTime } from 'luxon'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import { BaseModel, column, computed, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import AppBaseModel from '#models/app_base_model'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import Workspace from '#models/workspace'
import { legacyEmail } from '#validators/auth'

const AuthFinder = withAuthFinder(() => hash.use('scrypt'), {
  uids: ['email'],
  passwordColumnName: 'password',
})

export const FOCUS_LIMITS = [3, 5, 7] as const
export type FocusLimit = (typeof FOCUS_LIMITS)[number]

export const THEMES = ['light', 'dark', 'system'] as const
export type Theme = (typeof THEMES)[number]

export default class User extends compose(AppBaseModel, AuthFinder) {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare email: string

  /** Null for accounts made with Google until they set one in Settings. */
  @column({ serializeAs: null })
  declare password: string | null

  /** The linked Google account's id ("sub"), set on the first Google login. */
  @column({ serializeAs: null })
  declare googleId: string | null

  @computed({ serializeAs: 'has_password' })
  get hasPassword() {
    return !!this.password
  }

  @computed({ serializeAs: 'google_connected' })
  get googleConnected() {
    return !!this.googleId
  }

  @column()
  declare displayName: string | null

  /** Old account-wide goal limit; each workspace has its own now (workspaces.focus_limit). */
  @column({ serializeAs: null })
  declare focusLimit: FocusLimit

  /** Default length of the nav-bar focus timer (the countdown runs in the browser). */
  @column()
  declare timerMinutes: number

  /** IANA timezone the web app reports; reminder emails wait until it's known. */
  @column()
  declare timezone: string | null

  /** Light / Dark / System (color rules); the web resolves "system" from the device. */
  @column()
  declare theme: Theme

  /** Reminder emails (services/email): each on/off, and its local send time "HH:MM". */
  @column()
  declare emailDueToday: boolean

  @column()
  declare emailDueTomorrow: boolean

  @column()
  declare emailWeekly: boolean

  @column()
  declare emailDueTodayAt: string

  @column()
  declare emailDueTomorrowAt: string

  @column()
  declare emailWeeklyAt: string

  /** Workspace the web app opens in next time (null: the first one). */
  @column()
  declare lastWorkspaceId: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @hasMany(() => Workspace)
  declare workspaces: HasMany<typeof Workspace>

  /**
   * Login lookup (used by verifyCredentials, which keeps its constant-time
   * check when nothing matches). Case-insensitive, and it also tries the
   * form older sign-ups stored (Gmail dots and +tags removed), so those
   * accounts still log in with what the person types. An exact match wins.
   */
  static async findForAuth<T extends NormalizeConstructor<typeof BaseModel>>(
    this: T,
    _uids: string[],
    value: string
  ): Promise<InstanceType<T> | null> {
    const email = value.trim().toLowerCase()
    const legacy = await legacyEmail(email)
    const candidates = [...new Set([email, legacy].filter((e): e is string => !!e))]
    const row = await this.query()
      .whereRaw(`lower(email) IN (${candidates.map(() => '?').join(', ')})`, candidates)
      .orderByRaw('lower(email) = ? DESC', [email])
      .first()
    return (row as InstanceType<T> | null) ?? null
  }

  /**
   * Google-only accounts have no password: email login fails like a wrong
   * password (the mixin would throw), after a hash so it takes as long.
   */
  async verifyPassword(plainPassword: string) {
    if (!this.password) {
      await hash.use('scrypt').make(plainPassword)
      return false
    }
    return hash.use('scrypt').verify(this.password, plainPassword)
  }

  /** API keys ("fk_…"), stored hashed in api_keys; abilities are the scopes. */
  static accessTokens = DbAccessTokensProvider.forModel(User, {
    table: 'api_keys',
    type: 'api_key',
    prefix: 'fk_',
  })
}

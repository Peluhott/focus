import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import User from '#models/user'
import env from '#start/env'
import { googleConfigured } from '#config/ally'
import { createAccount, isEmailConflict } from '#services/accounts'

const FROM_KEY = 'google_from'

/** Where to land after login: a path in the web app, never another site. */
function safeFrom(value: unknown): string {
  const from = typeof value === 'string' ? value : ''
  return from.startsWith('/') && !from.startsWith('//') && !from.startsWith('/\\') ? from : '/goals'
}

const fail = (response: HttpContext['response'], code: string) =>
  response.redirect(`/login?error=${code}`)

/**
 * Sign in with Google (sign-up and login are one flow). Both routes are
 * reached through the web origin (/api is proxied), so every redirect here
 * is a web app path.
 */
export default class GoogleAuthController {
  /** GET /auth/google/redirect?from=/path: off to Google's account picker. */
  async redirect({ ally, request, response, session }: HttpContext) {
    if (!googleConfigured()) return fail(response, 'google_unavailable')
    session.put(FROM_KEY, safeFrom(request.input('from')))
    return ally.use('google').redirect()
  }

  /**
   * GET /auth/google/callback: the linked account, else the account with
   * that (verified) email, now linked, else a new one with Personal and Work.
   */
  async callback({ ally, auth, response, session }: HttpContext) {
    if (!googleConfigured()) return fail(response, 'google_unavailable')
    const google = ally.use('google')
    if (google.accessDenied()) return fail(response, 'google_cancelled')
    if (google.stateMisMatch()) return fail(response, 'google')
    if (google.hasError()) {
      logger.warn({ error: google.getError() }, 'google sign-in error')
      return fail(response, 'google')
    }

    let profile: Awaited<ReturnType<typeof google.user>>
    try {
      profile = await google.user()
    } catch (error) {
      logger.warn({ err: error }, 'google sign-in: profile fetch failed')
      return fail(response, 'google')
    }
    if (!profile.email || profile.emailVerificationState !== 'verified') {
      return fail(response, 'google_unverified')
    }
    const googleId = String(profile.id)
    const email = profile.email.trim().toLowerCase()

    let user = await User.findBy('googleId', googleId)
    if (!user) {
      user = await User.findForAuth(['email'], email)
      if (user) {
        // That email's account is already linked to another Google account.
        if (user.googleId && user.googleId !== googleId) return fail(response, 'google_mismatch')
        user.googleId = googleId
        await user.save()
      }
    }
    if (!user) {
      if (env.get('SIGNUP_ENABLED') === false) return fail(response, 'signup_closed')
      const displayName = profile.name?.trim().slice(0, 80) || null
      try {
        user = await createAccount({ email, password: null, googleId, displayName })
      } catch (error) {
        // Two callbacks at once (double click): the other one made it.
        if (!isEmailConflict(error) && (error as { code?: string })?.code !== '23505') throw error
        user = await User.findBy('googleId', googleId)
        if (!user) return fail(response, 'google')
      }
    }

    await auth.use('web').login(user)
    return response.redirect(safeFrom(session.pull(FROM_KEY)))
  }
}

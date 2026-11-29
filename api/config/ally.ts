import env from '#start/env'
import { defineConfig, services } from '@adonisjs/ally'
import { appUrl } from '#services/email/config'

/**
 * Sign in with Google. The callback is on the web origin (APP_URL): Vercel
 * and the Vite proxy forward /api to the API, so the session and Ally's
 * state cookie stay first-party.
 */
const allyConfig = defineConfig({
  google: services.google({
    clientId: env.get('GOOGLE_CLIENT_ID') ?? '',
    clientSecret: env.get('GOOGLE_CLIENT_SECRET') ?? '',
    callbackUrl: `${appUrl()}/api/v1/auth/google/callback`,
    scopes: ['openid', 'userinfo.email', 'userinfo.profile'],
    prompt: 'select_account',
  }),
})

export default allyConfig

/** Google sign-in is set up: both OAuth client values are present. */
export function googleConfigured(): boolean {
  return Boolean(env.get('GOOGLE_CLIENT_ID') && env.get('GOOGLE_CLIENT_SECRET'))
}

declare module '@adonisjs/ally/types' {
  interface SocialProviders extends InferSocialProviders<typeof allyConfig> {}
}

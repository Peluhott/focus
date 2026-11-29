import env from '#start/env'

/** Reminder emails can be sent: SES keys, region, sender and footer address are all set. */
export function mailConfigured(): boolean {
  return Boolean(
    env.get('AWS_ACCESS_KEY_ID') &&
    env.get('AWS_SECRET_ACCESS_KEY') &&
    env.get('AWS_REGION') &&
    env.get('MAIL_FROM') &&
    env.get('MAIL_POSTAL_ADDRESS')
  )
}

/** The web origin every email link opens (no trailing slash). */
export function appUrl(): string {
  return (env.get('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '')
}

export function postalAddress(): string {
  return env.get('MAIL_POSTAL_ADDRESS') ?? '[Postal address]'
}

export const EMAIL_KINDS = ['due_today', 'due_tomorrow', 'weekly'] as const
export type EmailKind = (typeof EMAIL_KINDS)[number]

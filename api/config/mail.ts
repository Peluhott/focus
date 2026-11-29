import env from '#start/env'
import { defineConfig, transports } from '@adonisjs/mail'

/**
 * Reminder emails go out through Amazon SES. The keys are optional: with
 * any of them missing, mailConfigured() (services/email/config.ts) is false
 * and nothing is sent, so the API and worker still boot.
 */
const mailConfig = defineConfig({
  default: 'ses',
  from: env.get('MAIL_FROM'),
  mailers: {
    ses: transports.ses({
      apiVersion: '2010-12-01',
      region: env.get('AWS_REGION') ?? 'us-east-1',
      credentials: {
        accessKeyId: env.get('AWS_ACCESS_KEY_ID') ?? '',
        secretAccessKey: env.get('AWS_SECRET_ACCESS_KEY') ?? '',
      },
      sendingRate: 10,
      maxConnections: 5,
    }),
  },
})

export default mailConfig

declare module '@adonisjs/mail/types' {
  export interface MailersList extends InferMailers<typeof mailConfig> {}
}

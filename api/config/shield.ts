import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/shield'

const shieldConfig = defineConfig({
  /**
   * Configure CSP policies for your app. Refer documentation
   * to learn more
   */
  csp: {
    enabled: false,
    directives: {},
    reportOnly: false,
  },

  /**
   * Configure CSRF protection options. Refer documentation
   * to learn more
   */
  csrf: {
    enabled: true,
    /**
     * API keys send a Bearer header, which a browser never adds by itself,
     * so those requests can't be forged and skip the cookie CSRF check.
     */
    exceptRoutes: (ctx) =>
      (ctx.request.header('authorization')?.startsWith('Bearer ') ?? false) ||
      // Email links carry their own signed token (and mail apps' one-click
      // unsubscribe can't send a CSRF header).
      /^\/api\/v1\/(email-actions|unsubscribe)\//.test(ctx.request.url()),
    /**
     * Sets an XSRF-TOKEN cookie the SPA echoes back in the X-XSRF-TOKEN header.
     */
    enableXsrfCookie: true,
    methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
  },

  /**
   * Control how your website should be embedded inside
   * iFrames
   */
  xFrame: {
    enabled: true,
    action: 'DENY',
  },

  /**
   * Force browser to always use HTTPS
   */
  hsts: {
    enabled: app.inProduction,
    maxAge: '180 days',
  },

  /**
   * Disable browsers from sniffing the content type of a
   * response and always rely on the "content-type" header.
   */
  contentTypeSniffing: {
    enabled: true,
  },
})

export default shieldConfig

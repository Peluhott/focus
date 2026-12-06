import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { FOCUS_LIMITS, THEMES } from '#models/user'

/** A zone luxon (and so the email scheduler) understands, e.g. "America/New_York". */
const validTimezone = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string') return
  if (!DateTime.now().setZone(value).isValid) field.report('Unknown timezone.', 'timezone', field)
})

/** "07:00" … "23:59" */
const clock = () => vine.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

export const updateSettingsValidator = vine.compile(
  vine.object({
    focus_limit: vine.enum(FOCUS_LIMITS).optional(),
    /** This workspace's AI check. */
    ai_enabled: vine.boolean().optional(),
    /** The AI warning was confirmed (needed where the workspace asks for it). */
    acknowledged: vine.boolean().optional(),
    /** Default focus-timer length in minutes. */
    timer_minutes: vine.number().withoutDecimals().range([1, 180]).optional(),
    /** Workspace to open in next time (one of the user's ids). */
    last_workspace_id: vine.number().withoutDecimals().positive().optional(),
    /** IANA timezone from the browser; reminder emails follow it. */
    timezone: vine.string().maxLength(64).use(validTimezone()).optional(),
    /** Reminder emails: each on/off, and its local send time ("HH:MM"). */
    email_due_today: vine.boolean().optional(),
    email_due_tomorrow: vine.boolean().optional(),
    email_weekly: vine.boolean().optional(),
    email_due_today_at: clock().optional(),
    email_due_tomorrow_at: clock().optional(),
    email_weekly_at: clock().optional(),
    /** Light / Dark / System (user level). */
    theme: vine.enum(THEMES).optional(),
  })
)

import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  CheckIcon,
  DownloadSimpleIcon,
  PlusIcon,
  SignOutIcon,
  TrashIcon,
  WarningCircleIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import ApiKeys from '../components/ApiKeys'
import ConfirmDialog, { type ConfirmRequest } from '../components/ConfirmDialog'
import InlineInput from '../components/InlineInput'
import SortableList from '../components/SortableList'
import { useDeleteAccount, useLogout, useMe, useUpdateAccount, type AccountPatch, type User } from '../lib/auth'
import { errorMessage } from '../lib/optimistic'
import {
  aiLimitMessage,
  useSetAiEnabled,
  useSetEmailSettings,
  useSetTheme,
  useSetTimerMinutes,
  useSettings,
} from '../lib/settings'
import type { ThemePref } from '../lib/theme'
import type { EmailSettings } from '../lib/types'
import { useToast } from '../lib/toast'
import { useWorkspace } from '../lib/workspace'
import {
  useCreateWorkspace,
  useCurrentWorkspaceInfo,
  useMoveWorkspace,
  useRenameWorkspace,
  useWorkspaces,
} from '../lib/workspaces'

/**
 * Reminder emails are hidden until sending is turned on (the API side stays).
 * Flip to bring back Settings → Emails.
 */
const EMAILS_ON = false

/** Settings (SETTINGS.md): Account, Appearance, Workspaces, AI alignment check, Timer, Emails, API keys, Data, Delete account. */
export default function Settings() {
  const { data: user } = useMe()
  return (
    <section data-screen-label="Settings">
      <h1 className="page-title">Settings</h1>
      <div className="settings">
        {user && <AccountSection user={user} />}
        {user && <AppearanceSection theme={user.theme} />}
        <WorkspacesSection />
        <AiSection />
        <TimerSection />
        {EMAILS_ON && user && <EmailSection email={user.email} />}
        <ApiKeys />
        <section>
          <h3>Data</h3>
          <p className="settings-copy">Download goals, projects, to-dos and notes from every workspace as JSON.</p>
          {/* The API sends it as an attachment; the session cookie rides along. */}
          <a className="btn btn-secondary" href="/api/v1/export" download>
            <DownloadSimpleIcon size={16} aria-hidden />
            Export all
          </a>
          <p className="settings-help" style={{ marginTop: 'var(--space-3)' }}>
            How Focus handles your data: <Link to="/privacy">Privacy Policy</Link>
          </p>
        </section>
        {user && <DeleteAccountSection user={user} />}
      </div>
    </section>
  )
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function AccountSection({ user }: { user: User }) {
  const update = useUpdateAccount()
  const logout = useLogout()
  const [name, setName] = useState(user.display_name ?? '')
  const [email, setEmail] = useState(user.email)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!saved) return
    const timer = window.setTimeout(() => setSaved(false), 3000)
    return () => window.clearTimeout(timer)
  }, [saved])

  // Made with Google: the first password needs no current one, and the
  // email stays put until there's a password (the API says the same).
  const hasPassword = user.has_password
  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase()
  const nameChanged = name.trim() !== (user.display_name ?? '')
  const dirty = nameChanged || emailChanged || next !== ''

  const edit = (set: (v: string) => void) => (v: string) => {
    set(v)
    setError(null)
    setSaved(false)
  }

  function validate(): string | null {
    if (!name.trim()) return "Display name can't be empty."
    if (!EMAIL.test(email.trim())) return 'Enter a valid email address.'
    if (hasPassword && (emailChanged || next) && !current) {
      return 'Enter your current password to change your email or password.'
    }
    if (next && next.length < 8) return `${hasPassword ? 'New password' : 'Password'} must be at least 8 characters.`
    return null
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    const body: AccountPatch = {}
    if (nameChanged) body.display_name = name.trim()
    if (emailChanged) body.email = email.trim()
    if (next) body.new_password = next
    if (hasPassword && (emailChanged || next)) body.current_password = current
    update.mutate(body, {
      onSuccess: ({ user: saved }) => {
        setName(saved.display_name ?? '')
        setEmail(saved.email)
        setCurrent('')
        setNext('')
        setSaved(true)
      },
      onError: (err) => setError(errorMessage(err)),
    })
  }

  return (
    <section>
      <h3>Account</h3>
      <form className="settings-form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="acct-name">Display name</label>
          <input
            id="acct-name"
            className="input"
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(e) => edit(setName)(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="acct-email">Email</label>
          <input
            id="acct-email"
            className="input"
            type="email"
            autoComplete="email"
            value={email}
            readOnly={!hasPassword}
            onChange={(e) => edit(setEmail)(e.target.value)}
          />
          {user.google_connected && <span className="settings-help">Signed in with Google.</span>}
        </div>
        <div className="settings-pair">
          {hasPassword && (
            <div className="field">
              <label htmlFor="acct-current">Current password</label>
              <input
                id="acct-current"
                className="input"
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => edit(setCurrent)(e.target.value)}
              />
            </div>
          )}
          <div className="field">
            <label htmlFor="acct-new">{hasPassword ? 'New password' : 'Set a password'}</label>
            <input
              id="acct-new"
              className="input"
              type="password"
              autoComplete="new-password"
              placeholder={hasPassword ? 'Leave blank to keep' : 'Optional'}
              value={next}
              onChange={(e) => edit(setNext)(e.target.value)}
            />
          </div>
        </div>
        <p className="settings-help">
          {hasPassword
            ? 'Changing your email or password needs your current password. New passwords are at least 8 characters.'
            : 'Set a password to also log in with your email, or to change your email. At least 8 characters.'}
        </p>
        {error && (
          <p className="settings-error" role="alert">
            <WarningCircleIcon size={18} aria-hidden />
            {error}
          </p>
        )}
        <div className="settings-actions">
          <button className="btn btn-primary" type="submit" disabled={!dirty || update.isPending}>
            {update.isPending ? 'Saving…' : 'Save changes'}
          </button>
          {saved && (
            <span className="settings-saved" role="status">
              <CheckIcon aria-hidden />
              Saved
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost push-right"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            <SignOutIcon size={16} aria-hidden />
            {logout.isPending ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </form>
    </section>
  )
}

/**
 * Workspaces: any number, Personal and Work to start. Rename in place, drag
 * to reorder, add at the bottom. Deleting asks first (it takes everything
 * in the workspace, with no Undo); the last one can't be deleted.
 */
function WorkspacesSection() {
  const { data: list = [] } = useWorkspaces()
  const { workspace, remove } = useWorkspace()
  const create = useCreateWorkspace()
  const rename = useRenameWorkspace()
  const move = useMoveWorkspace()
  const toast = useToast()
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const only = list.length <= 1

  function add(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    if (!value) return
    create.mutate(value, {
      onSuccess: () => setName(''),
      onError: (error) => toast(errorMessage(error)),
    })
  }

  function askDelete(id: number, label: string) {
    setConfirm({
      title: `Delete ${label}?`,
      body: `Its goals, projects, to-dos, notes and files are deleted for good. This can't be undone.`,
      action: `Delete ${label}`,
      run: () => {
        remove(id).catch((error) => toast(errorMessage(error)))
      },
    })
  }

  return (
    <section>
      <h3>Workspaces</h3>
      <p className="settings-copy">
        Each workspace has its own goals, projects, to-dos, notes and AI setting. Nothing is shared between them.
      </p>
      <SortableList
        items={list}
        noun="workspace"
        className="ws-list"
        itemClassName={() => 'ws-row'}
        onMove={(id, _placement, order) => move.mutate({ id, ids: order.map((w) => w.id) })}
        renderItem={(ws, handle) => (
          <>
            {handle}
            <InlineInput
              value={ws.name}
              aria-label="Workspace name"
              className="ws-name"
              maxLength={40}
              allowEmpty={false}
              onCommit={(value) =>
                rename.mutate(
                  { id: ws.id, name: value.trim() },
                  { onError: (error) => toast(errorMessage(error)) }
                )
              }
            />
            {ws.id === workspace && <span className="tag tag-neutral">Open</span>}
            <button
              className="btn btn-ghost btn-danger btn-icon"
              aria-label={`Delete ${ws.name}`}
              title={only ? 'You need at least one workspace.' : `Delete ${ws.name}`}
              disabled={only}
              onClick={() => askDelete(ws.id, ws.name)}
            >
              <TrashIcon size={16} aria-hidden />
            </button>
          </>
        )}
      />
      <form className="ws-add" onSubmit={add}>
        <input
          className="input"
          placeholder="New workspace"
          aria-label="New workspace name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn btn-secondary" type="submit" disabled={!name.trim() || create.isPending}>
          <PlusIcon size={16} aria-hidden />
          Add workspace
        </button>
      </form>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </section>
  )
}

/**
 * AI per workspace (WORK-MODE.md). Where the workspace asks for it (every
 * one but the original Personal), On first shows the warning; the setting
 * only changes on "I understand", every time.
 */
function AiSection() {
  const { data: settings } = useSettings()
  const setAi = useSetAiEnabled()
  const info = useCurrentWorkspaceInfo()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const available = !!settings?.ai_available
  const on = available && !!settings?.ai_enabled
  const warn = !!settings?.ai_ack_required
  const name = info?.name ?? settings?.workspace.name ?? 'this workspace'
  const limitMessage = aiLimitMessage(settings)

  function choose(value: boolean) {
    if (value === on) return
    if (value && warn) {
      setConfirm({
        title: `Turn on AI for ${name}?`,
        body: `Your to-dos, goals, projects and sub-goals in ${name} will be sent to an AI service to check alignment and suggest first steps. Don't enter confidential, proprietary, client or personal data, or anything your employer doesn't allow in outside tools. You're responsible for what you add; Focus isn't responsible for work information you choose to share.`,
        action: 'I understand, turn on AI',
        run: () => setAi.mutate({ enabled: true, acknowledged: true }),
      })
      return
    }
    setAi.mutate({ enabled: value })
  }

  return (
    <section>
      <h3 className="settings-h3-tag">
        AI alignment check
        <span className="tag tag-neutral">{name}</span>
      </h3>
      <p className="settings-copy">
        Compares each open to-do with your active goals, and blurs the ones that don't serve any of them. When it's
        off, nothing is checked and no chips or highlights show.
      </p>
      {warn && (
        <p className="settings-copy">
          Each workspace has its own setting. AI is off by default in new workspaces, so nothing from {name} leaves
          Focus unless you turn it on.
        </p>
      )}
      {warn && on && (
        <p className="settings-warning" role="note">
          <WarningIcon size={18} aria-hidden />
          AI is on for {name}. Keep confidential, client and other sensitive work information out of Focus.
        </p>
      )}
      <div className="seg" role="radiogroup" aria-label="AI alignment check">
        {[true, false].map((value) => (
          <label key={String(value)} className="seg-opt">
            <input
              type="radio"
              name="ai"
              checked={settings ? on === value : false}
              disabled={!available || !settings}
              onChange={() => choose(value)}
            />
            {value ? 'On' : 'Off'}
          </label>
        ))}
      </div>
      {settings && !available && (
        <p className="muted" style={{ fontSize: 13, marginTop: 'var(--space-2)' }}>
          Not set up on the server. Set AI_ENABLED=true and GEMINI_API_KEY, then restart the API and worker.
        </p>
      )}
      {available && limitMessage && (
        <p className="settings-warning" role="note">
          <WarningIcon size={18} aria-hidden />
          {limitMessage}
        </p>
      )}
      {/* Cancel leaves the radio on Off: the setting never changed. */}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </section>
  )
}

function TimerSection() {
  const { data: settings } = useSettings()
  const setMinutes = useSetTimerMinutes()
  const saved = settings?.timer_minutes
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? (saved === undefined ? '' : String(saved))

  function commit() {
    if (draft === null) return
    setDraft(null)
    const n = Number(draft)
    // Empty or invalid reverts; otherwise clamp to 1–180.
    if (!draft.trim() || !Number.isFinite(n)) return
    const minutes = Math.min(180, Math.max(1, Math.round(n)))
    if (minutes !== saved) setMinutes.mutate({ minutes })
  }

  return (
    <section>
      <h3>Timer</h3>
      <p className="settings-copy">
        The timer in the nav bar starts from this length. When it ends, you can run it again or pick a different
        length for that run.
      </p>
      <div className="field" style={{ maxWidth: 220 }}>
        <label htmlFor="timer-minutes">Default length (minutes)</label>
        <input
          id="timer-minutes"
          className="input"
          type="number"
          min={1}
          max={180}
          step={1}
          style={{ width: 120 }}
          disabled={!settings}
          value={value}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
    </section>
  )
}

const EMAILS: {
  on: 'email_due_today' | 'email_due_tomorrow' | 'email_weekly'
  at: 'email_due_today_at' | 'email_due_tomorrow_at' | 'email_weekly_at'
  label: string
  when: string
}[] = [
  { on: 'email_due_today', at: 'email_due_today_at', label: 'Due today', when: 'On days with a hard deadline, at' },
  { on: 'email_due_tomorrow', at: 'email_due_tomorrow_at', label: 'Due tomorrow', when: 'The day before anything dated, at' },
  { on: 'email_weekly', at: 'email_weekly_at', label: 'Weekly review', when: 'Sundays at' },
]

/**
 * Settings → Emails (emails handoff "Settings"): each reminder on or off,
 * and its send time in the user's timezone. User level: one set of emails
 * covers every workspace. The reminder emails' "Email settings" link lands
 * here (#email).
 */
function EmailSection({ email }: { email: string }) {
  const { data: settings } = useSettings()
  const save = useSetEmailSettings()
  const location = useLocation()
  const [drafts, setDrafts] = useState<Partial<Record<keyof EmailSettings, string>>>({})
  const available = !!settings?.email_available
  const disabled = !settings || !available

  useEffect(() => {
    if (location.hash !== '#email') return
    document.getElementById('email')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [location.hash])

  function commitTime(key: (typeof EMAILS)[number]['at']) {
    const draft = drafts[key]
    if (draft === undefined) return
    setDrafts((d) => {
      const next = { ...d }
      delete next[key]
      return next
    })
    // A cleared or half-typed time reverts.
    if (!/^\d{2}:\d{2}$/.test(draft) || draft === settings?.[key]) return
    save.mutate({ [key]: draft })
  }

  return (
    <section id="email">
      <h3>Emails</h3>
      <p className="settings-copy">
        Reminders sent to {email}. One set covers every workspace, and the times follow your timezone
        {settings?.timezone ? ` (${settings.timezone.replace(/_/g, ' ')})` : ''}.
      </p>
      <div className="email-prefs">
        {EMAILS.map((e) => (
          <div key={e.on} className="email-pref">
            <label className="email-pref-toggle">
              <input
                type="checkbox"
                className="check"
                checked={!!settings?.[e.on]}
                disabled={disabled}
                onChange={(ev) => save.mutate({ [e.on]: ev.target.checked })}
              />
              {e.label}
            </label>
            <span className="email-pref-when">
              <label htmlFor={`email-at-${e.on}`}>{e.when}</label>
              <input
                id={`email-at-${e.on}`}
                className="input email-pref-time"
                type="time"
                step={60}
                disabled={disabled || !settings?.[e.on]}
                value={drafts[e.at] ?? settings?.[e.at] ?? ''}
                onChange={(ev) => setDrafts((d) => ({ ...d, [e.at]: ev.target.value }))}
                onBlur={() => commitTime(e.at)}
                onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
              />
            </span>
          </div>
        ))}
      </div>
      {settings && !available && (
        <p className="muted" style={{ fontSize: 13, marginTop: 'var(--space-2)' }}>
          Email isn’t set up on the server yet. Set the AWS_* and MAIL_* variables, then restart the API and worker.
        </p>
      )}
    </section>
  )
}

const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

/** Light / Dark / System (color rules handoff). Per user, on every device. */
function AppearanceSection({ theme }: { theme: ThemePref | undefined }) {
  const setTheme = useSetTheme()
  const current = theme ?? 'light'
  return (
    <section>
      <h3>Appearance</h3>
      <p className="settings-copy">System follows your device's light or dark setting.</p>
      <div className="seg settings-theme" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => (
          <label key={t.value} className="seg-opt">
            <input
              type="radio"
              name="theme"
              value={t.value}
              checked={current === t.value}
              onChange={() => setTheme.mutate({ theme: t.value })}
            />
            {t.label}
          </label>
        ))}
      </div>
    </section>
  )
}

/**
 * Delete account: everything, in every workspace, for good. Asks for the
 * password, or for "DELETE" typed out on an account without one (Google).
 */
function DeleteAccountSection({ user }: { user: User }) {
  const remove = useDeleteAccount()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const hasPassword = user.has_password
  const ready = hasPassword ? value !== '' : value.trim() === 'DELETE'

  function close() {
    setOpen(false)
    setValue('')
    setError(null)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!ready || remove.isPending) return
    setError(null)
    remove.mutate(hasPassword ? { password: value } : { confirm: value.trim() }, {
      onError: (err) => {
        setValue('')
        setError(errorMessage(err))
      },
    })
  }

  return (
    <section className="settings-danger">
      <h3>Delete account</h3>
      <p className="settings-copy">
        Deletes your account and everything in it: every workspace, goal, project, to-do, note and file, plus any
        feedback you've sent. This can't be undone. Export your data first if you want a copy.
      </p>
      {!open ? (
        <button type="button" className="btn btn-secondary btn-danger" onClick={() => setOpen(true)}>
          <TrashIcon size={16} aria-hidden />
          Delete account…
        </button>
      ) : (
        <form className="settings-danger-form" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor="delete-confirm">
              {hasPassword ? 'Enter your password to confirm' : 'Type DELETE to confirm'}
            </label>
            <input
              id="delete-confirm"
              className="input"
              type={hasPassword ? 'password' : 'text'}
              autoComplete={hasPassword ? 'current-password' : 'off'}
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                setError(null)
              }}
            />
          </div>
          {error && (
            <p className="settings-error" role="alert">
              <WarningCircleIcon size={18} aria-hidden />
              {error}
            </p>
          )}
          <div className="settings-actions">
            <button className="btn btn-secondary btn-danger" type="submit" disabled={!ready || remove.isPending}>
              {remove.isPending ? 'Deleting…' : 'Delete my account'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={close} disabled={remove.isPending}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

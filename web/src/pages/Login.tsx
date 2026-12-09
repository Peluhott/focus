import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeftIcon,
  ArrowsClockwiseIcon,
  CircleIcon,
  FootprintsIcon,
  LinkSimpleIcon,
  PlusIcon,
  TargetIcon,
  WarningCircleIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import Landing from '../components/Landing'
import { ApiError } from '../lib/api'
import BootScreen from '../components/BootScreen'
import { useLogin, useMe, useSignup } from '../lib/auth'
import { useForcedLightTheme } from '../lib/theme'

type Mode = 'login' | 'signup'

/**
 * Sign in with Google (the API needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET;
 * without them the button lands back here with "isn't available"). Flip to hide it.
 */
const GOOGLE_SIGN_IN = true

/** Matches the API (PATCH /account and POST /auth/signup). */
const MIN_PASSWORD = 8
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The API's Google callback lands on /login?error=<code> when it can't sign in. */
function googleErrorText(code: string): string {
  switch (code) {
    case 'google_cancelled':
      return 'Google sign-in was cancelled.'
    case 'google_unverified':
      return "Your Google account's email isn't verified."
    case 'google_mismatch':
      return 'That email is already linked to a different Google account.'
    case 'google_unavailable':
      return "Sign in with Google isn't available right now."
    case 'signup_closed':
      return 'Sign-up is closed.'
    default:
      return "Couldn't sign in with Google. Try again."
  }
}

function errorText(error: unknown, mode: Mode): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.'
  if (error.code === 'invalid_credentials') return 'Email or password is incorrect.'
  if (error.code === 'rate_limited' || error.status === 429) {
    return 'Too many attempts. Try again in a minute.'
  }
  if (error.code === 'validation_error') {
    return mode === 'login' ? 'Enter your email and password.' : error.message
  }
  return error.message
}

/**
 * Login and sign-up: the landing page (design_handoff_focus_landing, with
 * the "depth of field" splash as its hero), then a split auth panel
 * (LOGIN-SIGNUP.md). Email and password, or Google (a full-page trip
 * through the API, which comes back here with ?error= when it fails).
 * "Forgot it?" stays hidden until there's a reset flow.
 */
export default function Login() {
  useForcedLightTheme()
  const { data: user, isPending, isError, refetch } = useMe()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const googleError = params.get('error')
  const [mode, setMode] = useState<Mode | null>(googleError ? 'login' : null)
  const [initialProblem] = useState(() => (googleError ? googleErrorText(googleError) : null))

  // Shown once: a reload or Back doesn't bring the message back.
  useEffect(() => {
    if (!googleError) return
    setParams(
      (p) => {
        p.delete('error')
        return p
      },
      { replace: true }
    )
  }, [googleError, setParams])

  const from = (location.state as { from?: string } | null)?.from ?? '/todos'
  // Same as the signed-in app: the waking-up screen until the API answers,
  // so nobody types a login into a server that isn't up yet.
  if (isPending) return <BootScreen />
  if (isError) return <BootScreen error onRetry={() => refetch()} />
  if (user) return <Navigate to={from} replace />

  if (mode) return <AuthPanel mode={mode} setMode={setMode} from={from} initialProblem={initialProblem} />

  return (
    <Landing
      onAuth={(m) => {
        setMode(m)
        window.scrollTo(0, 0)
      }}
    />
  )
}

function AuthPanel({
  mode,
  setMode,
  from,
  initialProblem,
}: {
  mode: Mode
  setMode: (m: Mode | null) => void
  from: string
  initialProblem: string | null
}) {
  const login = useLogin()
  const signup = useSignup()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<{ text: string; emailTaken?: boolean } | null>(
    initialProblem ? { text: initialProblem } : null
  )
  const busy = login.isPending || signup.isPending
  const isSignup = mode === 'signup'

  function switchMode(next: Mode) {
    setMode(next)
    setProblem(null)
  }

  function back() {
    setPassword('')
    setMode(null)
  }

  const done = () => {
    setPassword('')
    window.scrollTo(0, 0)
    navigate(from, { replace: true })
  }

  const failed = (error: unknown) => {
    setPassword('')
    if (error instanceof ApiError && error.code === 'email_taken') {
      setProblem({ text: 'That email already has an account.', emailTaken: true })
    } else {
      setProblem({ text: errorText(error, mode) })
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setProblem(null)
    if (isSignup) {
      if (!name.trim()) return setProblem({ text: 'Enter your name.' })
      if (!EMAIL.test(email.trim())) return setProblem({ text: 'Enter a valid email address.' })
      if (password.length < MIN_PASSWORD) {
        return setProblem({ text: `Passwords are at least ${MIN_PASSWORD} characters.` })
      }
      signup.mutate(
        { name: name.trim(), email: email.trim(), password },
        { onSuccess: done, onError: failed }
      )
    } else {
      if (!email.trim() || !password) return setProblem({ text: 'Enter your email and password.' })
      login.mutate({ email: email.trim(), password }, { onSuccess: done, onError: failed })
    }
  }

  return (
    <main className="auth" data-screen-label="Login panel">
      <div className="auth-col">
        <div className="auth-head">
          <span className="auth-wordmark">Focus</span>
          <button type="button" className="btn btn-ghost auth-back" onClick={back}>
            <ArrowLeftIcon size={16} aria-hidden />
            Back
          </button>
        </div>
        <div className="auth-form-block">
          <div className="auth-heading">
            <h1>{isSignup ? 'Make an account' : 'Welcome back'}</h1>
            <p>{isSignup ? 'Start with one goal. Add the rest when you need them.' : 'Pick up where you left off.'}</p>
          </div>
          <div className="seg auth-seg" role="radiogroup" aria-label="Log in or sign up">
            {(['login', 'signup'] as const).map((m) => (
              <label key={m} className="seg-opt">
                <input type="radio" name="auth-mode" checked={mode === m} onChange={() => switchMode(m)} />
                {m === 'login' ? 'Log in' : 'Sign up'}
              </label>
            ))}
          </div>
          {GOOGLE_SIGN_IN && (
            <>
              <GoogleButton from={from} />
              <p className="auth-or">or</p>
            </>
          )}
          <form className="auth-form" onSubmit={onSubmit} noValidate>
            {isSignup && (
              <div className="field">
                <label htmlFor="auth-name">Name</label>
                <input
                  id="auth-name"
                  className="input"
                  autoComplete="name"
                  placeholder="What should we call you?"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                className="input"
                type="password"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {isSignup && <span className="auth-hint">At least {MIN_PASSWORD} characters.</span>}
            </div>
            {problem && (
              <p className="auth-error" role="alert">
                <WarningCircleIcon size={18} aria-hidden />
                <span>
                  {problem.text}
                  {problem.emailTaken && (
                    <>
                      {' '}
                      <button type="button" className="auth-link" onClick={() => switchMode('login')}>
                        Log in
                      </button>{' '}
                      instead?
                    </>
                  )}
                </span>
              </p>
            )}
            <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={busy}>
              {isSignup ? (busy ? 'Creating account…' : 'Create account') : busy ? 'Logging in…' : 'Log in'}
            </button>
            {isSignup && (
              <p className="auth-legal">
                By creating an account, you confirm you're 13 or older and agree to the{' '}
                <Link to="/privacy" className="auth-link">
                  Privacy Policy
                </Link>
                .
              </p>
            )}
          </form>
          <p className="auth-switch">
            {isSignup ? 'Already have an account? ' : 'New to Focus? '}
            <button type="button" className="auth-link" onClick={() => switchMode(isSignup ? 'login' : 'signup')}>
              {isSignup ? 'Log in' : 'Sign up'}
            </button>
          </p>
        </div>
      </div>
      <FeatureOverview />
    </main>
  )
}

/**
 * Sign in with Google: a plain link, since it's a full-page trip to Google
 * and back (the API sets the session, then sends the browser to `from`).
 * Sign-up and login are the same flow.
 */
function GoogleButton({ from }: { from: string }) {
  return (
    <a
      className="auth-google"
      href={`/api/v1/auth/google/redirect?from=${encodeURIComponent(from)}`}
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      Continue with Google
    </a>
  )
}

/** Static, decorative previews: never real data. */
function FeatureOverview() {
  return (
    <aside className="auth-aside" data-screen-label="Feature overview">
      <div className="auth-intro">
        <h6>What's inside</h6>
        <h2>A few goals at a time. Every project and to-do traces back to one.</h2>
      </div>
      <div className="auth-feature">
        <div className="auth-feature-text">
          <LinkSimpleIcon size={28} aria-hidden />
          <h4>Every to-do checked</h4>
          <p>
            Each new to-do is matched to the goal or project it serves. Anything that doesn't fit gets flagged, so you
            can relink it or let it go.
          </p>
        </div>
        <div className="card elev-sm auth-preview" aria-hidden="true">
          <span className="auth-preview-label">To-dos</span>
          <div className="auth-preview-row">
            <CircleIcon size={20} />
            <span className="auth-preview-title">Easy 5 km run</span>
            <span className="tag tag-accent">
              <TargetIcon />
              Run a half marathon
            </span>
          </div>
          <div className="auth-preview-row">
            <CircleIcon size={20} />
            <span className="auth-preview-title">Transfer $20 to savings</span>
            <span className="tag tag-accent">
              <TargetIcon />
              Build an emergency fund
            </span>
          </div>
          <div>
            <div className="auth-preview-row">
              <CircleIcon size={20} />
              <span className="auth-preview-title">Research a new video game to play</span>
            </div>
            <span className="auth-preview-flag">
              <WarningIcon size={16} />
              Doesn't relate to any active goal.
            </span>
          </div>
        </div>
      </div>
      <div className="auth-feature">
        <div className="auth-feature-text">
          <FootprintsIcon size={28} aria-hidden />
          <h4>Help me start</h4>
          <p>Stuck on a to-do? Get a small first step you can add to the list.</p>
        </div>
        <div className="card elev-sm auth-preview" aria-hidden="true">
          <div className="auth-preview-row">
            <CircleIcon size={20} />
            <span className="auth-preview-title">Plan the Japan trip</span>
            <span className="auth-preview-hintbtn">
              <FootprintsIcon size={18} />
            </span>
          </div>
          <div className="auth-preview-panel">
            <FootprintsIcon size={20} className="auth-preview-panel-icon" />
            <div className="auth-preview-panel-main">
              <span className="hint-kicker">Start here</span>
              <span className="auth-preview-step">Open a note and list three cities you want to see.</span>
              <div className="hint-actions">
                <span className="btn btn-secondary hint-add">
                  <PlusIcon size={16} />
                  Add as to-do
                </span>
                <span className="btn btn-ghost hint-again">
                  <ArrowsClockwiseIcon size={16} />
                  Another idea
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

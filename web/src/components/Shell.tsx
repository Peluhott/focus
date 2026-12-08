import { Fragment, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  CalendarBlankIcon,
  ChatCircleTextIcon,
  CheckSquareIcon,
  FolderSimpleIcon,
  GearSixIcon,
  MagnifyingGlassIcon,
  NoteIcon,
  PlusIcon,
  SignOutIcon,
  TargetIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import { useLogout, useMe } from '../lib/auth'
import { activeOf, useGoals } from '../lib/goals'
import { useProjects } from '../lib/projects'
import { useSettings, useSyncTimezone } from '../lib/settings'
import { useAlignmentPolling, useTodos } from '../lib/todos'
import { errorMessage } from '../lib/optimistic'
import { openFeedback, openSearch } from '../lib/overlays'
import { useToast } from '../lib/toast'
import { matchesFilter, TodoFilterContext, useGoalFilter, type GoalFilter } from '../lib/todoFilter'
import type { Goal, Todo } from '../lib/types'
import { useWorkspace } from '../lib/workspace'
import { useCreateWorkspace, useWorkspaces } from '../lib/workspaces'
import AiLimitNotice from './AiLimitNotice'
import Feedback from './Feedback'
import NavTimer from './NavTimer'
import QuickAdd, { QuickAddButton } from './QuickAdd'
import SearchPalette from './SearchPalette'

/**
 * Signed-in shell (layout handoff 1b): a slim top bar (wordmark, workspace
 * tabs, search, timer) over a left sidebar (Add to-do; To-dos, Goals,
 * Projects; the Notes and Calendar tools; then Account: Settings, Send
 * feedback, Sign out) and the page. On To-dos the sidebar also holds the
 * goal filter. Everything here reflects the current workspace.
 */
export default function Shell({ children }: { children: ReactNode }) {
  const { data: goals } = useGoals()
  const { data: todos } = useTodos()
  // "open" = everything but archived; shares the Projects page's default cache.
  const { data: projects } = useProjects('open', 'all')
  const { data: settings } = useSettings()
  useSyncTimezone()
  useAlignmentPolling(todos)
  const { workspace, switching, switchTo } = useWorkspace()
  const { data: workspaces } = useWorkspaces()
  // The To-dos goal filter; the Shell is keyed by workspace, so a switch resets it.
  const [filter, setFilter] = useState<GoalFilter>('all')
  const filterValue = useMemo(() => ({ filter, setFilter }), [filter])

  const sections = [
    { to: '/todos', label: 'To-dos', icon: CheckSquareIcon, count: todos?.length },
    { to: '/goals', label: 'Goals', icon: TargetIcon, count: goals ? activeOf(goals).length : undefined },
    { to: '/projects', label: 'Projects', icon: FolderSimpleIcon, count: projects?.length },
  ]
  const tools = [
    { to: '/notes', label: 'Notes', icon: NoteIcon },
    { to: '/calendar', label: 'Calendar', icon: CalendarBlankIcon },
  ]

  return (
    <TodoFilterContext.Provider value={filterValue}>
      <header className="topbar" data-screen-label="Top bar">
        <span className="topbar-wordmark">Focus</span>
        <div className="ws-tabs" role="tablist" aria-label="Workspaces">
          {(workspaces ?? []).map((ws) => (
            <button
              key={ws.id}
              type="button"
              role="tab"
              className="ws-tab"
              aria-selected={workspace === ws.id}
              disabled={switching}
              onClick={() => switchTo(ws.id)}
            >
              <span>{ws.name}</span>
              <span className="ws-tab-bar" aria-hidden />
            </button>
          ))}
          <NewWorkspace onCreated={(id) => switchTo(id)} />
        </div>
        <span className="topbar-spacer" />
        <button
          type="button"
          className="btn btn-ghost topbar-search"
          aria-label="Search everything (⌘K)"
          onClick={openSearch}
        >
          <span className="topbar-search-label">
            <MagnifyingGlassIcon weight="duotone" aria-hidden />
            <span className="topbar-search-text">Search everything</span>
          </span>
          <span className="topbar-search-key">⌘K</span>
        </button>
        <div className="topbar-timer">
          <NavTimer defaultMinutes={settings?.timer_minutes} />
        </div>
      </header>
      <div className="shell-body">
        <aside className="sidebar" data-screen-label="Sidebar">
          <QuickAddButton />
          <nav className="side-nav" aria-label="Sections">
            {sections.map(({ to, label, icon: Icon, count }) => (
              <Fragment key={to}>
                {/* NavLink sets aria-current="page" (and keeps Projects current on a project's page). */}
                <NavLink to={to} className="side-item">
                  <Icon weight="duotone" className="side-icon" aria-hidden />
                  <span className="side-name">{label}</span>
                  {count !== undefined && <span className="side-count">{count}</span>}
                </NavLink>
                {to === '/todos' && <GoalFilters goals={goals} todos={todos} />}
              </Fragment>
            ))}
          </nav>
          <nav className="side-nav" aria-label="Tools">
            <span className="side-label">Tools</span>
            {tools.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="side-item">
                <Icon weight="duotone" className="side-icon" aria-hidden />
                <span className="side-name">{label}</span>
              </NavLink>
            ))}
          </nav>
          <AccountNav />
        </aside>
        <main className="shell-main">
          <AiLimitNotice />
          {children}
        </main>
      </div>
      <SearchPalette />
      <Feedback />
      <QuickAdd />
    </TodoFilterContext.Provider>
  )
}

/**
 * The goal filter under To-dos (handoff 2a): All, each active goal, No
 * goal, with counts. Only on the To-dos page, once there's a to-do and an
 * active goal.
 */
function GoalFilters({ goals, todos }: { goals: Goal[] | undefined; todos: Todo[] | undefined }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [filter, setFilter] = useGoalFilter()
  const active = activeOf(goals).filter((g) => g.id > 0)
  if (location.pathname !== '/todos' || !todos?.length || active.length === 0) return null
  const items: { key: GoalFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    ...active.map((g) => ({ key: g.id as GoalFilter, label: g.title || 'Untitled goal' })),
    { key: 'none', label: 'No goal' },
  ]
  return (
    <div className="side-filters" role="group" aria-label="Filter to-dos by goal">
      {items.map((f) => (
        <button
          key={f.key}
          type="button"
          className="side-filter"
          aria-pressed={filter === f.key}
          title={f.label}
          onClick={() => {
            setFilter(f.key)
            if (location.pathname !== '/todos') navigate('/todos')
          }}
        >
          <span className="side-filter-name">
            {f.key === 'none' && <WarningIcon className="side-filter-warn" size={15} weight="duotone" aria-hidden />}
            {f.label}
          </span>
          <span className="side-filter-count">{todos.filter((t) => matchesFilter(t, f.key)).length}</span>
        </button>
      ))}
    </div>
  )
}

/** The bottom of the sidebar: who's signed in, Settings, Send feedback, Sign out. */
function AccountNav() {
  const { data: user } = useMe()
  const logout = useLogout()
  return (
    <nav className="side-nav side-account" aria-label="Account">
      <span className="side-label">Account</span>
      {user?.email && (
        <span className="side-email" title={user.email}>
          {user.email}
        </span>
      )}
      <NavLink to="/settings" className="side-item">
        <GearSixIcon weight="duotone" className="side-icon" aria-hidden />
        <span className="side-name">Settings</span>
      </NavLink>
      <button type="button" className="side-item" onClick={openFeedback}>
        <ChatCircleTextIcon weight="duotone" className="side-icon" aria-hidden />
        <span className="side-name">Send feedback</span>
      </button>
      <button type="button" className="side-item" disabled={logout.isPending} onClick={() => logout.mutate()}>
        <SignOutIcon weight="duotone" className="side-icon" aria-hidden />
        <span className="side-name">Sign out</span>
      </button>
    </nav>
  )
}

/** "+ New" at the end of the workspace tabs: name a workspace, then open it. */
function NewWorkspace({ onCreated }: { onCreated: (id: number) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const create = useCreateWorkspace()
  const toast = useToast()

  const cancel = () => {
    setName('')
    setOpen(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const value = name.trim()
    if (!value) return cancel()
    create.mutate(value, {
      onSuccess: (ws) => {
        cancel()
        onCreated(ws.id)
      },
      onError: (error) => toast(errorMessage(error)),
    })
  }

  if (!open) {
    return (
      <button type="button" className="ws-tab ws-new" onClick={() => setOpen(true)}>
        <span className="ws-new-label">
          <PlusIcon size={14} aria-hidden />
          New
        </span>
        <span className="ws-tab-bar" aria-hidden />
      </button>
    )
  }
  return (
    <form className="ws-new-form" onSubmit={submit}>
      <input
        className="ws-new-input"
        autoFocus
        maxLength={40}
        placeholder="Name, then Enter"
        aria-label="New workspace name"
        value={name}
        disabled={create.isPending}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancel()
        }}
        onBlur={() => {
          if (!name.trim()) cancel()
        }}
      />
    </form>
  )
}

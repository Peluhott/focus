import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowClockwiseIcon,
  CalendarBlankIcon,
  CheckCircleIcon,
  CheckIcon,
  DotsThreeIcon,
  EyeSlashIcon,
  FootprintsIcon,
  LinkIcon,
  PlusIcon,
  RepeatIcon,
  TargetIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react'
import HintCard from '../components/HintCard'
import AutoGrowTextarea from '../components/AutoGrowTextarea'
import CatchUp from '../components/CatchUp'
import DatePicker from '../components/DatePicker'
import TodoOptions from '../components/TodoOptions'
import { draftToNewTodo, EMPTY_DRAFT, type TodoDraft } from '../lib/todoDraft'
import Someday from '../components/Someday'
import NotesField from '../components/NotesField'
import SortableList from '../components/SortableList'
import { completionToast, milestoneSentence } from '../lib/climb'
import { hardLabel, isPast, pastLabel, softLabel, useToday } from '../lib/dates'
import { activeOf, useGoals } from '../lib/goals'
import { useAiOn } from '../lib/settings'
import { isTemp, tempId } from '../lib/optimistic'
import { bumpDoneToday, statsKey, useCompletionStats, useDoneTodayCount, type CompletionStats } from '../lib/stats'
import { useToast } from '../lib/toast'
import { matchesFilter, useGoalFilter } from '../lib/todoFilter'
import {
  useAddTodo,
  useCompleteTodo,
  useDeleteTodo,
  useDismissTodo,
  useLinkTodo,
  useLogCompletion,
  useUndoCompletion,
  doneToday,
  useMoveTodo,
  useRecheckTodo,
  useReopenTodo,
  goesOffTrack,
  useTodos,
  useUpdateTodo,
} from '../lib/todos'
import type { LinkTarget, Todo } from '../lib/types'

/** Catch up's open state lasts for the session (catch-up handoff: "acceptable"). */
const TRAY_KEY = 'focus.catchUpOpen'

/**
 * A soft target that has passed waits in Catch up instead of the list
 * (catch-up handoff §3). Hard deadlines stay; recurring to-dos never carry
 * over.
 */
const inCatchUp = (t: Todo, today: string) =>
  !t.recurring && !isTemp(t.id) && !!t.date && t.date_kind === 'soft' && isPast(t.date, today)

/** A hard deadline that has passed: stays in place, with an amber edge. */
const carriedOver = (t: Todo, today: string) =>
  !t.recurring && !!t.date && t.date_kind === 'hard' && isPast(t.date, today)

/** To-dos (README §3): one list, in the order you set. */
export default function Todos() {
  const { data: todos, isPending, isError } = useTodos()
  const move = useMoveTodo()
  const aiOn = useAiOn()
  // Re-renders at local midnight, so passed soft targets move to Catch up.
  const today = useToday()
  // Loaded here too, so completion toasts can tell when you reach a camp.
  useCompletionStats()
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const addRef = useRef<HTMLInputElement>(null)
  const [trayOpen, setTrayOpen] = useState(() => sessionStorage.getItem(TRAY_KEY) === '1')
  const setTray = (open: boolean) => {
    sessionStorage.setItem(TRAY_KEY, open ? '1' : '0')
    setTrayOpen(open)
  }
  // Catch up row whose date picker an email link asked to open.
  const [trayPick, setTrayPick] = useState<{ id: number } | null>(null)
  const [somedayOpen, setSomedayOpen] = useState(false)
  // Catch up's "Someday" link shows the section even while it's empty.
  const [somedayForced, setSomedayForced] = useState(false)
  const [somedayScroll, setSomedayScroll] = useState(0)
  const somedayRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (somedayScroll > 0) somedayRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [somedayScroll])
  const openSomeday = () => {
    setSomedayForced(true)
    setSomedayOpen(true)
    setSomedayScroll((n) => n + 1)
  }

  const all = todos ?? []
  const catchUp = all.filter((t) => inCatchUp(t, today))
  const listed = all.filter((t) => !inCatchUp(t, today))
  // Filtered by goal from the sidebar ("all" by default).
  const { data: goals } = useGoals()
  const [filter] = useGoalFilter()
  const filterGoal = typeof filter === 'number' ? activeOf(goals).find((g) => g.id === filter) : undefined
  const shown = listed.filter((t) => matchesFilter(t, filter))
  useFocusTarget(
    !!todos,
    (id) => setExpanded((s) => ({ ...s, [id]: true })),
    () => addRef.current?.focus(),
    // A to-do waiting in Catch up: open the tray so the row can be shown
    // (and, from an email's "Move to later", its date picker).
    (id, pick) => {
      if (!catchUp.some((t) => t.id === id)) return
      setTray(true)
      if (pick) setTrayPick({ id })
    }
  )
  // Open "Help me start" cards (closing one discards it).
  const [hints, setHints] = useState<Record<number, boolean>>({})

  // Recurring to-dos sit in their own band above the one-time list
  // (RECURRING-TODOS.md "Recurring band"); with the AI on, unaligned ones
  // move to "Set aside" at the bottom (V2-UI-CHANGES §7). Each group
  // reorders on its own. Catch up's to-dos are in none of them, but they
  // keep their hidden place in the order (`others`).
  const setAsideIds = new Set(
    aiOn ? shown.filter((t) => t.alignment_status === 'unaligned').map((t) => t.id) : []
  )
  const rest = shown.filter((t) => !setAsideIds.has(t.id))
  const recurring = rest.filter((t) => t.recurring)
  const oneTime = rest.filter((t) => !t.recurring)
  const setAside = shown.filter((t) => setAsideIds.has(t.id))
  const others = (group: Todo[]) => all.filter((t) => !group.includes(t))

  function renderGroup(items: Todo[], others: Todo[], className: string) {
    if (items.length === 0) return null
    return (
      <SortableList
        items={items}
        noun="to-do"
        className={className}
        itemId={(t) => `todo-${t.id}`}
        itemClassName={(t) => `todo-row${rowTint(t, aiOn)}${carriedOver(t, today) ? ' is-carried' : ''}`}
        isLocked={(t) => isTemp(t.id)}
        onMove={(id, placement, order) => move.mutate({ id, placement, order: [...order, ...others] })}
        renderItem={(todo, handle) => (
          <TodoRow
            todo={todo}
            handle={handle}
            expanded={!!expanded[todo.id]}
            onToggle={() => setExpanded((s) => ({ ...s, [todo.id]: !s[todo.id] }))}
            hintOpen={aiOn && !!hints[todo.id]}
            onToggleHint={() => setHints((s) => ({ ...s, [todo.id]: !s[todo.id] }))}
            index={all.findIndex((t) => t.id === todo.id)}
            aiOn={aiOn}
            today={today}
          />
        )}
      />
    )
  }

  return (
    <section data-screen-label="To-dos">
      <h1 className="page-title centered">To-dos</h1>
      <p className="page-subtitle centered">One list, in the order you set.</p>
      <DoneToday />
      <AddLine ref={addRef} filterGoal={filterGoal?.id ?? null} />
      {isError && <p className="muted centered">Couldn't load your to-dos.</p>}
      {todos && (
        <>
          {recurring.length > 0 && (
            <div className="recurring-band">
              <div className="recurring-label">
                <span className="recurring-kicker">
                  <RepeatIcon aria-hidden />
                  Recurring
                </span>
                <span className="recurring-sub">Always on your list. Check off each time.</span>
              </div>
              {renderGroup(recurring, others(recurring), 'recurring-list')}
            </div>
          )}
          {oneTime.length > 0 && (
            <div className={`todo-group${recurring.length > 0 ? ' after-band' : ''}`}>
              {(recurring.length > 0 || setAside.length > 0) && (
                <div className="todo-group-label">One-time</div>
              )}
              {renderGroup(oneTime, others(oneTime), 'todo-list')}
            </div>
          )}
          {setAside.length > 0 && (
            <div className={`todo-group set-aside${rest.length > 0 ? ' after-band' : ''}`}>
              <div className="set-aside-head">
                <span className="set-aside-kicker">
                  <EyeSlashIcon aria-hidden />
                  Set aside · {setAside.length}
                </span>
                <span className="set-aside-sub">Not tied to any of your goals. Link one, keep it, or delete it.</span>
              </div>
              {renderGroup(setAside, others(setAside), 'todo-list')}
            </div>
          )}
        </>
      )}
      {!isPending && todos && listed.length === 0 && <p className="empty muted centered">Nothing on the list.</p>}
      {!isPending && todos && listed.length > 0 && shown.length === 0 && (
        <p className="empty muted centered">
          {filter === 'none'
            ? 'Every to-do is linked to a goal.'
            : `No to-dos linked to ${filterGoal?.title || 'this goal'} yet.`}
        </p>
      )}
      {todos && (
        <CatchUp
          items={catchUp}
          today={today}
          open={trayOpen}
          onToggle={() => setTray(!trayOpen)}
          onOpenSomeday={openSomeday}
          pick={trayPick}
        />
      )}
      <Someday
        ref={somedayRef}
        open={somedayOpen}
        forced={somedayForced}
        onToggle={() => setSomedayOpen((o) => !o)}
      />
    </section>
  )
}

/**
 * The add line (layout handoff 2a, with Quick add's options): an open line
 * with a +; focusing it opens the options (the sidebar's goal, if one is
 * picked, comes preselected). Enter adds the to-do on top and keeps the
 * goal and the panel for the next one. Esc closes and clears; leaving it
 * closes it only while the title is empty.
 */
const AddLine = forwardRef<HTMLInputElement, { filterGoal: number | null }>(function AddLine(
  { filterGoal },
  ref
) {
  const add = useAddTodo()
  const { data: goals } = useGoals()
  const [title, setTitle] = useState('')
  const [draft, setDraft] = useState<TodoDraft>(EMPTY_DRAFT)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)

  const close = () => {
    setOpen(false)
    setTitle('')
    setDraft(EMPTY_DRAFT)
  }

  function onFocus() {
    if (open) return
    setDraft({ ...EMPTY_DRAFT, goalId: filterGoal })
    setOpen(true)
  }

  function submit() {
    const text = title.trim()
    if (!text) return
    add.mutate({ ...draftToNewTodo(text, draft, goals), tempId: tempId() })
    setTitle('')
    setDraft((d) => ({ ...EMPTY_DRAFT, goalId: d.goalId }))
    inputRef.current?.focus()
  }

  return (
    <div
      className={`add-line${open ? ' is-open' : ''}`}
      data-screen-label="Add to-do"
      ref={wrapRef}
      onBlur={(e) => {
        const next = e.relatedTarget as Node | null
        if (next && wrapRef.current?.contains(next)) return
        if (!title.trim()) close()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        close()
        ;(document.activeElement as HTMLElement | null)?.blur()
      }}
    >
      <label className="add-line-row">
        <PlusIcon weight="duotone" className="add-line-icon" aria-hidden />
        <input
          ref={inputRef}
          className="add-line-input"
          placeholder="Add a to-do"
          aria-label="Add a to-do"
          aria-expanded={open}
          maxLength={500}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={onFocus}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            submit()
          }}
        />
        {open && <span className="add-line-hint">Enter to save · Esc to close</span>}
      </label>
      {open && (
        <div className="add-line-panel">
          <TodoOptions value={draft} onChange={setDraft} />
        </div>
      )}
    </div>
  )
})

/** "N done today" (TODO-COMPLETE.md): shows once there's one, bumps on each change. */
function DoneToday() {
  const { data: count = 0 } = useDoneTodayCount()
  const [bump, setBump] = useState(false)
  const last = useRef(count)
  useEffect(() => {
    if (count === last.current) return
    last.current = count
    setBump(true)
    const timer = window.setTimeout(() => setBump(false), 550)
    return () => window.clearTimeout(timer)
  }, [count])
  if (count <= 0) return null
  return (
    <p className="done-today" role="status">
      <CheckCircleIcon size={18} aria-hidden className="done-today-icon" />
      <span className={`done-today-count${bump ? ' is-bump' : ''}`}>{count}</span>
      done today
    </p>
  )
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Row color (spec "How it's shown", multi-goal spec): red for unaligned;
 * light green when it serves 2+ goals but not all; green for every active
 * goal. The label next to the chips carries the same meaning.
 */
function rowTint(t: Todo, aiOn: boolean) {
  if (!aiOn) return ''
  if (t.alignment_status === 'unaligned') return ' is-unaligned'
  if (t.alignment_status !== 'aligned') return ''
  if (t.match_level === 'all') return ' is-match-all'
  if (t.match_level === 'several') return ' is-match-several'
  return ''
}

/** Show up to 3 goal chips, then "+N". */
const MAX_CHIPS = 3

/**
 * Coming from the Calendar or search: once the list has loaded, scroll to
 * the to-do it opened and flash that row (search also expands it). Search's
 * "New to-do" focuses the add field. A reminder email's link does the same
 * from the URL (?focus=<id>, with &pick=1 for "Pick a new date" / "Move to
 * later": the row opens on its date picker).
 */
function useFocusTarget(
  loaded: boolean,
  expand: (id: number) => void,
  focusAdd: () => void,
  reveal: (id: number, pick: boolean) => void
) {
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as { focusTodo?: number; expand?: boolean; focusAdd?: boolean } | null
  const query = new URLSearchParams(location.search)
  const linked = Number(query.get('focus')) || undefined
  const target = state?.focusTodo ?? linked
  const wantsPick = linked !== undefined && query.get('pick') === '1'
  // The row panel opens on the date picker, so an email link expands it too.
  const wantsExpand = !!state?.expand || linked !== undefined
  const wantsAdd = !!state?.focusAdd
  useEffect(() => {
    if (!wantsAdd) return
    focusAdd()
    navigate('.', { replace: true, state: null })
  }, [wantsAdd, navigate])
  useEffect(() => {
    if (!loaded || target === undefined) return
    if (wantsExpand) expand(target)
    reveal(target, wantsPick)
    // The row may only appear on the next render (Catch up opening).
    let tries = 0
    const show = () => {
      const el = document.getElementById(`todo-${target}`)
      if (!el) {
        if (++tries < 10) window.requestAnimationFrame(show)
        return
      }
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el.classList.add('is-target')
      window.setTimeout(() => el.classList.remove('is-target'), 2000)
    }
    show()
    // Clear the state (and an email link's query) so a refresh or Back doesn't scroll again.
    navigate('.', { replace: true, state: null })
  }, [loaded, target, navigate])
}

function TodoRow({
  todo,
  handle,
  expanded,
  onToggle,
  hintOpen,
  onToggleHint,
  index,
  aiOn,
  today,
}: {
  todo: Todo
  handle: ReactNode
  expanded: boolean
  onToggle: () => void
  hintOpen: boolean
  onToggleHint: () => void
  index: number
  aiOn: boolean
  today: string
}) {
  const update = useUpdateTodo()
  const dismiss = useDismissTodo()
  const recheck = useRecheckTodo()
  const link = useLinkTodo()
  const [linking, setLinking] = useState(false)
  const complete = useCompleteTodo()
  const reopen = useReopenTodo()
  const logCompletion = useLogCompletion()
  const undoCompletion = useUndoCompletion()
  // A recurring check-off shows checked for 1 s, then clears itself.
  const [flash, setFlash] = useState(false)
  // Completing (TODO-COMPLETE.md): struck, then folding away, then removed.
  const [phase, setPhase] = useState<'struck' | 'fold' | null>(null)
  // The "+1" over the checkbox; a new key replays it.
  const [pop, setPop] = useState(0)
  const timers = useRef<number[]>([])
  // The completion still to send if the row unmounts mid-animation.
  const pendingFinish = useRef<(() => void) | null>(null)
  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t))
      pendingFinish.current?.()
    },
    []
  )
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms))
  const showPlusOne = () => {
    if (reducedMotion()) return
    setPop((n) => n + 1)
    later(() => setPop(0), 950)
  }
  const remove = useDeleteTodo()
  const qc = useQueryClient()
  const toast = useToast()
  const saved = !isTemp(todo.id)
  // AI display rules (spec "How it's shown"); nothing at all while it's off.
  const status = aiOn ? todo.alignment_status : null
  const matches = todo.matches ?? []
  const manual = todo.alignment_source === 'manual'
  const recurring = todo.recurring
  const checkedToday = doneToday(todo, today)

  // Goal badges. With 2+ goals they get a line of their own under the title,
  // so the title keeps the row's width instead of wrapping around them.
  const multiMatch = matches.length >= 2
  const badges = status === 'aligned' && (
    <>
      {(todo.match_level === 'several' || todo.match_level === 'all') && (
        <span className={`tag tag-neutral match-label match-${todo.match_level}`}>
          {todo.match_level === 'all' ? 'All goals' : `${matches.length} goals`}
        </span>
      )}
      {matches.slice(0, MAX_CHIPS).map((match) => (
        <span
          key={match.id}
          className="tag tag-accent align-chip"
          title={manual ? `Linked by you to ${match.title}` : (todo.alignment_reason ?? match.title)}
        >
          <TargetIcon aria-hidden />
          <span className="align-chip-name">{match.title}</span>
        </span>
      ))}
      {matches.length > MAX_CHIPS && (
        <span
          className="tag tag-accent align-chip"
          title={matches
            .slice(MAX_CHIPS)
            .map((m) => m.title)
            .join(', ')}
        >
          +{matches.length - MAX_CHIPS}
        </span>
      )}
    </>
  )

  const hasMeta =
    recurring ||
    (!multiMatch && !!badges) ||
    status === 'error' ||
    status === 'unaligned' ||
    (!!todo.date && !recurring)

  /** Delete now; the toast's Undo puts it back where it was (UNDO.md). */
  const onDelete = () => remove(todo)

  // A red to-do's checkbox moves it to the off-track backlog instead.
  const offTrack = goesOffTrack(todo, aiOn)

  function onComplete() {
    if (flash || phase) return // ignore clicks while the check or the fold-away shows
    // With the AI on, the completion counts toward the climb; say so when it
    // reaches a camp or tops a level.
    const before = aiOn ? qc.getQueryData<CompletionStats>(statsKey)?.total : undefined
    if (recurring && !offTrack) {
      showPlusOne()
      onLogRecurring(before)
      return
    }
    const message = offTrack
      ? recurring
        ? 'Moved to the off-track backlog. It no longer repeats.'
        : 'Moved to off-track'
      : before === undefined
        ? 'To-do completed'
        : completionToast(before, before + 1)
    const finish = () => {
      pendingFinish.current = null
      complete.mutate({ todo })
      toast(message, () => reopen.mutate({ todo, index }))
    }
    if (offTrack) {
      finish()
      return
    }
    // +1 rises, the title is struck, the row folds at 1 s and leaves at
    // 1.35 s; then the toast. "Done today" goes up on the tick. Reduced
    // motion: it just leaves.
    bumpDoneToday(qc, 1)
    if (reducedMotion()) {
      finish()
      return
    }
    pendingFinish.current = finish
    setPhase('struck')
    showPlusOne()
    later(() => setPhase('fold'), 1000)
    later(finish, 1350)
  }

  /** Recurring: log one completion; the row stays where it is. */
  function onLogRecurring(before: number | undefined) {
    setFlash(true)
    window.setTimeout(() => setFlash(false), 1000)
    const prev = todo
    const pending = logCompletion.mutateAsync({ todo })
    pending.catch(() => {}) // the mutation already toasts its error
    const milestone = before === undefined ? null : milestoneSentence(before, before + 1)
    const message = `Completion logged · Done ${todo.completion_count + 1}×.${milestone ? ` ${milestone}` : ''}`
    toast(message, () => {
      pending
        .then((saved) => {
          if (saved.completion_id !== undefined) {
            undoCompletion.mutate({ todo: prev, completionId: saved.completion_id })
          }
        })
        .catch(() => {})
    })
  }

  function onRepeat(on: boolean) {
    update.mutate({ id: todo.id, patch: { recurring: on } })
    if (on && todo.date) toast('Repeat is on. The date was removed.')
  }

  // Unaligned to-dos are blurred until you hover or focus the line, or open
  // its panel or link picker.
  const blurred = status === 'unaligned' && !expanded && !linking

  return (
    <div className={`todo-fold${phase === 'fold' ? ' is-folding' : ''}`}>
      <div className="todo-fold-inner">
      <div className={`row-main todo-main${blurred ? ' is-blurred' : ''}`}>
        {handle}
        <span className="check-wrap">
          <input
            type="checkbox"
            className="check check-18"
            aria-label={offTrack ? 'Move to off-track' : 'Complete'}
            title={offTrack ? 'Move to off-track.' : undefined}
            checked={flash || phase !== null}
            disabled={!saved}
            onChange={onComplete}
          />
          {pop > 0 && (
            <span className="fx-plus" key={pop} aria-hidden>
              +1
            </span>
          )}
        </span>
        {recurring && (
          <RepeatIcon className="repeat-icon" size={16} aria-label="Repeats">
            <title>Repeats</title>
          </RepeatIcon>
        )}
        {/* Title and its marks (tally, goal chips, date). When they don't fit
            beside the title (phones), the marks wrap to a line under it
            instead of squeezing the title into a narrow column. */}
        <div className="todo-body">
        {phase ? (
          <span className="todo-title is-struck">
            <span className="struck-text">{todo.title}</span>
          </span>
        ) : (
          <AutoGrowTextarea
            value={todo.title}
            aria-label="To-do"
            className="todo-title"
            allowEmpty={false}
            readOnly={!saved}
            onCommit={(title) => update.mutate({ id: todo.id, patch: { title: title.trim() } })}
          />
        )}
        {hasMeta && (
        <div className="todo-meta">
        {recurring && (
          <span className="tally" aria-label={`Done ${todo.completion_count} times${checkedToday ? ', done today' : ''}`}>
            <span aria-hidden>Done {todo.completion_count}×</span>
            {checkedToday && (
              <span className="tally-today" aria-hidden>
                <CheckIcon size={12} />
                today
              </span>
            )}
          </span>
        )}
        {!multiMatch && badges}
        {status === 'unaligned' && (
          <span className="tag chip-amber align-chip">
            <WarningIcon size={15} weight="duotone" aria-hidden />
            <span className="align-chip-name">Not tied to a goal</span>
          </span>
        )}
        {status === 'error' && (
          <button
            className="btn btn-ghost retry-link"
            title={todo.alignment_reason ?? 'The AI check failed.'}
            onClick={() => recheck.mutate({ id: todo.id })}
          >
            <ArrowClockwiseIcon aria-hidden />
            Retry check
          </button>
        )}
        {todo.date && !recurring && <DateMarker date={todo.date} kind={todo.date_kind} today={today} />}
        </div>
        )}
        </div>
        {aiOn && saved && (
          <button
            className={`btn btn-ghost btn-icon row-icon hint-button${hintOpen ? ' is-open' : ''}`}
            aria-label="Help me start"
            title="Help me start"
            aria-expanded={hintOpen}
            onClick={onToggleHint}
          >
            <FootprintsIcon size={18} aria-hidden />
          </button>
        )}
        <button
          className="btn btn-ghost btn-icon row-icon"
          aria-label={recurring ? 'Notes and repeat' : 'Date and notes'}
          title={recurring ? 'Notes and repeat' : 'Date and notes'}
          aria-expanded={expanded}
          disabled={!saved}
          onClick={onToggle}
        >
          {recurring ? <DotsThreeIcon size={18} aria-hidden /> : <CalendarBlankIcon size={18} aria-hidden />}
        </button>
      </div>
      {multiMatch && badges && <div className="match-line">{badges}</div>}
      {hintOpen && saved && <HintCard todo={todo} onClose={onToggleHint} />}
      {status === 'unaligned' && (
        <div className="flag-line">
          <span className="flag-reason">
            <WarningIcon aria-hidden />
            {todo.alignment_reason ?? "Doesn't serve an active goal."}
          </span>
          <button className="btn btn-ghost flag-action" onClick={() => dismiss.mutate({ id: todo.id })}>
            This is fine
          </button>
          <button className="btn btn-ghost flag-action" onClick={() => setLinking(true)}>
            Link to…
          </button>
          <button className="btn btn-ghost btn-danger flag-action" disabled={!saved} onClick={onDelete}>
            <TrashIcon aria-hidden />
            Delete
          </button>
        </div>
      )}
      {linking && saved && (
        <LinkPicker
          linked={manual}
          onPick={(target) => {
            link.mutate({ id: todo.id, target })
            setLinking(false)
          }}
          onCancel={() => setLinking(false)}
        />
      )}
      {expanded && saved && (
        <div className="row-panel">
          {!recurring && (
            <DatePicker
              variant="panel"
              today={today}
              kind={todo.date_kind}
              onPick={(date, kind) => {
                update.mutate({ id: todo.id, patch: { date, date_kind: kind } })
                onToggle()
              }}
              onKind={
                todo.date ? (kind) => update.mutate({ id: todo.id, patch: { date_kind: kind } }) : undefined
              }
              onClear={() => {
                update.mutate({ id: todo.id, patch: { date: null } })
                onToggle()
              }}
              onClose={onToggle}
            />
          )}
          <NotesField
            className="on-bg"
            style={{ minHeight: 64 }}
            placeholder="Notes"
            aria-label="Notes"
            value={todo.notes}
            onCommit={(notes) => update.mutate({ id: todo.id, patch: { notes } })}
          />
          <div className="row-panel-actions">
            <label className="repeat-toggle">
              <input
                type="checkbox"
                className="check"
                role="switch"
                checked={recurring}
                onChange={(e) => onRepeat(e.target.checked)}
              />
              <RepeatIcon size={16} aria-hidden />
              Repeat
            </label>
            {aiOn && (
              <button className="btn btn-ghost" onClick={() => setLinking(true)}>
                <LinkIcon size={16} aria-hidden />
                Link to…
              </button>
            )}
            <button className="btn btn-ghost btn-danger push-right" onClick={onDelete}>
              <TrashIcon size={16} aria-hidden />
              Delete
            </button>
          </div>
          {recurring && (
            <p className="repeat-note">
              Stays on the list. Each check-off logs one completion. Repeating to-dos have no date, so
              they don't appear on the calendar.
            </p>
          )}
        </div>
      )}
      </div>
    </div>
  )
}

/**
 * The date in a row (catch-up handoff, "Dates"): a hard deadline is upright
 * ink with a square ("Due Tue, Dec 1"; bold on the day); a soft target is
 * italic grey with an open circle ("Thu"). A hard deadline that has passed
 * turns amber: "Due Tue · carried over". Never "overdue", never a count.
 */
function DateMarker({ date, kind, today }: { date: string; kind: Todo['date_kind']; today: string }) {
  const past = isPast(date, today)
  if (kind === 'hard') {
    if (past) {
      return (
        <span className="date-mark is-hard is-past" title="Hard deadline">
          <span className="mark-square" aria-hidden />
          <span>
            Due {pastLabel(date, today)} <em>· carried over</em>
          </span>
        </span>
      )
    }
    return (
      <span className={`date-mark is-hard${date === today ? ' is-today' : ''}`} title="Hard deadline">
        <span className="mark-square" aria-hidden />
        <span>{hardLabel(date, today)}</span>
      </span>
    )
  }
  return (
    <span className="date-mark is-soft" title="Soft target">
      <span className="mark-circle" aria-hidden />
      {past ? `from ${pastLabel(date, today)}` : softLabel(date, today)}
    </span>
  )
}

/**
 * "Link to…" (README §2): one button per active goal. To-dos link to goals
 * only. Picking one sets a manual link the AI never overwrites.
 */
function LinkPicker({
  linked,
  onPick,
  onCancel,
}: {
  linked: boolean
  onPick: (target: LinkTarget | null) => void
  onCancel: () => void
}) {
  const { data: goals } = useGoals()
  const targets: LinkTarget[] = activeOf(goals).map((g) => ({ id: g.id, title: g.title }))
  return (
    <div className="link-line" role="group" aria-label="Link to a goal">
      <span className="link-label">Link to</span>
      {targets.map((t) => (
        <button key={t.id} className="btn btn-secondary link-option" onClick={() => onPick(t)}>
          <TargetIcon aria-hidden />
          {t.title}
        </button>
      ))}
      {targets.length === 0 && <span className="link-label">No active goals.</span>}
      {linked && (
        <button className="btn btn-ghost link-option" onClick={() => onPick(null)}>
          Remove link
        </button>
      )}
      <button className="btn btn-ghost link-option" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}

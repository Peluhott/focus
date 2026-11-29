import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Goal from '#models/goal'
import Project from '#models/project'
import Todo from '#models/todo'
import type User from '#models/user'
import Workspace from '#models/workspace'
import { withMatchView } from '#services/matches'
import { appUrl, postalAddress } from '#services/email/config'
import {
  addDays,
  clockLabel,
  countWord,
  pastLabel,
  weekdayMonthDay,
  weekdayShort,
  weekRange,
} from '#services/email/dates'
import { actionUrl, pickDateUrl, unsubscribePageUrl } from '#services/email/tokens'

/**
 * What each reminder email shows (docs/design_handoff_focus_emails),
 * built from all of the user's workspaces, in workspace order and then
 * list order. Only open to-dos count: not done, not off-track, not in
 * Someday. Every label is final text; the templates only lay it out.
 * The same rules as the app: never "overdue", and no count of past items.
 */

export type Marker = 'hard' | 'soft' | 'passed' | 'carried'

export type Row = {
  title: string
  marker: Marker
  bold: boolean
  italic: boolean
  /** Goal tag: one goal's name, or "{n} goals". */
  tag: { text: string; multi: boolean } | null
  /** Right column: a date, or "from Mon" (amber, italic). */
  right: { text: string; italic: boolean; amber: boolean } | null
  /** Workspace name, only when the email has more than one. */
  workspace: string | null
  actions: { text: string; url: string }[]
}

export type Carried = {
  title: string
  due: string
  workspace: string | null
  actions: Row['actions']
}

export type GoalBlock = {
  title: string
  done: number
  total: number
  cells: boolean[]
  workspace: string | null
}

type Common = {
  subject: string
  preheader: string
  meta: string
  cadence: string
  button: { text: string; url: string }
  settingsUrl: string
  unsubscribeUrl: string
  postalAddress: string
}

export type DueTodayEmail = Common & {
  kind: 'due_today'
  title: string
  hard: Row[]
  carried: Carried[]
  soft: { title: string; workspace: string | null }[]
}

export type DueTomorrowEmail = Common & { kind: 'due_tomorrow'; title: string; rows: Row[] }

export type WeeklyEmail = Common & {
  kind: 'weekly'
  decide: Row[]
  deadlines: Row[]
  goals: GoalBlock[]
  doneLine: string | null
  doneUrl: string
}

export type Email = DueTodayEmail | DueTomorrowEmail | WeeklyEmail

type Ctx = {
  user: User
  workspaces: Workspace[]
  order: Map<number, number>
  names: Map<number, string>
}

async function contextOf(user: User): Promise<Ctx> {
  const workspaces = await Workspace.ofUser(user.id)
  return {
    user,
    workspaces,
    order: new Map(workspaces.map((w, i) => [w.id, i])),
    names: new Map(workspaces.map((w) => [w.id, w.displayName])),
  }
}

type Dated = { todo: Todo; tag: Row['tag'] }

/** Open, dated to-dos matching `where`, in workspace then list order, with goal tags. */
async function openDated(ctx: Ctx, where: (q: ReturnType<typeof Todo.query>) => void) {
  if (ctx.workspaces.length === 0) return []
  const q = Todo.query()
    .whereIn(
      'workspace_id',
      ctx.workspaces.map((w) => w.id)
    )
    .where('done', false)
    .where('off_track', false)
    .whereNull('someday_at')
    .whereNotNull('date')
  where(q)
  const todos = await q
  todos.sort(
    (a, b) =>
      ctx.order.get(a.workspaceId)! - ctx.order.get(b.workspaceId)! ||
      (a.position < b.position ? -1 : a.position > b.position ? 1 : a.id - b.id)
  )
  const views = await withMatchView(todos)
  return todos.map((todo, i): Dated => {
    const matches = views[i].matches
    const tag =
      matches.length === 0
        ? null
        : matches.length === 1
          ? { text: matches[0].title, multi: false }
          : { text: `${matches.length} goals`, multi: true }
    return { todo, tag }
  })
}

/** Workspace names show only when the items come from more than one. */
const labeler = (ctx: Ctx, workspaceIds: number[]) => {
  const several = new Set(workspaceIds).size > 1
  return (id: number) => (several ? (ctx.names.get(id) ?? null) : null)
}

const common = (user: User) => ({
  settingsUrl: `${appUrl()}/settings#email`,
  unsubscribeUrl: unsubscribePageUrl(user.id),
  postalAddress: postalAddress(),
})

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "A, B and C" */
function listOf(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Due today (7 AM): today's hard deadlines, hard deadlines carried over
 * from earlier, and today's soft targets. Null (no email) without at least
 * one hard deadline today.
 */
export async function dueToday(user: User, today: string): Promise<DueTodayEmail | null> {
  const ctx = await contextOf(user)
  const items = await openDated(ctx, (q) => q.where('date', '<=', today))
  const hard = items.filter((i) => i.todo.dateKind === 'hard' && i.todo.date === today)
  if (hard.length === 0) return null
  const carried = items.filter(
    (i) => i.todo.dateKind === 'hard' && i.todo.date! < today && !i.todo.recurring
  )
  const soft = items.filter((i) => i.todo.dateKind === 'soft' && i.todo.date === today)
  const ws = labeler(
    ctx,
    [...hard, ...carried, ...soft].map((i) => i.todo.workspaceId)
  )
  const u = user.id

  const title = `${plural(hard.length, 'deadline', 'deadlines')} today`
  return {
    kind: 'due_today',
    subject: `Due today: ${plural(hard.length, 'deadline', 'deadlines')}`,
    preheader: `${hard.map((i) => i.todo.title).join(', ')}.`,
    meta: `Due today · ${weekdayMonthDay(today)}`,
    title,
    hard: hard.map(({ todo, tag }) => ({
      title: todo.title,
      marker: 'hard',
      bold: true,
      italic: false,
      tag,
      right: null,
      workspace: ws(todo.workspaceId),
      actions: [
        { text: 'Done', url: actionUrl({ u, t: todo.id, a: 'done', d: todo.date }) },
        { text: 'Move to tomorrow', url: actionUrl({ u, t: todo.id, a: 'move', d: todo.date }) },
      ],
    })),
    carried: carried.map(({ todo }) => ({
      title: todo.title,
      due: `Due ${pastLabel(todo.date!, today)}`,
      workspace: ws(todo.workspaceId),
      actions: [
        { text: 'Done', url: actionUrl({ u, t: todo.id, a: 'done', d: todo.date }) },
        { text: 'Pick a new date', url: pickDateUrl(todo.id, todo.workspaceId) },
      ],
    })),
    soft: soft.map(({ todo }) => ({ title: todo.title, workspace: ws(todo.workspaceId) })),
    cadence: `Sent at ${clockLabel(user.emailDueTodayAt)} on days with a deadline.`,
    button: { text: 'Open today in Focus', url: `${appUrl()}/calendar` },
    ...common(user),
  }
}

/**
 * Due tomorrow (6 PM): everything dated tomorrow, hard deadlines first.
 * Null (no email) when nothing is dated tomorrow.
 */
export async function dueTomorrow(user: User, today: string): Promise<DueTomorrowEmail | null> {
  const tomorrow = addDays(today, 1)
  const ctx = await contextOf(user)
  const items = await openDated(ctx, (q) => q.where('date', tomorrow))
  if (items.length === 0) return null
  const hard = items.filter((i) => i.todo.dateKind === 'hard')
  const soft = items.filter((i) => i.todo.dateKind === 'soft')
  const ordered = [...hard, ...soft]
  const ws = labeler(
    ctx,
    ordered.map((i) => i.todo.workspaceId)
  )
  const dayAfter = weekdayShort(addDays(tomorrow, 1))
  const u = user.id
  const n = ordered.length

  // "{first 2 hard titles}, and {n-2} more for {Weekday}."
  const named = ordered.slice(0, 2).map((i) => i.todo.title)
  const rest = n - named.length
  const weekday = DateTime.fromISO(tomorrow, { zone: 'utc' }).setLocale('en-US').toFormat('cccc')
  const lead =
    rest > 0
      ? `${named.join(', ')}, and ${rest} more for ${weekday}.`
      : `${listOf(named)} for ${weekday}.`

  const title = `${plural(n, 'thing', 'things')} for tomorrow`
  return {
    kind: 'due_tomorrow',
    subject: title,
    preheader: `${lead} Mark ${n === 1 ? 'it' : 'them'} done or move ${n === 1 ? 'it' : 'them'} from here.`,
    meta: `Due tomorrow · ${weekdayMonthDay(tomorrow)}`,
    title,
    rows: ordered.map(({ todo, tag }) => ({
      title: todo.title,
      marker: todo.dateKind === 'hard' ? 'hard' : 'soft',
      bold: false,
      italic: todo.dateKind === 'soft',
      tag,
      right: null,
      workspace: ws(todo.workspaceId),
      actions: [
        { text: 'Done', url: actionUrl({ u, t: todo.id, a: 'done', d: todo.date }) },
        { text: `Move to ${dayAfter}`, url: actionUrl({ u, t: todo.id, a: 'move', d: todo.date }) },
      ],
    })),
    cadence: 'Sent the evening before any day with a deadline.',
    button: { text: 'Open tomorrow in Focus', url: `${appUrl()}/calendar` },
    ...common(user),
  }
}

/**
 * Weekly review (Sunday): soft targets that passed this week (to decide
 * on), next Mon–Sun's hard deadlines and project due dates, each
 * workspace's active goals, and how many things were done this week. Null
 * when there's nothing at all to say.
 */
export async function weekly(user: User, today: string): Promise<WeeklyEmail | null> {
  const ctx = await contextOf(user)
  const weekStart = addDays(today, -6)
  const nextFrom = addDays(today, 1)
  const nextTo = addDays(today, 7)
  const wsIds = ctx.workspaces.map((w) => w.id)
  const u = user.id

  const passed = await openDated(ctx, (q) =>
    q.where('date_kind', 'soft').where('date', '>=', weekStart).where('date', '<', today)
  )
  const decideItems = passed.filter((i) => !i.todo.recurring)
  const hardNext = await openDated(ctx, (q) =>
    q.where('date_kind', 'hard').whereBetween('date', [nextFrom, nextTo])
  )
  const projects = wsIds.length
    ? await Project.query()
        .whereIn('workspace_id', wsIds)
        .whereNotIn('status', ['done', 'archived'])
        .whereBetween('due_date', [nextFrom, nextTo])
    : []

  const goals = wsIds.length
    ? await Goal.query()
        .whereIn('workspace_id', wsIds)
        .where('status', 'active')
        .preload('subGoals', (q) => q.orderBy('position'))
    : []
  goals.sort(
    (a, b) =>
      ctx.order.get(a.workspaceId)! - ctx.order.get(b.workspaceId)! ||
      (a.position < b.position ? -1 : a.position > b.position ? 1 : a.id - b.id)
  )
  // At most the workspace's goal limit, as in the app.
  const shown: Goal[] = []
  for (const w of ctx.workspaces) {
    shown.push(...goals.filter((g) => g.workspaceId === w.id).slice(0, w.focusLimit))
  }

  const since = DateTime.now().minus({ days: 7 }).toSQL()!
  const [{ count }] = wsIds.length
    ? await db
        .from('todo_completions')
        .whereIn('workspace_id', wsIds)
        .where('completed_at', '>=', since)
        .count('* as count')
    : [{ count: 0 }]
  const doneCount = Number(count)

  if (!decideItems.length && !hardNext.length && !projects.length && !shown.length && !doneCount) {
    return null
  }

  const ws = labeler(ctx, [
    ...decideItems.map((i) => i.todo.workspaceId),
    ...hardNext.map((i) => i.todo.workspaceId),
    ...projects.map((p) => p.workspaceId),
  ])
  const goalWs = labeler(
    ctx,
    shown.map((g) => g.workspaceId)
  )

  const deadlineRows = [
    ...hardNext.map(({ todo }) => ({
      date: todo.date!,
      title: todo.title,
      wsId: todo.workspaceId,
    })),
    ...projects.map((p) => ({
      date: p.dueDate!,
      title: p.title || 'Untitled project',
      wsId: p.workspaceId,
    })),
  ]
    // Stable: to-dos (list order) before projects on the same day.
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((d): Row => ({
      title: d.title,
      marker: 'hard',
      bold: false,
      italic: false,
      tag: null,
      right: { text: weekdayMonthDay(d.date), italic: false, amber: false },
      workspace: ws(d.wsId),
      actions: [],
    }))

  const deadlineCount = deadlineRows.length
  const clauses = [
    // No count of passed items (app rule), so no number here.
    decideItems.length
      ? decideItems.length === 1
        ? 'something to decide on'
        : 'a few things to decide on'
      : null,
    deadlineCount
      ? `${countWord(deadlineCount).toLowerCase()} ${deadlineCount === 1 ? 'deadline' : 'deadlines'} next week`
      : null,
    shown.length ? 'where your goals stand' : null,
  ].filter((c): c is string => !!c)

  return {
    kind: 'weekly',
    subject: 'Your weekly review is ready',
    preheader: clauses.length ? `${capitalize(listOf(clauses))}.` : 'Your week in Focus.',
    meta: `Week of ${weekRange(weekStart, today)}`,
    decide: decideItems.map(({ todo }) => ({
      title: todo.title,
      marker: 'passed',
      bold: false,
      italic: false,
      tag: null,
      right: { text: `from ${pastLabel(todo.date!, today)}`, italic: true, amber: true },
      workspace: ws(todo.workspaceId),
      actions: [
        { text: 'Keep', url: actionUrl({ u, t: todo.id, a: 'keep', d: todo.date }) },
        { text: 'Move to later', url: pickDateUrl(todo.id, todo.workspaceId) },
        { text: 'Let it go', url: actionUrl({ u, t: todo.id, a: 'letgo', d: todo.date }) },
      ],
    })),
    deadlines: deadlineRows,
    goals: shown.map((g) => {
      const cells = g.subGoals.map((s) => s.done)
      return {
        title: g.title,
        done: cells.filter(Boolean).length,
        total: cells.length,
        cells,
        workspace: goalWs(g.workspaceId),
      }
    }),
    doneLine: doneCount
      ? `${countWord(doneCount)} ${doneCount === 1 ? 'thing' : 'things'} done this week.`
      : null,
    doneUrl: `${appUrl()}/todos`,
    cadence: `Sent every Sunday at ${clockLabel(user.emailWeeklyAt)}.`,
    button: { text: 'Plan next week in Focus', url: `${appUrl()}/todos` },
    ...common(user),
  }
}

export const BUILDERS = { due_today: dueToday, due_tomorrow: dueTomorrow, weekly } as const

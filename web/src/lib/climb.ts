/**
 * "The climb" (README §2, Focus tracker): all-time completed to-dos turned
 * into progress up a series of mountains. Summits are at 100, 500, then every
 * 500 after that (1,000, 1,500, 2,000, …) with no top, so the next one is
 * never far off. Each level is one mountain with five equal steps from the
 * last summit to the next (100 → 500 is steps of 80; 1,000 → 1,500 of 100).
 */
const FIRST_PEAK = 100
const PEAK_STEP = 500
/** Camp names by step; 0 is the trailhead. */
export const CAMPS = ['Trailhead', 'Meadow', 'Tree line', 'Ridge', 'False summit', 'Summit'] as const

export const fmtN = (n: number) => n.toLocaleString('en-US')

/** The summit of level `i` (0-based): 100, 500, 1,000, 1,500, … */
export const peakOf = (i: number) => (i === 0 ? FIRST_PEAK : PEAK_STEP * i)
/** Where level `i` starts: the summit before it. */
export const baseOf = (i: number) => (i === 0 ? 0 : peakOf(i - 1))

/** The level being climbed: the first summit above the count. */
export function levelOf(count: number) {
  return count < FIRST_PEAK ? 0 : Math.floor(count / PEAK_STEP) + 1
}

export type ClimbState = {
  count: number
  /** 0-based level index; also the number of levels passed. */
  level: number
  /** This level's start and summit. */
  base: number
  peak: number
  step: number
  /** Current leg 0–4 and how far along it (0–1). */
  leg: number
  t: number
  levelsPassed: number
  /** The sentence after the big number. */
  sentence: string
}

export function climbState(count: number): ClimbState {
  const level = levelOf(count)
  const base = baseOf(level)
  const peak = peakOf(level)
  const step = (peak - base) / 5
  const into = count - base
  const leg = Math.min(4, Math.floor(into / step))
  const t = (into - leg * step) / step
  const nextIdx = leg + 1
  const toGo = base + nextIdx * step - count
  const sentence =
    nextIdx === 5
      ? `completed · ${fmtN(toGo)} to the summit`
      : `completed · ${fmtN(toGo)} to the ${CAMPS[nextIdx].toLowerCase()} at ${fmtN(base + nextIdx * step)}`
  return { count, level, base, peak, step, leg, t, levelsPassed: level, sentence }
}

/**
 * The milestone sentence when a completion crosses a camp or peak, e.g.
 * "You reached the ridge at 1,300." or "You topped level 2 at 500.", else null.
 */
export function milestoneSentence(before: number, after: number): string | null {
  if (after <= before) return null
  const lb = levelOf(before)
  const la = levelOf(after)
  if (la > lb) return `You topped level ${la} at ${fmtN(peakOf(la - 1))}.`
  const base = baseOf(la)
  const step = (peakOf(la) - base) / 5
  const kb = Math.floor((before - base) / step)
  const ka = Math.floor((after - base) / step)
  if (ka > kb) return `You reached the ${CAMPS[ka].toLowerCase()} at ${fmtN(base + ka * step)}.`
  return null
}

/** The completion toast, given the climb count before and after. */
export function completionToast(before: number, after: number) {
  const milestone = milestoneSentence(before, after)
  return milestone ? `To-do completed. ${milestone}` : 'To-do completed'
}

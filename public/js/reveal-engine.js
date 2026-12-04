import { freezeStart } from './freeze-engine.js'

export const nativeMode = (contest) => (contest.reveal ? 'ccpc' : 'icpc')

export function revealLayout(contest, rows, time, mode = nativeMode(contest)) {
  const threshold =
    mode === 'ccpc' ? (contest.reveal ?? contest.referenceReveal) : null
  if (!threshold || time >= freezeStart(contest, mode)) {
    return { visible: contest.problems.map((_, i) => i), hidden: [] }
  }
  const visible = [],
    hidden = []
  const eligible = threshold?.includeOfficialOnly
    ? rows.filter((r) => r.official)
    : rows
  const denominator = eligible.filter((r) => {
    if (threshold?.denominator === 'submitted')
      return r.cells.some((c) => c.attempts)
    if (threshold?.denominator === 'scored') return r.solved > 0
    return true
  }).length
  const ratioCount = Math[threshold?.rounding ?? 'floor'](
    denominator * threshold?.ratio,
  )
  contest.problems.forEach((_, i) => {
    const accepted = eligible.reduce(
      (n, r) => n + Number(r.cells[i].accepted !== null),
      0,
    )
    const reveal = accepted >= threshold.count || accepted >= ratioCount
    if (reveal) visible.push(i)
    else hidden.push(i)
  })
  return { visible, hidden }
}

export const anonymous = (i) => (i === 0 ? '?' : '?' + (i + 1))
export function rowOrder(layout, cells) {
  const group = (c) => (c.accepted !== null ? 0 : c.attempts ? 1 : 2)
  return [
    ...layout.visible,
    ...[...layout.hidden].sort((a, b) => {
      const x = cells[a],
        y = cells[b]
      return group(x) - group(y) || (x.last ?? 0) - (y.last ?? 0) || a - b
    }),
  ]
}

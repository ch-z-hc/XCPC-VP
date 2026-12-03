import { freezeStart, isFrozen } from './freeze-engine.js'

export function scoreProblem(sortedRuns, t, contest, own = false, mode) {
  const maskedFrom =
    !own && isFrozen(contest, t, mode) ? freezeStart(contest, mode) : Infinity
  let attempts = 0,
    pending = 0,
    wrong = 0,
    last = null,
    result = null
  for (const run of sortedRuns) {
    if (run.time > t) break
    attempts++
    if (run.time >= maskedFrom) {
      // A hidden AC cannot stop the public counter: its verdict is still unknown.
      pending++
      continue
    }
    last = run.time
    result = run.result
    if (result === 'AC' || result === 'FB') {
      const rule = contest.rule
      const credit = rule.timeRound(last / rule.timeUnit) * rule.timeUnit
      return {
        accepted: last,
        last,
        attempts,
        pending,
        wrong,
        result: 'AC',
        penalty: credit + wrong * rule.penalty,
      }
    }
    if (!contest.rule.exempt.has(result)) wrong++
  }
  return { accepted: null, last, attempts, pending, wrong, result, penalty: 0 }
}

export function scoreboard(contest, t, state) {
  const teams = [...contest.teams]
  if (state.team) {
    const runs = contest.problems.map(() => [])
    for (const sub of state.submissions) runs[sub.problem].push(sub)
    for (const list of runs) list.sort((a, b) => a.time - b.time)
    teams.push({ ...state.team, runs, sourceIndex: teams.length })
  }
  const rows = teams.map(({ runs, ...team }) => {
    const cells = runs.map((run) =>
      scoreProblem(run, t, contest, team.own, state.mode),
    )
    const solved = cells.filter((cell) => cell.accepted !== null).length
    const penalty = cells.reduce((sum, cell) => sum + cell.penalty, 0)
    const rankTime = contest.rule.rankRound(penalty / contest.rule.rankUnit)
    return { ...team, cells, solved, penalty, rankTime }
  })
  const compare = (a, b) => b.solved - a.solved || a.rankTime - b.rankTime
  rows.sort(
    (a, b) =>
      compare(a, b) ||
      (t >= contest.duration
        ? a.sourceIndex - b.sourceIndex
        : a.id.localeCompare(b.id)),
  )
  let officialCount = 0,
    previousOfficial
  for (const [i, row] of rows.entries()) {
    row.overall =
      i && compare(row, rows[i - 1]) === 0 ? rows[i - 1].overall : i + 1
    if (row.official) {
      officialCount++
      row.rank =
        previousOfficial && compare(row, previousOfficial) === 0
          ? previousOfficial.rank
          : officialCount
      previousOfficial = row
    } else row.rank = null
  }
  return rows
}

// A jump and a live tick share the same snapshot. Skip unchanged intervals.
export function eventIndex(times, t) {
  let lo = 0,
    hi = times.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (times[mid] <= t) lo = mid + 1
    else hi = mid
  }
  return lo
}

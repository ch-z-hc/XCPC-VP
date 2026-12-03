export const units = { ms: 0.001, s: 1, min: 60, h: 3600, d: 86400 }
export const seconds = ([value, unit]) => value * units[unit]
const simultaneous = { FB: 1, AC: 2, '?': 3 }
const compareRawRuns = (a, b) =>
  a.time - b.time ||
  (simultaneous[a.result] ?? 0) - (simultaneous[b.result] ?? 0)
export const localText = (value) =>
  typeof value === 'string' ? value : (value?.fallback ?? '')
const defaultExempt = ['AC', 'FB', '?', 'NOUT', 'CE', 'UKE', null]

export const ccpcThreshold = (raw) =>
  raw.sorter?.config?.extendedAlgorithms?.find(
    (item) => item.algorithm === 'CCPC26',
  )?.config.problemRevealAcceptedThreshold

export function parseContest(raw, id) {
  if (raw.sorter?.algorithm !== 'ICPC') throw new Error('仅支持 ICPC 排序器。')
  const cfg = raw.sorter.config ?? {}
  const eventTimes = new Set()
  const teams = raw.rows.map(({ user, statuses }, sourceIndex) => {
    const runs = raw.problems.map((_, index) => {
      const solutions = statuses[index]?.solutions ?? []
      if (!solutions.length && statuses[index]?.tries)
        throw new Error('该榜缺少逐次提交，无法准确回放。')
      return solutions
        .map((s) => {
          const time = seconds(s.time)
          if (!Number.isFinite(time) || time < 0)
            throw new Error('比赛提交时间无效。')
          eventTimes.add(time)
          return { time, result: s.result }
        })
        .sort(compareRawRuns)
    })
    return {
      id: String(user.id ?? sourceIndex),
      name: localText(user.name),
      school: localText(user.organization),
      official: user.official !== false,
      runs,
      sourceIndex,
    }
  })
  return {
    id,
    title: localText(raw.contest.title),
    startAt: raw.contest.startAt,
    duration: seconds(raw.contest.duration),
    freeze: seconds(raw.contest.frozenDuration ?? [0, 's']),
    problems: raw.problems.map((p, i) => ({
      alias: p.alias ?? String.fromCharCode(65 + i),
      title: localText(p.title),
    })),
    teams,
    times: [...eventTimes].sort((a, b) => a - b),
    rule: {
      penalty: seconds(cfg.penalty ?? [20, 'min']),
      exempt: new Set(cfg.noPenaltyResults ?? defaultExempt),
      timeUnit: units[cfg.timePrecision ?? 'ms'],
      timeRound: Math[cfg.timeRounding ?? 'floor'],
      rankUnit: units[cfg.rankingTimePrecision ?? 'ms'],
      rankRound: Math[cfg.rankingTimeRounding ?? 'floor'],
    },
    reveal: ccpcThreshold(raw),
  }
}

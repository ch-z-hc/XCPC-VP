import { nativeMode } from './reveal-engine.js'
import { changeClock, freshClock, speeds } from './contest-clock.js'
import { makeTeam, validateSubmission } from './submission-manager.js'

export const storageKey = (id) => 'xcpc-vp:1:' + id
export function newSession(contest, now = Date.now()) {
  return {
    version: 1,
    contestId: contest.id,
    mode: nativeMode(contest),
    clock: freshClock(now),
    team: null,
    submissions: [],
  }
}

export function readSession(raw, contest) {
  const obj = JSON.parse(raw)
  if (obj?.version !== 1 || obj.contestId !== contest.id)
    throw new Error('存档版本或比赛不匹配。')
  const mode = obj.mode === undefined ? nativeMode(contest) : obj.mode
  if (!['icpc', 'ccpc', 'open'].includes(mode))
    throw new Error('存档中的榜单赛制无效。')
  const c = obj.clock
  if (
    !c ||
    !Number.isFinite(c.seconds) ||
    c.seconds < 0 ||
    c.seconds > contest.duration ||
    !Number.isSafeInteger(c.anchor) ||
    c.anchor < 0 ||
    typeof c.running !== 'boolean' ||
    !speeds.includes(c.speed)
  )
    throw new Error('存档时钟无效。')
  const team =
    obj.team === null
      ? null
      : makeTeam(obj.team?.name, obj.team?.school, obj.team?.members)
  if (!Array.isArray(obj.submissions) || (!team && obj.submissions.length))
    throw new Error('存档提交列表无效。')
  const records = new Map()
  for (const item of obj.submissions) {
    const entry = validateSubmission(item, contest)
    if (
      records.has(entry.id) &&
      JSON.stringify(records.get(entry.id)) !== JSON.stringify(entry)
    )
      throw new Error('存档中有冲突的提交编号。')
    records.set(entry.id, entry)
  }
  return {
    version: 1,
    contestId: contest.id,
    mode,
    clock: {
      seconds: c.seconds,
      anchor: c.anchor,
      running: c.running,
      speed: c.speed,
    },
    team,
    submissions: [...records.values()],
  }
}

export function archive(state, duration, now = Date.now()) {
  return JSON.stringify(
    {
      ...state,
      clock: changeClock(state.clock, duration, { running: false }, now),
    },
    null,
    2,
  )
}

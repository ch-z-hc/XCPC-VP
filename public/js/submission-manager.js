export const verdicts = ['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'PE', 'OLE']
export function makeTeam(name, school, members) {
  const fields = [name, school, members].map((v) =>
    typeof v === 'string' ? v.trim() : '',
  )
  if (!fields[0] || fields.some((v) => v.length > 160))
    throw new Error('存档中的队伍资料无效。')
  return {
    id: '@vp',
    name: fields[0],
    school: fields[1],
    members: fields[2],
    official: true,
    own: true,
  }
}

export function validateSubmission(entry, contest) {
  if (
    !entry ||
    typeof entry.id !== 'string' ||
    !entry.id ||
    entry.id.length > 100 ||
    !Number.isInteger(entry.problem) ||
    !contest.problems[entry.problem] ||
    !verdicts.includes(entry.result) ||
    !Number.isInteger(entry.time) ||
    entry.time < 0 ||
    entry.time >= contest.duration
  )
    throw new Error('提交记录中的题目、结果或时间无效。')
  return {
    id: entry.id,
    problem: entry.problem,
    result: entry.result,
    time: entry.time,
  }
}

export function recordSubmission(state, contest, problem, result, time) {
  const entry = validateSubmission(
    { id: crypto.randomUUID(), problem, result, time },
    contest,
  )
  return {
    ...state,
    team: state.team ?? makeTeam('我的 VP 队伍', '', ''),
    submissions: [...state.submissions, entry],
  }
}
export function editSubmission(state, contest, entry) {
  const updated = validateSubmission(entry, contest)
  if (!state.submissions.some((s) => s.id === updated.id))
    throw new Error('这条提交已被删除。')
  return {
    ...state,
    submissions: state.submissions.map((s) => s.id === updated.id ? updated : s),
  }
}

export function deleteSubmission(state, id) {
  return { ...state, submissions: state.submissions.filter((s) => s.id !== id) }
}

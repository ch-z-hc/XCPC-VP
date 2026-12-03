export const verdicts = ['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'PE', 'OLE']
export function makeTeam(name, school, members) {
  const fields = [name, school, members].map((v) =>
    typeof v === 'string' ? v.trim() : '',
  )
  if (!fields[0] || !fields[1] || fields.some((v) => v.length > 160))
    throw new Error('请填写队名和学校，每项至多 160 字。')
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
  if (!state.team) throw new Error('请先创建 VP 队伍。')
  const entry = validateSubmission(
    { id: crypto.randomUUID(), problem, result, time },
    contest,
  )
  return { ...state, submissions: [...state.submissions, entry] }
}
export const undoSubmission = (state) => ({
  ...state,
  submissions: state.submissions.slice(0, -1),
})

export function isFrozen(contest, t) {
  return t >= contest.duration - contest.freeze && t < contest.duration
}

export function isVisible(time, t, contest, own) {
  if (time > t) return false
  return (
    own || !isFrozen(contest, t) || time < contest.duration - contest.freeze
  )
}

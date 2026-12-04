const freezeSeconds = 60 * 60

export const freezeStart = (contest, mode) =>
  mode === 'open' ? contest.duration : Math.max(0, contest.duration - freezeSeconds)

export function isFrozen(contest, t, mode) {
  return t >= freezeStart(contest, mode) && t < contest.duration
}

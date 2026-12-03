export const freezeStart = (contest, mode) =>
  mode === 'open' ? contest.duration : contest.duration - contest.freeze

export function isFrozen(contest, t, mode) {
  return t >= freezeStart(contest, mode) && t < contest.duration
}

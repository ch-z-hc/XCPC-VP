export const freezeStart = (contest) => contest.duration - contest.freeze

export function isFrozen(contest, t) {
  return t >= freezeStart(contest) && t < contest.duration
}

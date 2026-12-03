export const speeds = [1, 2, 5, 10]
export const freshClock = (now = Date.now()) => ({
  seconds: 0,
  anchor: now,
  speed: 1,
  running: false,
})

// Anchor once per command. Rendering, tab throttling and refresh never add ticks.
export function elapsed(clock, duration, now = Date.now()) {
  const delta = clock.running
    ? (Math.max(0, now - clock.anchor) * clock.speed) / 1000
    : 0
  return Math.min(duration, clock.seconds + delta)
}

export function changeClock(clock, duration, patch, now = Date.now()) {
  const seconds = Math.max(
    0,
    Math.min(duration, patch.seconds ?? elapsed(clock, duration, now)),
  )
  return {
    seconds,
    anchor: now,
    speed: patch.speed ?? clock.speed,
    running: seconds < duration && (patch.running ?? clock.running),
  }
}

export function formatTime(seconds) {
  const n = Math.floor(seconds)
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':')
}

export function parseTime(text, duration) {
  const parts = text.trim().split(':')
  const valid =
    parts.length === 3 &&
    parts.every((v) => /^\d{1,2}$/.test(v)) &&
    +parts[1] < 60 &&
    +parts[2] < 60
  const n = +parts[0] * 3600 + +parts[1] * 60 + +parts[2]
  if (!valid || n > duration)
    throw new Error('请填写比赛范围内的时刻，格式为 HH:MM:SS。')
  return n
}

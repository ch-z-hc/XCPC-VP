import test from 'node:test'
import assert from 'node:assert/strict'
import {
  elapsed,
  changeClock,
  formatTime,
  parseTime,
} from '../public/js/contest-clock.js'
import { newSession, readSession, archive } from '../public/js/persistence.js'
import { makeTeam, recordSubmission } from '../public/js/submission-manager.js'
const contest = { id: 'example', duration: 18000, problems: [{}] }
test('暂停保留小数秒，变速不跳跃，运行时跳转，刷新、离线及结束', () => {
  let s = newSession(contest, 1000)
  s.clock = changeClock(s.clock, 18000, { running: true }, 1000)
  s.clock = changeClock(s.clock, 18000, { speed: 10 }, 2150)
  assert.equal(elapsed(s.clock, 18000, 2150), 1.15)
  assert.equal(elapsed(s.clock, 18000, 3150), 11.15)
  s.clock = changeClock(s.clock, 18000, { running: false }, 3150)
  assert.equal(elapsed(s.clock, 18000, 5000), 11.15)
  s.clock = changeClock(s.clock, 18000, { seconds: 500, running: true }, 5100)
  const reloaded = readSession(JSON.stringify(s), contest)
  assert.equal(elapsed(reloaded.clock, 18000, 6100), 510)
  assert.equal(elapsed(reloaded.clock, 18000, 1e8), 18000)
  assert.equal(
    readSession(archive(s, 18000, 6100), contest).clock.running,
    false,
  )
  assert.equal(formatTime(parseTime('02:35:18', 18000)), '02:35:18')
  assert.throws(() => parseTime('03:67:63', 18000))
  assert.throws(() => parseTime('05:00:01', 18000))
})
test('存档导入原子替换、相同 ID 去重、冲突与跨场存档拒绝', () => {
  const s = recordSubmission(
    { ...newSession(contest), team: makeTeam('VP', '测试学校', 'A') },
    contest,
    0,
    'AC',
    59,
  )
  s.submissions.push({ ...s.submissions[0] })
  const loaded = readSession(JSON.stringify(s), contest)
  assert.equal(loaded.submissions.length, 1)
  assert.deepEqual(readSession(JSON.stringify(loaded), contest), loaded)
  s.submissions[1].time++
  assert.throws(() => readSession(JSON.stringify(s), contest))
  assert.throws(() =>
    readSession(JSON.stringify(loaded), { ...contest, id: 'other' }),
  )
  assert.throws(() => recordSubmission(loaded, contest, 1, 'AC', 100))
})

test('首次录入自动加入榜单，无学校的本队可恢复并继续提交', () => {
  const fresh = newSession(contest)
  assert.equal(fresh.team, null)
  const first = recordSubmission(fresh, contest, 0, 'WA', 10)
  assert.equal(first.team.name, '我的 VP 队伍')
  assert.equal(first.team.school, '')
  const restored = readSession(archive(first, contest.duration), contest)
  assert.deepEqual(restored.team, first.team)
  const next = recordSubmission(restored, contest, 0, 'AC', 90)
  assert.deepEqual(next.submissions.map((s) => s.result), ['WA', 'AC'])
})

test('自选赛制随存档恢复，旧存档沿用原赛规则', () => {
  for (const [native, reveal] of [
    ['ccpc', { count: 50 }],
    ['icpc', undefined],
  ]) {
    const c = { ...contest, reveal }
    const state = newSession(c)
    assert.equal(state.mode, native)
    delete state.mode
    assert.equal(readSession(JSON.stringify(state), c).mode, native)
    state.mode = native === 'icpc' ? 'ccpc' : 'icpc'
    assert.equal(readSession(archive(state, c.duration), c).mode, state.mode)
    state.mode = 'open'
    assert.equal(readSession(archive(state, c.duration), c).mode, 'open')
    state.mode = 'unknown'
    assert.throws(() => readSession(JSON.stringify(state), c))
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parseContest, seconds } from '../public/js/contest-parser.js'
import { isFrozen } from '../public/js/freeze-engine.js'
import { scoreProblem, scoreboard } from '../public/js/scoreboard-engine.js'
import { revealLayout, rowOrder } from '../public/js/reveal-engine.js'
import {
  makeTeam,
  recordSubmission,
  deleteSubmission,
  editSubmission,
} from '../public/js/submission-manager.js'

const read = (file) =>
  readFileSync(new URL('../public/data/' + file, import.meta.url))
for (const entry of JSON.parse(read('catalog.json'))) {
  test(
    entry.label + ' 原件、终榜顺序、官方并列名次、秒级罚时及每一道题的首次 AC',
    () => {
      const bytes = read(entry.file)
      const raw = JSON.parse(bytes)
      const contest = parseContest(raw, entry.id)
      assert.equal(
        createHash('sha256').update(bytes).digest('hex'),
        entry.sha256,
      )
      const final = scoreboard(contest, contest.duration, {})
      let officialCount = 0,
        previous,
        rank
      raw.rows.forEach((r, i) => {
        const actual = final[i],
          solved = r.score.value,
          total = seconds(r.score.time)
        assert.equal(actual.id, String(r.user.id))
        assert.equal(actual.solved, solved)
        assert.equal(actual.penalty, total)
        assert.equal(actual.official, r.user.official !== false)
        if (r.user.official !== false) {
          officialCount++
          const cfg = raw.sorter.config
          const rounded = Math[cfg.rankingTimeRounding ?? 'floor'](
            total / seconds([1, cfg.rankingTimePrecision ?? 'ms']),
          )
          const key = [solved, rounded].join('/')
          if (key !== previous) rank = officialCount
          previous = key
          assert.equal(actual.rank, rank)
        } else assert.equal(actual.rank, null)
        r.statuses.forEach((s, j) => {
          const accepted = s.result === 'AC' || s.result === 'FB'
          const first = (s.solutions ?? [])
            .filter((e) => ['AC', 'FB'].includes(e.result))
            .map((e) => seconds(e.time))
          assert.equal(
            actual.cells[j].accepted,
            first.length ? Math.min(...first) : null,
          )
          if (accepted) {
            const time = actual.cells[j].accepted
            assert.equal(s.time[1] === 's' ? Math.floor(time) : time, seconds(s.time))
            assert.equal(actual.cells[j].wrong, s.tries - 1)
          }
        })
      })
      assert.equal(
        officialCount,
        raw.rows.filter((r) => r.user.official !== false).length,
      )
      if (entry.id === 'ccpc2026xiamen') {
        assert.equal(officialCount, 300)
        assert.ok(contest.reveal)
        assert.deepEqual(entry.referenceReveal, contest.reveal)
      }
      if (entry.id === 'icpc2026shenyang') assert.equal(officialCount, 401)
      if (entry.id === 'icpc2026shanghai') assert.equal(officialCount, 361)
      if (entry.id === 'icpc2026nanchang') assert.equal(officialCount, 397)
      assert.ok(
        scoreboard(contest, 0, {}).every(
          (r) =>
            !r.solved && !r.penalty && r.cells.every((c) => c.attempts === 0),
        ),
      )
    },
  )
}
const [xm, sy] = ['ccpc2026xiamen', 'icpc2026shenyang'].map((id) =>
  parseContest(JSON.parse(read(id + '.srk.json')), id),
)

test('错误罚时、CE、首次 AC、未过和 AC 后提交', () => {
  const runs = ['CE', 'WA', 'TLE', 'MLE', 'RTE', 'PE', 'AC', 'WA', 'AC'].map(
    (result, i) => ({ result, time: i * 101 }),
  )
  const before = scoreProblem(runs, 505, xm)
  assert.equal(before.penalty, 0)
  assert.equal(before.attempts, 6)
  assert.equal(before.wrong, 5)
  const final = scoreProblem(runs, 808, xm)
  assert.equal(final.accepted, 606)
  assert.equal(final.attempts, 7)
  assert.equal(final.penalty, 6606)
  assert.equal(scoreProblem(runs, 808, sy).penalty, 6600)
})

test('RankLand 上游回放样点与揭晓边界', () => {
  for (const [t, solves, labels] of [
    [1914, 100, ''],
    [1915, 101, 'B'],
    [2496, 170, 'BL'],
    [4469, 465, 'ABL'],
    [8663, 844, 'ABJL'],
    [13001, 1120, 'ABDJL'],
    [14399, 1200, 'ABDJL'],
  ]) {
    const rows = scoreboard(xm, t, {})
    assert.equal(
      rows.reduce((n, r) => n + r.solved, 0),
      solves,
    )
    assert.equal(
      revealLayout(xm, rows, t)
        .visible.map((i) => xm.problems[i].alias)
        .join(''),
      labels,
    )
  }
  assert.equal(revealLayout(sy, scoreboard(sy, 0, {}), 0).hidden.length, 0)
})
test('匿名解题顺序与提交顺序，按原题序处理同秒', () => {
  const cells = [
    [null, 0, null],
    [null, 3, 260],
    [110, 2, 110],
    [70, 1, 70],
    [null, 1, 250],
    [70, 1, 70],
  ].map(([accepted, attempts, last]) => ({ accepted, attempts, last }))
  assert.deepEqual(
    rowOrder({ visible: [0], hidden: [1, 2, 3, 4, 5] }, cells),
    [0, 3, 5, 2, 4, 1],
  )
})
test('揭晓分母、打星过滤和取整', () => {
  const rows = [
    { official: true, solved: 1, cells: [{ attempts: 1, accepted: 80 }] },
    { official: true, solved: 0, cells: [{ attempts: 1, accepted: null }] },
    { official: true, solved: 0, cells: [{ attempts: 0, accepted: null }] },
    { official: false, solved: 1, cells: [{ attempts: 1, accepted: 90 }] },
  ]
  function visible(denominator, rounding, includeOfficialOnly) {
    const c = {
      ...xm,
      problems: [{}],
      reveal: {
        count: 50,
        ratio: 0.6,
        denominator,
        rounding,
        includeOfficialOnly,
      },
    }
    return revealLayout(c, rows, 100).visible.length
  }
  assert.equal(visible('all', 'ceil', true), 0)
  assert.equal(visible('submitted', 'floor', true), 1)
  assert.equal(visible('scored', 'ceil', true), 1)
  assert.equal(visible('submitted', 'ceil', false), 1)
  assert.equal(visible('all', 'round', false), 1)
})
test('封榜边界、封榜中本队提交、结束时还原、倒带', () => {
  const team = makeTeam('回放测试', '测试学校', '')
  let session = { team, submissions: [] }
  session = recordSubmission(session, xm, 0, 'AC', 14400)
  assert.equal(isFrozen(xm, 14399), false)
  assert.equal(isFrozen(xm, 14400), true)
  const officialBefore = scoreboard(xm, 14399, {})
  const lastFrozen = scoreboard(xm, 17999, {})
  const ranks = (rows) =>
    rows.map((r) => [r.id, r.solved, r.penalty, r.rank, r.overall])
  assert.deepEqual(ranks(lastFrozen), ranks(officialBefore))
  const pending = lastFrozen
    .flatMap((r) => r.cells)
    .filter((cell) => cell.pending)
  assert.equal(pending.length, 552)
  assert.equal(
    pending.reduce((sum, cell) => sum + cell.pending, 0),
    1610,
  )
  assert.equal(revealLayout(xm, officialBefore, 14399).visible.length, 5)
  const at = scoreboard(xm, 14400, session)
  assert.equal(at.find((r) => r.own).solved, 1)
  assert.equal(scoreboard(xm, 14399, session).find((r) => r.own).solved, 0)
  const boundary = [{ time: 14400, result: 'AC' }]
  assert.equal(scoreProblem(boundary, 14400, xm).accepted, null)
  assert.equal(scoreProblem(boundary, 18000, xm).accepted, 14400)
  assert.equal(revealLayout(xm, at, 14400).visible.length, 13)
  assert.equal(
    revealLayout(xm, scoreboard(xm, 18000, {}), 18000).visible.length,
    13,
  )
  assert.equal(isFrozen(xm, 18000), false)
  assert.equal(deleteSubmission(session, session.submissions[0].id).submissions.length, 0)
})
test('封榜只公布已经发生的提交，隐藏判定不会截断后续待揭晓计数', () => {
  const runs = [
    { time: 14399, result: 'WA' },
    { time: 14400, result: 'AC' },
    { time: 14410, result: 'CE' },
  ]
  assert.equal(scoreProblem(runs, 14399, xm).pending, 0)
  assert.equal(scoreProblem(runs, 14409, xm).pending, 1)
  const frozen = scoreProblem(runs, 14410, xm)
  assert.deepEqual(frozen, {
    accepted: null,
    last: 14399,
    attempts: 3,
    pending: 2,
    wrong: 1,
    result: 'WA',
    penalty: 0,
  })
  const differentVerdicts = [
    runs[0],
    { ...runs[1], result: 'TLE' },
    { ...runs[2], result: 'MLE' },
  ]
  assert.deepEqual(scoreProblem(differentVerdicts, 14410, xm), frozen)
  const final = scoreProblem(runs, 18000, xm)
  assert.equal(final.accepted, 14400)
  assert.equal(final.attempts, 2)
  assert.deepEqual(scoreProblem(runs, 14410, xm, true), final)
  const solvedBefore = [{ ...runs[0], result: 'AC' }, ...runs.slice(1)]
  assert.equal(scoreProblem(solvedBefore, 14410, xm).pending, 0)
  assert.deepEqual(scoreProblem(runs, 14410, xm, false, 'open'), final)
})

test('三场网络预选赛按 VP 赛制封榜和解封', () => {
  for (const id of ['icpc2026preliminary-1', 'icpc2026preliminary-2', 'ccpc2026preliminary']) {
    const c = parseContest(JSON.parse(read(id + '.srk.json')), id)
    const t = c.duration - 3600
    const run = [{ time: t, result: 'AC' }]
    for (const mode of ['icpc', 'ccpc']) {
      assert.equal(isFrozen(c, t - 1, mode), false)
      assert.equal(isFrozen(c, t, mode), true)
      assert.equal(scoreProblem(run, c.duration - 1, c, false, mode).pending, 1)
      assert.equal(scoreProblem(run, t, c, true, mode).accepted, t)
      assert.equal(scoreProblem(run, c.duration, c, false, mode).accepted, t)
    }
    assert.equal(scoreProblem(run, t, c, false, 'open').accepted, t)
  }
})
test('本队上升、对手反超、同分并列和打星不占位', () => {
  const rivals = [true, false].map((official, i) => ({
    id: String(i),
    official,
    sourceIndex: i,
    runs: [[{ time: 30, result: 'AC' }], [{ time: 230, result: 'AC' }]],
  }))
  const c = { ...xm, teams: rivals, problems: [{}, {}] }
  let s = { team: makeTeam('VP', '学校', ''), submissions: [] }
  s = recordSubmission(s, c, 0, 'AC', 40)
  s = recordSubmission(s, c, 1, 'AC', 200)
  const rank = (t) => scoreboard(c, t, s).find((r) => r.own).rank
  assert.deepEqual([rank(30), rank(40), rank(200), rank(230)], [2, 1, 1, 1])
  s = recordSubmission(s, c, 1, 'WA', 100)
  assert.equal(rank(230), 2)
  const [first, second, wrong] = s.submissions
  s = editSubmission(s, c, { ...wrong, time: 210 })
  assert.equal(rank(230), 1)
  assert.equal(s.submissions.length, 3)
  s = deleteSubmission(s, first.id)
  assert.equal(rank(230), 2)
  assert.deepEqual(s.submissions.map((entry) => entry.id), [second.id, wrong.id])
})

test('公开练习从开场显示题号，封榜时仍按已发生的提交排名', () => {
  const open = { mode: 'open' }
  assert.equal(
    revealLayout(xm, scoreboard(xm, 0, open), 0, open.mode).hidden.length,
    0,
  )
  const before = scoreboard(xm, 14408, open).find((r) => r.id === 'B41')
  const after = scoreboard(xm, 14409, open).find((r) => r.id === 'B41')
  assert.equal(before.cells[9].accepted, null)
  assert.equal(after.cells[9].accepted, 14409)
  assert.equal(after.solved, before.solved + 1)
  assert.ok(after.rank < before.rank)
  assert.equal(after.penalty, before.penalty + 14409)
  for (const mode of ['icpc', 'ccpc']) {
    const masked = scoreboard(xm, 14409, { mode }).find((r) => r.id === 'B41')
    assert.equal(masked.cells[9].pending, 1)
    assert.equal(masked.solved, before.solved)
  }
  assert.deepEqual(
    scoreboard(xm, xm.duration, open),
    scoreboard(xm, xm.duration, {}),
  )
})

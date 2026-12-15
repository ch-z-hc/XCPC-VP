import { parseContest, ccpcThreshold } from './contest-parser.js'
import {
  changeClock,
  elapsed,
  formatTime,
  parseTime,
  speeds,
} from './contest-clock.js'
import { scoreboard, eventIndex } from './scoreboard-engine.js'
import { freezeStart, isFrozen } from './freeze-engine.js'
import { revealLayout } from './reveal-engine.js'
import {
  recordSubmission,
  editSubmission,
  deleteSubmission,
  verdicts,
} from './submission-manager.js'
import { archive, newSession, readSession, storageKey } from './persistence.js'
import { $, node, options, ScoreboardView } from './scoreboard-view.js'

let catalog,
  contest,
  state,
  rows,
  layout,
  snapshotKey,
  clockKey,
  request,
  listedSchool,
  ownTimes = []
const view = new ScoreboardView()
const current = () => Math.floor(elapsed(state.clock, contest.duration))
const dialog = $('teamDialog')
const editor = $('editDialog')
const archives = $('archives')

function message(text, target = $('message')) {
  target.textContent = text
  target.hidden = !text
}
function on(id, event, fn) {
  $(id).addEventListener(event, async (e) => {
    if (event === 'submit') e.preventDefault()
    try {
      await fn(e)
    } catch (error) {
      const target = editor.open ? $('editError') : dialog.open ? $('dialogError') : $('message')
      message(error.message, target)
    }
  })
}
async function getJSON(url, signal) {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('载入比赛数据失败，HTTP ' + res.status)
  return res.json()
}
function persist() {
  try {
    localStorage.setItem(storageKey(contest.id), JSON.stringify(state))
    message('', $('storageWarning'))
  } catch {
    message('当前进度仅保留在此页，请在切换比赛或关闭页面前导出 VP 存档。', $('storageWarning'))
  }
}
function setClock(patch) {
  state.clock = changeClock(state.clock, contest.duration, patch)
  persist()
  tick()
}
function teamsChanged() {
  $('mode').value = state.mode
  const freezeAt = freezeStart(contest, state.mode)
  $('frozenBand').style.width = (100 * (contest.duration - freezeAt)) / contest.duration + '%'
  $('freezeMark').textContent = formatTime(freezeAt).slice(0, 5) + ' 封榜'
  $('freezeMark').style.left = (100 * freezeAt) / contest.duration + '%'
  const hideFreeze = freezeAt === contest.duration
  $('freezeMark').hidden = hideFreeze
  $('frozenBand').hidden = hideFreeze
  $('pendingLegend').hidden = hideFreeze
  ownTimes = state.submissions.map((s) => s.time).sort((a, b) => a - b)
  snapshotKey = null
  $('locate').disabled = !state.team
  updateHistory()
  const ownSchool = state.team?.school || ''
  if (listedSchool === ownSchool) return
  listedSchool = ownSchool
  const schools = new Set(contest.teams.map((r) => r.school))
  if (ownSchool) schools.add(ownSchool)
  const selected = $('school').value
  options($('school'), [
    ['', '全部学校'],
    ...[...schools]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
      .map((s) => [s, s]),
  ])
  $('school').value = schools.has(selected) ? selected : ''
}
function setLoading(item) {
  const locked = Boolean(item) || !contest
  $('mode').disabled = locked
  $('openTeam').disabled = locked
  archives.inert = locked
  $('standings').inert = locked
  document.querySelector('.clock-panel').inert = locked
  message(item ? '正在载入 ' + item.label + '…' : '', $('loading'))
}

async function load(id) {
  request?.abort()
  const controller = new AbortController()
  request = controller
  const item = catalog.find((x) => x.id === id) || catalog[0]
  archives.open = false
  setLoading(item)
  let nextContest
  try {
    const data = await getJSON('./data/' + item.file, controller.signal)
    if (controller.signal.aborted) return
    nextContest = parseContest(data, item.id)
    const reference = catalog.find((entry) => entry.id === 'ccpc2026xiamen')
    nextContest.referenceReveal = nextContest.reveal ?? reference.referenceReveal
    // Older cached catalogs did not include the fallback CCPC26 settings.
    if (!nextContest.referenceReveal) {
      const raw = await getJSON('./data/' + reference.file, controller.signal)
      if (controller.signal.aborted) return
      nextContest.referenceReveal = ccpcThreshold(raw)
      if (!nextContest.referenceReveal) throw new Error('未找到 CCPC26 揭晓配置。')
    }
  } catch (error) {
    if (controller.signal.aborted) return
    if (contest) $('contest').value = contest.id
    else $('title').textContent = '比赛加载失败'
    setLoading(null)
    message(item.label + ' 载入失败，请重新选择比赛或刷新页面。')
    return
  }
  contest = nextContest
  listedSchool = null
  $('contest').value = item.id
  message('')
  state = newSession(contest)
  message('', $('storageWarning'))
  try {
    const saved = localStorage.getItem(storageKey(item.id))
    if (saved) state = readSession(saved, contest)
  } catch {
    message('未能恢复本地存档，已打开比赛初始视图。')
  }
  try {
    localStorage.setItem('xcpc-vp:selected', item.id)
  } catch {
    message('浏览器无法保存比赛选择，请在关闭页面前导出 VP 存档。', $('storageWarning'))
  }
  $('title').replaceChildren(
    ...contest.title.split(/(程序设计竞赛)/).map((part, i) =>
      i % 2 ? node('span', part) : part,
    ),
  )
  $('meta').replaceChildren(
    node('span', `${contest.startAt.slice(0, 10)} ${contest.startAt.slice(11, 16)} 开赛 (UTC+8)`),
    node('span', `${contest.duration / 60} 分钟　·　${contest.teams.length} 支队伍　·　${contest.problems.length} 道题`),
  )
  $('seek').max = contest.duration
  $('endMark').textContent = formatTime(contest.duration).slice(0, 5)
  setLoading(null)
  $('search').value = $('kind').value = $('school').value = $('jump').value = ''
  view.page = 0
  view.cache.clear()
  teamsChanged()
  tick()
}
function draw(animate = false) {
  view.draw(contest, rows, layout, animate)
}
function tick() {
  if (!contest) return
  const t = current(),
    done = t >= contest.duration
  if (done && state.clock.running) {
    state.clock = changeClock(state.clock, contest.duration, { running: false })
    persist()
  }
  const clockFrame = [t, state.clock.speed, state.clock.running].join('/')
  if (snapshotKey !== null && clockKey === clockFrame) return
  clockKey = clockFrame
  const frozen = isFrozen(contest, t, state.mode)
  $('clock').textContent = formatTime(t)
  $('left').textContent = formatTime(contest.duration - t)
  $('phase').textContent = done
    ? '已结束'
    : frozen
      ? '封榜中'
      : state.clock.running
        ? '进行中'
        : t
          ? '已暂停'
          : '待开始'
  $('play').textContent = state.clock.running
    ? '暂停'
    : done
      ? '比赛结束'
      : t
        ? '继续比赛'
        : '开始比赛'
  $('play').disabled = done
  $('seek').value = t
  $('seek').setAttribute('aria-valuetext', formatTime(t))
  $('progress').style.width = (100 * t) / contest.duration + '%'
  for (const button of $('speeds').children)
    button.setAttribute(
      'aria-pressed',
      Number(button.value) === state.clock.speed,
    )
  const index = eventIndex(contest.times, t)
  const key = [index, eventIndex(ownTimes, t), frozen, done].join('/')
  if (key !== snapshotKey) {
    rows = scoreboard(contest, t, state)
    layout = revealLayout(contest, rows, t, state.mode)
    const solved = rows.reduce((n, r) => n + r.solved, 0)
    $('stats').textContent =
      state.mode === 'ccpc'
        ? `通过 ${solved} 题次 · 已揭晓 ${layout.visible.length} / ${contest.problems.length} 题`
        : `通过 ${solved} 题次`
    draw(snapshotKey !== null)
    snapshotKey = key
    updateScore()
  }
}
function updateScore() {
  if (!dialog.open) return
  const own = rows.find((r) => r.own)
  $('myScore').hidden = !own
  $('myScore').textContent = own
    ? `第 ${own.rank} 名　·　通过 ${own.solved} 题　·　罚时 ${Math.floor(own.penalty / 60)} 分钟`
    : ''
}

function updateHistory() {
  if (!dialog.open) return
  $('history').replaceChildren(
    ...[...state.submissions].reverse().map((s) => {
      const li = node('li')
      li.dataset.id = s.id
      const edit = node('button', '修改')
      edit.value = 'edit'
      const remove = node('button', '删除')
      remove.value = 'delete'
      li.append(
        node('span', formatTime(s.time)),
        node('span', contest.problems[s.problem].alias),
        node('span', s.result),
        edit, remove,
      )
      return li
    }),
  )
  if (!state.submissions.length) $('history').append(node('li', '暂无提交'))
}
function selectProblem(selected = null) {
  for (const button of $('known').children)
    button.setAttribute('aria-pressed', button === selected)
  for (const control of document.querySelector('.quick-results').children)
    control.disabled = !selected
}
function showTeam() {
  if (!contest) return
  message('', $('dialogError'))
  dialog.showModal()
  updateScore()
  updateHistory()
  $('known').replaceChildren(...contest.problems.map((p, index) => {
    const button = node('button', p.alias)
    button.value = index
    return button
  }))
  selectProblem()
  $('known').firstElementChild?.focus()
}
function changed(next) {
  state = next
  persist()
  teamsChanged()
  tick()
}
for (const speed of speeds) {
  const b = node('button', speed + '×')
  b.value = speed
  b.onclick = () => contest && setClock({ speed })
  $('speeds').append(b)
}
options(
  $('verdict'),
  [
    ['', '其他判定'],
    ...verdicts.filter((v) => v !== 'AC' && v !== 'WA').map((v) => [v, v]),
  ],
)
on('mode', 'change', () => changed({ ...state, mode: $('mode').value }))
on('contest', 'change', () => load($('contest').value))
on('play', 'click', () => setClock({ running: !state.clock.running }))
on('seek', 'input', () => setClock({ seconds: Number($('seek').value) }))
on('jumpForm', 'submit', () => {
  setClock({ seconds: parseTime($('jump').value, contest.duration) })
  message('')
})
for (const id of ['search', 'school', 'kind'])
  on(id, id === 'search' ? 'input' : 'change', () => {
    view.page = 0
    draw()
  })
function changePage(page) {
  const previousPage = view.page
  view.page = page
  draw()
  const matrix = $('matrix')
  if (view.page !== previousPage && matrix.getBoundingClientRect().top < 0) {
    matrix.scrollIntoView({ block: 'start' })
  }
}
on('pageNumber', 'focus', (e) => e.target.select())
on('pageNumber', 'keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    e.target.blur()
  }
})
on('pageNumber', 'blur', (e) => {
  const text = e.target.value.trim()
  if (/^[0-9]+$/.test(text)) changePage(Number(text) - 1)
  e.target.value = view.page + 1
})
on('prev', 'click', () => changePage(view.page - 1))
on('next', 'click', () => changePage(view.page + 1))
on('locate', 'click', () => {
  view.locate(rows)
  draw()
  document.querySelector('.own')?.scrollIntoView({ block: 'center' })
})
on('openTeam', 'click', showTeam)
dialog.addEventListener('close', () => {
  $('known').replaceChildren()
  $('customTime').open = false
  $('history').replaceChildren()
  $('subTime').value = ''
})
dialog.querySelector('.close').onclick = () => dialog.close()
on('known', 'click', (e) => {
  if (e.target.tagName !== 'BUTTON') return
  selectProblem(e.target)
})
on('subForm', 'click', (e) => {
  if (e.target.matches('.quick-results button')) submitResult(e.target.value)
})
on('verdict', 'change', (e) => {
  const result = e.target.value
  e.target.value = ''
  if (result) submitResult(result)
})
function submitResult(result) {
  const selected = $('known').querySelector('[aria-pressed="true"]')
  if (!selected) throw new Error('请选择题号。')
  const problem = Number(selected.value)
  const t = $('customTime').open && $('subTime').value
    ? parseTime($('subTime').value, contest.duration)
    : current()
  if (t >= contest.duration)
    throw new Error('比赛已结束，请填写结束前的实际提交时刻。')
  changed(recordSubmission(state, contest, problem, result, t))
  $('subTime').value = ''
  $('customTime').open = false
  selectProblem()
  message(t > current() ? '已录入，到指定时刻计入榜单。' : '', $('dialogError'))
}
options($('editResult'), verdicts.map((v) => [v, v]))
on('history', 'click', (e) => {
  if (e.target.tagName !== 'BUTTON') return
  const id = e.target.closest('li').dataset.id
  const entry = state.submissions.find((s) => s.id === id)
  if (!entry) return
  if (e.target.value === 'delete') {
    changed(deleteSubmission(state, id))
    message('', $('dialogError'))
    return
  }
  editor.dataset.id = id
  options($('editProblem'), contest.problems.map((p, i) => [i, p.alias]))
  $('editProblem').value = entry.problem
  $('editTime').value = formatTime(entry.time)
  $('editResult').value = entry.result
  message('', $('editError'))
  editor.showModal()
})
on('cancelEdit', 'click', () => editor.close())
on('editSubmission', 'submit', () => {
  const entry = state.submissions.find((s) => s.id === editor.dataset.id)
  if (!entry) throw new Error('这条提交已被删除。')
  const problem = Number($('editProblem').value)
  const time = parseTime($('editTime').value, contest.duration)
  changed(editSubmission(state, contest, { id: entry.id, problem, time, result: $('editResult').value }))
  editor.close()
  message('', $('dialogError'))
})
function dismissArchives(event) {
  if (!archives.contains(event.target)) archives.open = false
}
document.addEventListener('click', dismissArchives)
document.addEventListener('focusin', dismissArchives)
archives.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && archives.open) {
    archives.open = false
    archives.querySelector('summary').focus()
  }
})
on('reset', 'click', () => {
  archives.open = false
  if (!confirm('重置本场比赛的时钟、队伍和全部 VP 提交？')) return
  changed(newSession(contest))
  message('当前 VP 已重置。')
})
on('export', 'click', () => {
  archives.open = false
  const url = URL.createObjectURL(
    new Blob([archive(state, contest.duration)], { type: 'application/json' }),
  )
  const a = node('a')
  a.href = url
  a.download = contest.id + '.vp.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})
on('import', 'click', () => {
  archives.open = false
  $('file').click()
})
on('file', 'change', async () => {
  const file = $('file').files[0]
  $('file').value = ''
  if (!file) return
  if (file.size > 4 * 1024 * 1024) throw new Error('存档超过 4 MiB。')
  const version = request
  const text = await file.text()
  if (version !== request || archives.inert) return
  const next = readSession(text, contest)
  if (!confirm('使用此存档替换当前比赛的 VP 进度和本队记录？')) return
  changed(next)
  message('已恢复 VP 存档。')
})
window.addEventListener('storage', (e) => {
  if (!contest || e.key !== storageKey(contest.id) || !e.newValue) return
  try {
    state = readSession(localStorage.getItem(e.key), contest)
    teamsChanged()
    tick()
  } catch {
    message('另一个标签页的 VP 存档无效。')
  }
})
try {
  catalog = await getJSON('./data/catalog.json')
  for (const series of ['CCPC', 'ICPC']) {
    const group = document.createElement('optgroup')
    group.label = series
    options(
      group,
      catalog
        .filter((entry) => entry.id.startsWith(series.toLowerCase()))
        .map((entry) => [entry.id, entry.label]),
    )
    $('contest').append(group)
  }
  let selected
  try {
    selected = localStorage.getItem('xcpc-vp:selected')
  } catch {}
  await load(selected)
  const refresh = () => {
    if (!document.hidden && state?.clock.running) tick()
  }
  document.addEventListener('visibilitychange', refresh)
  setInterval(refresh, 200)
} catch (error) {
  $('title').textContent = '比赛加载失败'
  message('无法载入比赛目录，请刷新页面重试。')
}

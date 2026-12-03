import { anonymous, rowOrder } from './reveal-engine.js'
import { formatTime } from './contest-clock.js'

export const $ = (id) => document.getElementById(id)
export function node(tag, value, className) {
  const el = document.createElement(tag)
  if (value != null) el.textContent = value
  if (className) el.className = className
  return el
}
export function options(select, pairs) {
  select.replaceChildren(
    ...pairs.map(([value, label]) => new Option(label, value)),
  )
}

const colors = {
  AC: 'ac',
  WA: 'wa',
  TLE: 'tle',
  MLE: 'mle',
  RE: 're',
  RTE: 're',
  CE: 'ce',
}
const pageSize = 25

export class ScoreboardView {
  page = 0
  cache = new Map()
  header = ''

  draw(contest, rows, layout, animate = false) {
    const headings = layout.visible
      .map((i) => contest.problems[i])
      .concat(layout.hidden.map((_, i) => ({ alias: anonymous(i) })))
    const header = JSON.stringify(headings)
    if (this.header !== header) {
      const tr = node('tr')
      for (const label of ['Rank', 'Team', 'University', 'Solved', 'Penalty'])
        tr.append(node('th', label))
      for (const { alias, title } of headings) {
        const th = node('th', alias)
        if (title) th.title = title
        tr.append(th)
      }
      $('columns').replaceChildren(tr)
      this.header = header
    }
    const q = $('search').value.trim().toLocaleLowerCase()
    const school = $('school').value,
      kind = $('kind').value
    const list = rows.filter(
      (r) =>
        (!school || r.school === school) &&
        (!kind || r.official === (kind === 'official')) &&
        (!q ||
          [r.name, r.school, r.id].some((v) =>
            v.toLocaleLowerCase().includes(q),
          )),
    )
    const pages = Math.max(1, Math.ceil(list.length / pageSize))
    this.page = Math.max(0, Math.min(this.page, pages - 1))
    const start = this.page * pageSize
    const next = new Map(),
      children = [],
      moves = []
    for (const [pos, row] of list.slice(start, start + pageSize).entries()) {
      const cells = rowOrder(layout, row.cells).map((i) => row.cells[i])
      const key = JSON.stringify([
        row.rank,
        row.overall,
        row.name,
        row.school,
        row.solved,
        row.penalty,
        cells,
      ])
      const old = this.cache.get(row.id)
      const tr = old?.key === key ? old.tr : this.makeRow(row, cells)
      if (animate && old && old.pos !== pos) moves.push([tr, old.pos - pos])
      next.set(row.id, { key, tr, pos })
      children.push(tr)
    }
    if (!children.length) {
      const tr = node('tr'),
        td = node('td', '没有符合筛选条件的队伍')
      td.colSpan = headings.length + 5
      tr.append(td)
      children.push(tr)
    }
    const body = $('rows')
    if (
      children.length !== body.children.length ||
      children.some((tr, i) => tr !== body.children[i])
    )
      body.replaceChildren(...children)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const [tr, offset] of moves)
        tr.animate(
          [
            {
              transform: 'translateY(' + offset * tr.offsetHeight + 'px)',
              opacity: 0.65,
            },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 220 },
        )
    }
    this.cache = next
    $('rangeText').textContent = list.length
      ? `第 ${start + 1}–${Math.min(start + pageSize, list.length)} 支，共 ${list.length} 支`
      : '共 0 支'
    const pageInput = $('pageNumber')
    if (document.activeElement !== pageInput) pageInput.value = this.page + 1
    pageInput.disabled = pages === 1
    $('pageCount').textContent = pages
    $('prev').disabled = !this.page
    $('next').disabled = this.page + 1 >= pages
  }

  makeRow(row, cells) {
    const tr = node('tr', null, row.own ? 'own' : '')
    const rank = node('td', row.official ? row.rank : '★', 'rank')
    rank.title = '含打星总排名 ' + row.overall
    const team = node('td', row.name, 'team-cell')
    team.append(node('small', row.own ? 'VP · 本队' : row.id))
    team.append(node('span', row.school, 'mobile-school'))
    tr.append(
      rank,
      team,
      node('td', row.school, 'school-cell'),
      node('td', row.solved, 'num solved'),
      node('td', Math.floor(row.penalty / 60), 'num'),
    )
    for (const cell of cells) {
      const td = node('td')
      const verdict = cell.result === 'RTE' ? 'RE' : cell.result
      const box = node(
        'span',
        null,
        'cell ' +
          (cell.pending
            ? 'pending'
            : (colors[verdict] ?? (cell.attempts ? 'wa' : 'empty'))),
      )
      if (cell.accepted !== null) {
        box.append(
          node('b', '+' + (cell.wrong || '')),
          node('small', Math.floor(cell.accepted / 60) + '′'),
        )
        box.title = `AC · ${formatTime(cell.accepted)} · 错误 ${cell.wrong} 次`
      } else if (cell.pending) {
        box.append(
          node('b', '?' + cell.pending),
          node('small', '×' + cell.attempts),
        )
        const judged = cell.attempts - cell.pending
        box.title = `已判 ${judged} 次${judged ? '（最近 ' + verdict + '）' : ''} · 待揭晓 ${cell.pending} 次 · 共 ${cell.attempts} 次`
      } else if (cell.attempts) {
        box.append(
          node('b', verdict || '—'),
          node('small', '×' + cell.attempts),
        )
        box.title = `${cell.attempts} 次提交 · 最近 ${formatTime(cell.last)}`
      } else {
        box.textContent = '–'
      }
      td.append(box)
      tr.append(td)
    }
    return tr
  }

  locate(rows) {
    $('search').value = $('school').value = $('kind').value = ''
    this.page = Math.floor(rows.findIndex((r) => r.own) / pageSize)
  }
}

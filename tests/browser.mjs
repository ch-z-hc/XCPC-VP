import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
})
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
    })
    const page = await context.newPage(),
      errors = []
    page.setDefaultTimeout(20000)
    page.on('pageerror', (error) => {
      errors.push(error.message)
      console.error(error.message)
    })
    let dialogCount = 0
    page.on('dialog', (d) => {
      dialogCount++
      return d.accept()
    })
    await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8080/')
    const el = (id) => page.locator('#' + id)
    const click = (id) => el(id).click()
    const value = (id) => el(id).innerText()
    const jump = async (text) => {
      await el('jump').fill(text)
      await el('jump').press('Enter')
      await page.waitForFunction(
        (t) => document.querySelector('#clock').textContent === t,
        text,
      )
    }
    await el('openTeam').waitFor({ state: 'visible' })
    await page.waitForFunction(
      () => !document.querySelector('#openTeam').disabled,
    )
    assert.equal(
      await page
        .locator('header a.project-github')
        .allTextContents()
        .then((links) => links.join()),
      'GitHub',
    )
    assert.equal(
      await el('contest').locator('optgroup[label="ICPC"] option').count(),
      10,
    )
    assert.equal(
      await el('contest').locator('optgroup[label="CCPC"] option').count(),
      7,
    )
    assert.equal(await value('clock'), '00:00:00')
    assert.equal(await page.locator('#rows tr').count(), 25)
    const summary = el('archives').locator('summary')
    await summary.click()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Escape')
    assert(await summary.evaluate((node) => document.activeElement === node))
    assert(await el('export').isHidden())
    await summary.click()
    await el('title').click({ position: { x: 4, y: 4 } })
    assert(await el('export').isHidden())
    if (width === 390) {
      for (const button of await el('speeds').locator('button').all()) {
        const box = await button.boundingBox()
        assert(box.width >= 40 && box.height >= 40)
      }
    }
    const wenkaiFiles = await page.evaluate(async () => {
      await document.fonts.ready
      return performance.getEntriesByType('resource')
        .map((entry) => new URL(entry.name).pathname.split('/').pop())
        .filter((name) => name.startsWith('wenkai-') && name.endsWith('.woff2'))
    })
    assert.deepEqual(wenkaiFiles, ['wenkai-default.woff2'])
    assert.equal(await el('columns').locator('[title]').count(), 0)
    assert.ok(!(await el('columns').innerText()).includes('舞萌'))
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    // While the next contest is in flight, controls must not modify the old one.
    const initialId = await el('contest').inputValue()
    const badData = '**/data/icpc2026shanghai.srk.json'
    let release
    const delayed = new Promise((resolve) => { release = resolve })
    await page.route(badData, async (route) => {
      await delayed
      await route.fulfill({ json: {} })
    })
    await el('contest').selectOption('icpc2026shanghai')
    assert(await el('openTeam').isDisabled())
    assert(await el('archives').evaluate((element) => element.inert))
    assert(await page.locator('.clock-panel').evaluate((element) => element.inert))
    release()
    await el('message').waitFor({ state: 'visible' })
    assert.equal(await el('contest').inputValue(), initialId)
    assert(await el('openTeam').isEnabled())
    assert.equal(await value('clock'), '00:00:00')
    await page.unroute(badData)

    await click('next')
    assert.ok((await value('rangeText')).includes('26–50'))
    assert((await el('matrix').boundingBox()).y >= 0)
    await click('prev')
    const pageNumber = el('pageNumber')
    await pageNumber.fill('7')
    await pageNumber.press('Enter')
    assert.equal(await pageNumber.inputValue(), '7')
    assert.ok((await value('rangeText')).includes('151–175'))
    await pageNumber.fill('999')
    await pageNumber.press('Tab')
    assert.equal(await pageNumber.inputValue(), await value('pageCount'))
    assert.ok(await el('next').isDisabled())
    await pageNumber.fill('')
    await pageNumber.press('Enter')
    assert.equal(await pageNumber.inputValue(), await value('pageCount'))
    await el('search').fill('B41')
    assert.equal(await pageNumber.inputValue(), '1')
    assert.ok(await pageNumber.isDisabled())
    await el('search').fill('')
    assert.ok(await pageNumber.isEnabled())
    await click('play')
    await page.getByRole('button', { name: '10×', exact: true }).click()
    await page.waitForFunction(
      () => document.querySelector('#clock').textContent >= '00:00:04',
    )
    await click('play')
    const paused = await value('clock')
    await page.reload()
    await page.waitForFunction(
      (t) => document.querySelector('#clock').textContent === t,
      paused,
    )
    await jump('00:31:55')
    assert.equal(await el('columns').locator('th').nth(5).innerText(), 'B')
    await click('openTeam')
    assert.equal(await el('teamDialog').getByLabel('学校', { exact: true }).count(), 0)
    assert.equal(await el('locate').isDisabled(), true)
    const resultButton = (name) => el('subForm').getByRole('button', { name, exact: true })
    const problemButton = (name) => el('known').getByRole('button', { name, exact: true })
    assert.deepEqual(await el('known').locator('button').allTextContents(), [...'ABCDEFGHIJKLM'])
    assert.ok(await resultButton('AC').isDisabled())
    await problemButton('B').click()
    await el('verdict').selectOption('TLE')
    assert.ok((await value('history')).includes('TLE'))
    await el('history').getByRole('button', { name: '删除' }).first().click()
    assert.equal(dialogCount, 0)
    for (const result of ['WA', 'AC', 'WA']) {
      await problemButton('A').click()
      await resultButton(result).click()
      assert.ok(await resultButton(result).isDisabled())
    }
    assert.ok((await value('myScore')).includes('罚时 51 分钟'))
    assert.equal(await el('history').locator('li').count(), 3)
    await el('history').getByRole('button', { name: '修改' }).last().click()
    assert.equal(await el('editProblem').locator('option:checked').innerText(), 'A')
    await el('editResult').selectOption('CE')
    await el('editTime').fill('00:20:00')
    await el('editSubmission').getByRole('button', { name: '保存修改' }).click()
    assert.ok((await value('myScore')).includes('罚时 31 分钟'))
    assert.ok((await value('history')).includes('00:20:00'))
    assert.equal(await el('history').locator('li').first().locator('span').nth(1).innerText(), 'A')
    await el('history').getByRole('button', { name: '删除' }).first().click()
    assert.equal(dialogCount, 0)
    await page.getByRole('button', { name: '关闭', exact: true }).click()
    await el('search').fill('我的 VP 队伍')
    assert.equal(await page.locator('#rows tr.own').count(), 1)
    const schoolName = '宁波市镇海中学龘'
    // 用旧版保存的队伍资料验证刷新后仍可筛选和继续录入。
    await page.evaluate((school) => {
      const key = 'xcpc-vp:1:' + document.querySelector('#contest').value
      const saved = JSON.parse(localStorage.getItem(key))
      Object.assign(saved.team, { name: '浏览器测试队', school, members: 'A' })
      localStorage.setItem(key, JSON.stringify(saved))
    }, schoolName)
    await page.reload()
    await page.waitForFunction(() => !document.querySelector('#openTeam').disabled)
    await el('search').fill('浏览器测试队')
    assert.equal(await page.locator('#rows tr.own').count(), 1)
    const schoolSelector =
      width === 390 ? '.own .mobile-school' : '.own .school-cell'
    await page.locator(schoolSelector).scrollIntoViewIfNeeded()
    await page.evaluate(() => document.fonts.ready)
    const cdp = await context.newCDPSession(page)
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const { root } = await cdp.send('DOM.getDocument')
    const { nodeId } = await cdp.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: schoolSelector,
    })
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    assert.equal(
      fonts.reduce((sum, font) => sum + font.glyphCount, 0),
      schoolName.length,
    )
    assert.ok(
      fonts.every(
        (font) => font.isCustomFont && font.postScriptName === 'LXGWWenKai-Regular',
      ),
    )
    await cdp.detach()
    await el('school').selectOption(schoolName)
    await el('kind').selectOption('guest')
    assert.equal(await value('rangeText'), '共 0 支')
    await click('locate')
    assert.equal(await page.locator('#rows tr.own').count(), 1)
    await jump('04:00:00')
    assert.equal(await value('phase'), '封榜中')
    const ownScore = () =>
      page
        .locator('.own td')
        .evaluateAll((cells) => cells.slice(0, 5).map((td) => td.textContent))
    const beforeSwitch = await ownScore()
    await el('mode').selectOption('icpc')
    assert.equal(await el('columns').locator('th').last().innerText(), 'M')
    assert.deepEqual(await ownScore(), beforeSwitch)
    assert.equal(await value('clock'), '04:00:00')
    assert.equal(await value('phase'), '封榜中')
    await page.reload()
    await page.waitForFunction(
      () => document.querySelector('#clock').textContent === '04:00:00',
    )
    assert.equal(await el('mode').inputValue(), 'icpc')
    await el('mode').selectOption('ccpc')
    assert.equal(await el('columns').locator('th').last().innerText(), 'M')
    await el('search').fill('B41')
    const jCell = page.locator('#rows tr').first().locator('td').nth(14)
    await jump('04:00:08')
    assert.equal(await jCell.innerText(), '–')
    const frozenScore = await page
      .locator('#rows tr')
      .first()
      .locator('td')
      .nth(3)
      .innerText()
    await jump('04:00:09')
    assert.equal(await jCell.locator('b').innerText(), '?1')
    assert.ok(
      !(await jCell.locator('.cell').getAttribute('title')).includes('AC'),
    )
    await el('mode').selectOption('open')
    assert.ok(await el('freezeMark').isHidden())
    assert.ok(await el('frozenBand').isHidden())
    assert.ok(await el('pendingLegend').isHidden())
    assert.equal(await value('phase'), '已暂停')
    assert.equal(await jCell.locator('b').innerText(), '+')
    await page.reload()
    await page.waitForFunction(
      () => document.querySelector('#clock').textContent === '04:00:09',
    )
    assert.equal(await el('mode').inputValue(), 'open')
    await el('search').fill('B41')
    await el('mode').selectOption('icpc')
    assert.equal(await jCell.locator('b').innerText(), '?1')
    await el('mode').selectOption('ccpc')
    await jump('04:59:59')
    assert.equal(
      await page.locator('#rows tr').first().locator('td').nth(3).innerText(),
      frozenScore,
    )
    await jump('05:00:00')
    assert.equal(await jCell.locator('b').innerText(), '+')
    await jump('03:59:59')
    assert.ok(
      (await el('columns').locator('th').last().innerText()).startsWith('?'),
    )
    await jump('04:59:59')
    await click('locate')
    await click('openTeam')
    await problemButton('M').click()
    await el('customTime').locator('summary').click()
    await el('subTime').fill('04:28:00')
    await resultButton('AC').click()
    assert.ok((await value('history')).includes('04:28:00'))
    await page.getByRole('button', { name: '关闭', exact: true }).click()
    await click('locate')
    assert.equal(await page.locator('.own .solved').innerText(), '2')
    await jump('05:00:00')
    assert.equal(await el('columns').locator('th').last().innerText(), 'M')
    assert.equal(await el('play').isDisabled(), true)
    await page.locator('#archives summary').click()
    const dl = page.waitForEvent('download')
    await click('export')
    const download = await dl
    const content = await readFile(await download.path())
    assert.equal(JSON.parse(content).submissions.length, 3)
    await page.locator('#archives summary').click()
    await click('reset')
    assert.equal(await value('clock'), '00:00:00')
    for (let n = 0; n < 2; n++) {
      await el('file').setInputFiles({
        name: 'vp.json',
        mimeType: 'application/json',
        buffer: content,
      })
      await page.waitForFunction(
        () => document.querySelector('#clock').textContent === '05:00:00',
      )
    }
    await click('openTeam')
    assert.equal(await el('history').locator('li').count(), 3)
    await page.getByRole('button', { name: '关闭', exact: true }).click()
    for (const [id, teams] of [
      ['icpc2026nanchang', 417],
      ['icpc2026shanghai', 390],
    ]) {
      await el('contest').selectOption(id)
      await el('rangeText').filter({ hasText: `共 ${teams} 支` }).waitFor()
      assert.equal(await value('clock'), '00:00:00')
      assert.equal(await el('mode').inputValue(), 'icpc')
      assert.equal(await el('columns').locator('th').last().innerText(), 'M')
      await jump('04:00:00')
      assert.equal(await value('phase'), '封榜中')
      await jump('05:00:00')
      assert.equal(await value('phase'), '已结束')
    }
    await el('contest').selectOption('icpc2026shenyang')
    await page
      .waitForFunction(() =>
        document.querySelector('#rangeText').textContent.includes('416'),
      )
      .catch(async (error) => {
        console.error(
          await value('message'),
          await value('title'),
          await value('rangeText'),
        )
        throw error
      })
    assert.equal(await el('columns').locator('th').last().innerText(), 'M')
    assert.equal(await el('mode').inputValue(), 'icpc')
    await el('mode').selectOption('ccpc')
    assert.equal(await el('columns').locator('th').nth(5).innerText(), '?')
    await page.reload()
    await page.waitForFunction(() => !document.querySelector('#openTeam').disabled)
    assert.equal(await el('mode').inputValue(), 'ccpc')
    assert.equal(await el('columns').locator('th').nth(5).innerText(), '?')
    const contests = await page.evaluate(() =>
      performance.getEntriesByType('resource')
        .filter((entry) => entry.name.endsWith('.srk.json'))
        .map((entry) => entry.name.split('/').pop()),
    )
    assert.deepEqual(contests, ['icpc2026shenyang.srk.json'])
    assert.equal(await el('columns').locator('[title]').count(), 0)
    await el('seek').focus()
    await el('seek').press('End')
    assert.equal(await value('clock'), '05:00:00')
    await el('contest').selectOption('icpc2026preliminary-2')
    await page.waitForFunction(() =>
      document.querySelector('#rangeText').textContent.includes('2622'),
    )
    assert.equal(await value('clock'), '00:00:00')
    assert.equal(await value('freezeMark'), '04:00 封榜')
    await jump('04:00:00')
    for (const mode of ['icpc', 'ccpc', 'open']) {
      await el('mode').selectOption(mode)
      assert.equal(await value('phase'), mode === 'open' ? '已暂停' : '封榜中')
      assert.equal(await el('frozenBand').isVisible(), mode !== 'open')
    }
    assert.deepEqual(errors, [])
    console.log(
      `${width}px · 比赛切换、时钟、封榜、匿名列、本队、筛选、修改和删除、导入导出及恢复通过`,
    )
    await context.close()
  }
} finally {
  await browser.close()
}

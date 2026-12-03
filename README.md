# XCPC VP

在历届 ICPC / CCPC 的逐次提交回放中加入自己的队伍，按比赛时间录入判题结果，与原参赛队同榜排名。[在线使用](https://chzhc.cn/xcpc-vp/)

截至 2026 年 12 月 4 日，已收录 RankLand 官方 ICPC 和 CCPC 合集中在 2026 年开赛的 15 场非邀请赛（ICPC 8 场、CCPC 7 场），涵盖分站赛、网络预选赛、女生赛及两场上届总决赛。浏览器直接解析 RankLand 原始 SRK。

## 使用

1. 选比赛和赛制。ICPC 赛制从开场显示全部题号，CCPC 赛制按通过队数揭晓，两者均沿用原赛封榜设置。选「公开练习」后，从开场显示所有题号，每笔提交在其比赛时刻公开判定并更新排名。默认沿用原赛模式，比赛中可随时切换。
2. 从零开始计时，可以暂停、变速、拖动进度条或输入比赛时刻跳转。运行中的时钟在关闭页面期间继续走时，暂停状态会保留。
3. 点击「录入本队提交」。点选题号（匿名题手输题号），再点 AC、WA 或选择其他判定，即按当前时刻录入。首次提交会自动以「我的 VP 队伍」加入榜单。补录或预填时，先展开「指定比赛时刻」。倒带时仅计算当时已有的提交；在提交历史中可逐条修改题号、时刻和判定，也可删除记录。
4. 「存档」可以导出、导入和重置本场 VP。导出文件在导出时刻暂停，导入采用整场替换。每场比赛单独保存在浏览器本地。可用存档迁移设备，目前支持单队 VP，没有多人实时房间。

## 比赛规则

- 榜单按解题数降序、总罚时升序。正式队在官方序列中同分同名次，打星队参加总榜排序，名次栏标 ★。各题只取第一次 AC / FB，之前每次可罚错误增加 20 分钟；CE 等免罚结果由 SRK 配置决定。未过题显示最近判定和实际提交次数。
- 厦门站逐题保留 AC 秒数，累加后对总罚时向下取整到分钟排名。沈阳站逐题向下取整到分钟再累加。两种算法分别使用 SRK 的 timePrecision 与 rankingTimePrecision。
- 选择 CCPC 赛制后，优先读取本场 SRK 的 CCPC26 配置；缺少该配置的比赛借用厦门站配置，按本场参赛队伍重新计算门槛。三种模式的计分精度均取自本场 SRK。
- 厦门站按当前完整榜面统计通过队伍，含打星和已加入的 VP 队伍。通过队数达到绝对阈值或比例阈值即揭晓。原赛的门槛为 min(50, floor(326 × 0.2)) = 50。每队匿名列依次为已过题（按首次 AC）、已试未过题（按最后提交）、未提交题。筛选不影响揭晓和排名。[上游算法](https://github.com/algoux/standard-ranklist-utils/blob/6259c9819220e7f3441aff14b814b866a4d0bd5e/js/src/ccpc26.ts)
- ICPC 赛制和 CCPC 赛制的封榜区间取自本场 SRK。以厦门站为例，04:00:00 起 CCPC26 显示全部题号。历史队伍在封榜前尚未通过的题上有新提交时，格子显示 `?N`（待揭晓次数）和 `×T`（截至当前的总提交次数）。公开成绩沿用已知判定，本队继续看到自己的判定并计分。VP 到 05:00:00 自动揭榜；倒带会恢复对应时刻的公开信息。封榜时长为零的比赛全程正常计分，选用 CCPC 赛制时按阈值揭题，到结束全部揭晓。[ICPC 榜单数据规范](https://ccs-specs.icpc.io/2026-01/contest_api.html#scoreboard) · [RankLand 的 CCPC26 切换时机](https://github.com/algoux/rankland-web/blob/9dcc169285d562313374c3b83cb5a8d1b7421264/src/client/utils/ccpc26.util.ts)

## 运行与验证

需要 Node.js 22+ 和 Python 3。站点及计分测试无 npm 运行时依赖。

```sh
npm test
npm start
```

本地入口为 http://127.0.0.1:8080/ 。部署时只发布 public/。启动服务后，在另一终端运行浏览器测试：

```sh
npm ci
npx playwright-core install chromium
npm run test:browser
```

可用 CHROMIUM_PATH 指定已有 Chromium 可执行文件，用 BASE_URL 指定站点入口。测试在独立的浏览器上下文中执行。单元测试会对全部原件逐队、逐题核对首次通过、罚时、队伍顺序与正式名次，并验证厦门站封榜前的上游回放样点。

## 文件

| 路径                                                               | 用途                                           |
| ------------------------------------------------------------------ | ---------------------------------------------- |
| public/index.html、public/style.css                                | 桌面与手机榜单、比赛时钟、队伍面板             |
| public/js/contest-parser.js、contest-clock.js                      | SRK 解析、时间换算、时钟命令                   |
| public/js/scoreboard-engine.js、reveal-engine.js、freeze-engine.js | 独立计分、排名、匿名与封榜                     |
| public/js/submission-manager.js、persistence.js                    | 本队提交的增删改、导入验证与去重                 |
| public/js/scoreboard-view.js、app.js                               | 榜单矩阵、分页、交互与本地自动保存             |
| public/data/                                                       | 原始 SRK、比赛目录与数据许可               |
| scripts/fetch-data.mjs                                             | 从目录中的 RankLand 地址重新下载并核对 SHA-256 |
| tests/                                                             | 计分和存档回归、真实浏览器操作测试             |

## 数据来源

SRK 来自 algoUX RankLand，保留原始字节。比赛目录记录了下载地址及 SHA-256，运行 `npm run data` 可重新下载。数据使用 AGPL-3.0，完整许可位于 public/data/LICENSE。[厦门原榜](https://rl.algoux.cn/ranklist/ccpc2026xiamen) · [沈阳原榜](https://rl.algoux.cn/ranklist/icpc2026shenyang) · [上游数据使用说明](https://github.com/algoux/srk-collection#使用本数据)

界面的英文和数字使用 Maple Mono，中文使用霞鹜文楷。页面与内置比赛用字共用一个 WOFF2 字体文件，新比赛和自定义队名用到的其余字形按需加载。字体许可见 `public/fonts/`。更新比赛数据后，可运行 `python3 scripts/build-wenkai.py /path/to/LXGWWenKai-Regular.ttf` 重新分片（使用霞鹜文楷 1.530，需安装 fontTools 和 Brotli）。

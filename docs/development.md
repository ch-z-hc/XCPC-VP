# 本地运行与开发

## 运行与测试

需要 Node.js 22+ 和 Python 3。站点及计分测试无 npm 运行时依赖。

```sh
npm test
npm start
```

本地入口为 `http://127.0.0.1:8080/`。部署时只发布 `public/`。

启动服务后，在另一终端运行浏览器测试：

```sh
npm ci
npx playwright-core install chromium
npm run test:browser
```

可用 `CHROMIUM_PATH` 指定已有 Chromium 可执行文件，用 `BASE_URL` 指定站点入口。测试在独立的浏览器上下文中执行。单元测试会对全部原件逐队、逐题核对首次通过、罚时、队伍顺序与正式名次，并验证厦门站封榜前的上游回放样点。

## 目录结构

| 路径 | 用途 |
| --- | --- |
| `public/index.html`、`public/style.css`、`public/project-nav.css` | 桌面与手机榜单、顶栏导航、比赛时钟、提交录入与修改弹窗 |
| `public/js/contest-parser.js`、`contest-clock.js` | SRK 解析、时间换算、时钟命令 |
| `public/js/scoreboard-engine.js`、`reveal-engine.js`、`freeze-engine.js` | 独立计分、排名、匿名与封榜 |
| `public/js/submission-manager.js`、`persistence.js` | 本队提交的增删改、导入验证与去重 |
| `public/js/scoreboard-view.js`、`app.js` | 榜单矩阵、分页、交互与本地自动保存 |
| `public/data/` | 原始 SRK、比赛目录与数据许可 |
| `scripts/fetch-data.mjs` | 从目录中的 RankLand 地址重新下载并核对 SHA-256 |
| `tests/` | 计分和存档回归、真实浏览器操作测试 |

## 更新数据与字体

比赛目录记录了下载地址及 SHA-256，运行 `npm run data` 可重新下载原始 SRK 数据。

界面英文和数字使用 Maple Mono，中文使用霞鹜文楷，字体许可见 `public/fonts/`。界面与默认比赛共用一份 WOFF2 字体，其他内置比赛只补充缺少的字形，新比赛以及搜索或存档中的其余字形按需加载。更新比赛数据后，可运行以下命令重新分片（使用霞鹜文楷 1.530，需安装 fontTools 和 Brotli）：

```sh
python3 scripts/build-wenkai.py /path/to/LXGWWenKai-Regular.ttf
```

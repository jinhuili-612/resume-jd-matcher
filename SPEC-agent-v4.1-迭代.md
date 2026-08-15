# SPEC-agent v4.1 迭代增补

> 追加到 `SPEC-agent.md`(v4)之后,不改 v4 已锁的字段;本节新增/细化。
> 主题:把「面板 → 拿到 JD → 首页现有功能(分析/收藏/生成材料)→ 追踪」这条链彻底打通,并补一批交互改动。
> 更新日期:2026-08-15

---

## v4.1-1 个人源:读「已筛选」sheet,可切换

- 个人模式 `PersonalRadarSource` **默认读 Excel 的「已筛选」sheet**(用户手动精选的清单),常量化:`PERSONAL_SHEET_DEFAULT = "已筛选"`。
- 兜底顺序:`已筛选` → `岗位` → 空数组 + 友好提示(sheet 不存在不报崩)。
- `GET /api/jobs` 增加可选参数 `?sheet=<sheet名>`:传了就读该 sheet,不传读默认。
- 新增 `GET /api/jobs/sheets` → 返回当前 Excel 里可选的 sheet 名数组(供前端切换器用)。
- 产品模式 `ApiJobSource` 忽略 sheet 参数(它没有 sheet 概念)。

## v4.1-2 「拿到 JD」桥:resolve-jd(打通面板 → 首页功能)

面板岗位多数只有 标题/公司/链接、无 JD 正文。任何需要 JD 的操作(分析/收藏/生成材料)前,统一走「拿到 JD」:

- 新增 `POST /api/agent/resolve-jd` 入参 `{ jobUrl }` → `{ jdText, needManual }`。
  - 用现有 `server/browser.js`(首页「粘贴链接→无头浏览器抓正文」那套)抓 `jobUrl` 正文。
  - 抓到 → `{ jdText: "正文", needManual: false }`。
  - 抓不到 / jobUrl 为空 / 属搜索页 → `{ jdText: null, needManual: true }`(前端据此弹手动粘贴框)。
- **前端共享逻辑 `ensureJdText(job)`**(所有需要 JD 的入口都先调它):
  1. `job.jdText` 已有 → 直接用;
  2. 有真实详情链接(`jobUrl` 且 `!isSearchPage`)→ 调 resolve-jd;抓到用之,`needManual` 则弹粘贴框;
  3. 否则 → 直接弹粘贴框让用户贴 JD。
- 拿到 jdText 后交给对应的**首页现有功能**,不重写:
  - 「分析/查看」→ 送进现有匹配分析(总分/四模块/改写建议/学习助手);
  - 「收藏」→ 存收藏夹(见 v4.1-3);
  - 「生成申请材料」→ `POST /api/agent/tailor`。
- 铁律:抓不到一律回退手动粘贴,绝不绕过登录/验证码/反爬。抓取有几秒延迟,仅在用户点击该操作时触发、给加载态。

## v4.1-3 收藏含 JD 详情 + jobKey

- 收藏记录新增字段:`jdText`(收藏时通过 ensureJdText 拿到并存)、`jobKey`(按 §2.2 归一化)。
- 从面板收藏时:先 ensureJdText → 连 jdText 一起存;以后该岗生成材料/分析走 `ensureJdText` 第 1 步秒命中,不再重抓。
- 兼容旧收藏(无 jdText 字段):读到缺字段时按空处理,操作时再 ensureJdText 补。

## v4.1-4 待投视图:筛选 + 搜索 + 表头不换行

- 新增筛选:**爬取日期**(用 `firstSeenDate`,做成日期下拉或选择器)。
- 新增搜索框:按 **公司名** 或 **职位关键词** 子串过滤(前端即时过滤,对两种源通用)。
- 保留已有筛选:方向 / 外资(foreignTag)/ 城市。
- 新增 sheet 切换器(个人模式):列出 `GET /api/jobs/sheets`,切换即以 `?sheet=` 重拉。
- 表头文字**不换行**(`white-space: nowrap`)。
- 说明:个人模式面板数据来自「已筛选」sheet(已是精选),这些筛选/搜索是锦上添花;产品模式源为全抓,筛选/搜索是必需。

## v4.1-5 进行中看板:任意状态可删除(移出追踪)

- 新增 `DELETE /api/status/:jobKey` → 删除该 JobStatus 记录,返回 `{ ok: true }`(找不到也返回 ok)。
- 语义:**仅移出追踪**——删掉状态记录后,该岗回落为「待投/未处理」,岗位本身仍在待投列表(不是永久隐藏)。
- 前端:进行中看板每张卡在**任何 stage** 都有「移出追踪」按钮,二次确认后调 DELETE,卡片消失。

## v4.1-6 助手浮窗:最小化图标「_」

- 助手浮窗收起时,缩为右下角一个**最小化条/图标「_」**(类窗口最小化),点它再展开;不再还原成大框/圆球。
- 纯前端;保留现有对话内容与历史(收起不清空)。

---

## Codex 任务(一次一个,带验收,做完单独 commit)

### 任务 v41-1:个人源 sheet 切换 + resolve-jd 桥(后端)
- 改 `server/jobsource/personalRadar.js`:默认读「已筛选」sheet(`PERSONAL_SHEET_DEFAULT="已筛选"`),兜底 已筛选→岗位→空;支持按传入 sheet 名读。
- 改 `server/routes/jobs.js`:`GET /api/jobs` 支持 `?sheet=`;新增 `GET /api/jobs/sheets` 返回 sheet 名数组。
- 建 `server/routes/agentResolve.js`(或并入 agent 路由):`POST /api/agent/resolve-jd` `{ jobUrl }` → `{ jdText, needManual }`,复用 `server/browser.js` 抓正文;抓不到/搜索页/空链接 → `needManual:true`。
- **验收**:`GET /api/jobs/sheets` 列出含「已筛选」的 sheet;`?sheet=岗位` 能切换;`resolve-jd` 传一个真实详情链接返回 jdText,传空/假链接返回 needManual:true。

### 任务 v41-2:收藏含 jdText + jobKey + status DELETE(后端)
- 改收藏后端:收藏记录加 `jdText`、`jobKey` 字段(走 repo 收口层);兼容旧记录缺字段。
- 改 `server/routes/status.js`:新增 `DELETE /api/status/:jobKey` → 删记录返回 `{ ok:true }`(走 repo)。
- **验收**:新收藏能存住 jdText/jobKey,重启后仍在;`DELETE /api/status/:jobKey` 后 `GET /api/status` 里该条消失;旧收藏读取不报错。

### 任务 v41-3:面板前端——ensureJdText 桥 + 三入口 + 待投筛选/搜索/切换/表头(前端)
- 实现前端共享 `ensureJdText(job)`:jdText 已有→用;有真实链接→调 resolve-jd(加载态),needManual 或抓不到→弹手动粘贴框;拿到后分别交给 分析/收藏/生成材料。
- 待投每行操作:「分析/查看」(→首页匹配分析)、「收藏」(→存含 jdText)、「生成申请材料」(→tailor),三者都先过 ensureJdText。
- 待投视图:加 爬取日期筛选(firstSeenDate)、公司名/职位关键词搜索框、sheet 切换器(读 /api/jobs/sheets);保留 方向/外资/城市 筛选;表头 `white-space:nowrap`。
- **验收**:面板选一个有链接的岗→点生成材料→自动抓到 JD→出定制材料;选一个无链接/搜索页的岗→弹粘贴框→贴 JD→同样能生成;收藏后该岗再操作走秒开(不再抓);日期/公司/关键词筛选生效;表头不换行;切 sheet 列表随之变。

### 任务 v41-4:进行中看板「移出追踪」+ 助手浮窗最小化「_」(前端)
- 进行中看板每卡任意 stage 加「移出追踪」按钮,二次确认→`DELETE /api/status/:jobKey`→卡片消失(岗位回落待投)。
- 助手浮窗收起改为右下角最小化条/图标「_」,点击展开;收起不清空对话与历史。
- **验收**:任一 stage 的卡都能移出追踪、删后待投里还在;助手浮窗能最小化成「_」再展开、内容不丢。

---

## 顺序与提醒
- 建议顺序:v41-1 → v41-2(后端先)→ v41-3 → v41-4(前端)。
- 改 `server/` 必 kill 端口重启(`lsof -ti:3000 | xargs kill -9` 再启);改 `public/` 刷新浏览器。
- 每任务单独 commit、单独验收。字段名不许改,以 v4 §2 为准。

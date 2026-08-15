# SPEC-agent v4.2 迭代增补 — 面板中枢化 + JobRecord

> 追加到 SPEC-agent.md 之后。本节**升级** v4.1,把「收藏夹 / 匹配历史 / 追踪」合并进一个岗位面板中枢,底层用统一的 `JobRecord`。
> **supersede**:v4 §2.5 `JobStatus` 被 `JobRecord` 取代(含迁移);独立「收藏夹」入口取消,并入面板。
> 更新日期:2026-08-15

---

## v4.2-1 统一数据模型:JobRecord(取代 JobStatus)

一个岗位一条记录,按 `jobKey` 唯一。收藏、匹配历史、追踪都挂在它上面(不再各存一套)。独立存储 `server/data/jobrecords.json`(个人数据,gitignore),读写走 repo 收口层。

```json
{
  "userId": "所属用户(个人模式恒为 local)",
  "jobKey": "岗位身份键(§2.2 归一化,唯一)",
  "name": "岗位名称(默认自动生成,可编辑)",
  "title": "职位标题", "company": "公司", "location": "城市/地点",
  "jobUrl": "详情链接(可空)", "isSearchPage": false,
  "jdText": "岗位正文(分析/收藏时存下,可空)",
  "matchScore": 0,            // 最近一次匹配总分 0-100,可空
  "matchDetail": {},          // 可选:四模块分等,可空
  "analyzedAt": "ISO",        // 测过匹配度的时间,可空(非空=进匹配历史)
  "favorited": false,
  "favoritedAt": "ISO 或 null",
  "stage": "待投|已投|笔试OA|一面|二面|终面|Offer|已拒|已结束",  // 默认 待投
  "history": [{ "stage": "已投", "at": "ISO", "note": "" }],
  "draftId": "关联申请草稿 id(可空)",
  "note": "备注(可空)",
  "createdAt": "ISO", "updatedAt": "ISO"
}
```

- **name 默认生成**:优先 `公司 - 职位`;无公司则 `职位`;两者都无(首页手动粘 JD 的情况)则 `未命名岗位 · {日期时间}`。用户可编辑。
- **迁移**:启动时若存在旧 `status.json`,把每条按 jobKey 并入 jobrecords(带 stage/history/draftId/note),迁移一次即可;缺的新字段给默认值。

## v4.2-2 面板中枢:四个并列板块(取消独立收藏夹入口)

顶部导航去掉独立「收藏夹」,岗位面板成为唯一中枢,内部四个并列板块(tab 或分区),都是 `JobRecord` / 岗位源的**筛选视图**,同一岗可同时出现在多个板块:

- **待投**:来自岗位源(个人=「已筛选」sheet,产品=API)。与 JobRecord 按 jobKey 左连接,显示是否已收藏/已分析/追踪中的角标。
- **匹配历史**:`analyzedAt` 非空的 JobRecord。显示 **名称(可编辑)/ 匹配分 / 分析时间**,可按分数或时间排序。每条可 收藏 / 生成材料 / 标已投。
- **收藏**:`favorited==true` 的 JobRecord。收藏动作在面板内完成。
- **进行中**:`stage` 为 已投及之后 的 JobRecord,按 stage 看板;可推进阶段、可「移出追踪」(= stage 退回 待投,记录保留)。

## v4.2-3 触发规则(各板块怎么被填充)

- **测匹配度 → 自动进匹配历史**:任何一次匹配分析(**面板里的岗 和 首页手动粘 JD 的岗都算**)完成后,upsert 一条 JobRecord:写 `matchScore`(+可选 matchDetail)、`analyzedAt=now`、`jdText`、title/company、`name`(缺则生成默认)。首页粘 JD 的岗也因此出现在匹配历史。
- **收藏**:置 `favorited=true`、`favoritedAt=now`,并确保 `jdText` 已存(走 ensureJdText)。取消收藏则置 false。
- **标已投 / 推进阶段**:改 `stage` 并往 `history` 追加 `{stage, at, note}`。
- **移出追踪**:`stage` 退回 `待投`(不删记录)。

## v4.2-4 生成材料 / 收藏 / 分析都先过 ensureJdText(修复当前"无法生成")

面板中任何需要 JD 的操作前,统一走前端共享 `ensureJdText(job)`(桥,后端 `POST /api/agent/resolve-jd` 已就绪):
1. 记录已有 `jdText` → 直接用;
2. 有真实详情链接(`jobUrl` 且 `!isSearchPage`)→ 调 resolve-jd 自动抓(加载态);抓到用之,`needManual`/抓不到 → 弹**手动粘贴框**;
3. 否则 → 直接弹粘贴框。
拿到 jdText 后交给对应功能:分析(→匹配分析并写 JobRecord)/ 收藏 / 生成材料(→ `POST /api/agent/tailor`)。
> 当前"该岗位暂无 JD 正文,无法生成"就是这一步前端还没接;接上即修复。

## v4.2-5 待投视图交互(沿用 v4.1-4)
- 筛选:爬取日期(firstSeenDate)、方向、外资(foreignTag)、城市;搜索框按 公司名 / 职位关键词 子串过滤;个人模式 sheet 切换器(`GET /api/jobs/sheets`)。
- 表头 `white-space:nowrap` 不换行。

## v4.2-6 助手浮窗最小化「_」(沿用 v4.1-6)
- 浮窗收起为右下角最小化条/图标「_」,点击展开,收起不清空对话与历史。

---

## 接口增改
- 新增 `GET /api/records` → 当前用户 JobRecord[](前端按板块筛选;可选 `?board=匹配历史|收藏|进行中` 便捷过滤)。
- 新增 `POST /api/records/:jobKey`(upsert)与 `PATCH /api/records/:jobKey`(改 name / favorited / stage / matchScore 等;改 stage 追加 history)。
- `DELETE /api/records/:jobKey` → 彻底删记录(可选,谨慎;日常用"移出追踪/取消收藏"而非删)。
- **废弃** `GET/PUT/DELETE /api/status*`:迁移到 `/api/records`;保留一次性 status.json→jobrecords.json 迁移。
- `GET /api/jobs`、`/api/jobs/sheets`、`POST /api/agent/resolve-jd`、`/api/agent/tailor`、`/api/drafts`、`/api/export` 不变。

---

## Codex 任务(一次一个,带验收,单独 commit)

### 任务 v42-1:前端接 ensureJdText,修复面板生成材料(先做,解当前痛点)
- 前端实现 `ensureJdText(job)`(逻辑见 v4.2-4),接到面板「生成申请材料」按钮:有正文用之;有真实链接→调 `POST /api/agent/resolve-jd` 抓(加载态);`needManual`/抓不到→弹手动粘贴框让用户贴 JD;拿到后调 `POST /api/agent/tailor` 出定制材料。
- **验收**:面板选一个**有详情链接**的待投岗→生成材料→自动抓到 JD→出定制简历+求职信;选一个**无链接/搜索页**的岗→弹粘贴框→贴 JD→同样能生成。不再直接报"无法生成"。做完单独 commit。

### 任务 v42-2:JobRecord 后端(统一记录 + 迁移 + 触发钩子)
- 建 `server/data/jobrecords.json`(初始 `[]`,gitignore),读写走 repo 收口层。
- 实现 `GET /api/records`、`POST /api/records/:jobKey`(upsert)、`PATCH /api/records/:jobKey`(改 name/favorited/stage/matchScore;改 stage 追加 history)、`DELETE /api/records/:jobKey`。
- 迁移:启动时把旧 `status.json` 每条并入 jobrecords(按 jobKey,带 stage/history/draftId/note),缺字段给默认。
- 钩子:①匹配分析完成后 upsert 记录(写 matchScore/analyzedAt/jdText/title/company/默认 name);②收藏动作置 favorited/favoritedAt 并确保 jdText。name 默认按 v4.2-1 生成。
- **验收**:测一次匹配度后 `GET /api/records` 出现该岗且 `analyzedAt`/`matchScore` 有值;收藏后 `favorited=true`;PATCH 改 stage 后 history 增记录;旧 status.json 数据迁移进来;重启后都在;jobrecords.json 未进 git。做完单独 commit。

### 任务 v42-3:面板中枢前端(四板块 + 去掉独立收藏夹 + 名称/分数 + 筛选 + 移出追踪 + 浮窗最小化)
- 顶部导航去掉独立「收藏夹」;岗位面板内做 待投 / 匹配历史 / 收藏 / 进行中 四板块(视图筛选见 v4.2-2)。
- 匹配历史:显示 名称(可编辑,PATCH name)/ 匹配分 / 分析时间,可按分数或时间排序;每条可 收藏 / 生成材料 / 标已投。
- 收藏板块:列 favorited 记录,可取消收藏、生成材料、标已投。
- 进行中:stage 看板,推进阶段;任意 stage 可「移出追踪」(PATCH stage=待投)。
- 待投:筛选(日期/方向/外资/城市)+ 公司名/关键词搜索 + sheet 切换 + 表头不换行(v4.2-5)。
- 助手浮窗最小化「_」(v4.2-6)。
- 全程 ensureJdText 桥 + 加载态 + 失败中文兜底。
- **验收**:首页粘 JD 测匹配度 → 该岗出现在「匹配历史」(名称可改、有分数时间);在面板收藏 → 进「收藏」板块;标已投 → 进「进行中」;移出追踪 → 回待投;独立收藏夹入口已消失;刷新后状态都在。做完单独 commit。

---

## 顺序与提醒
- 顺序:v42-1(先修痛点)→ v42-2(后端记录)→ v42-3(前端中枢)。
- 改 server/ 必 `lsof -ti:3000 | xargs kill -9` 再启;改 public/ 刷新浏览器。
- 字段名以本节为准;JobRecord 取代 JobStatus。每任务单独 commit、单独验收。

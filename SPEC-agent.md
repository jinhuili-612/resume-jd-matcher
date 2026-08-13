# SPEC-agent v4 — 求职 Agent(面向产品化,人工把关)

> 单一事实来源。延续纪律:Codex 施工前读本文件;改需求先改 SPEC 再开任务。
> v4 相对 v3 的变化:确定**要做成给别人用的产品**。据此重构为「岗位源接口 + 定制副本 + 追踪看板」,主流程改为「关键词推岗 → 定制简历副本 → 人工 check → 辅助填表停在提交前 → 追踪」。
> 关键决策:**投递永远由用户本人点提交;产品版岗位来自合规 API,不抓登录站;雷达 Excel 退回个人模式专用。**
> 更新日期:2026-08-13

---

## 0. 目标与铁律(不许违反)

**目标**:把「找岗 → 定制材料 → 辅助投递 → 追踪」串成一个求职 agent,自动化待在低风险环节(采集、排序、起草、填表),不可逆动作全留在用户手上。既能自己用,也能给别人用。

**铁律(human-in-the-loop + 合规 + 多用户安全):**
1. **绝不自动提交**任何申请、绝不代发消息、绝不代付款。所有不可逆动作停在用户手上。「一键投递」= 一键把材料**填进表单、停在提交前**,由用户本人点提交。
2. **绝不绕过登录、验证码、反爬。** 抓不到就让用户手动粘贴。产品版**不替用户操作其登录站账号**。
3. **改写简历只基于简历已有的真实事实**做重组、强调、措辞优化;**严禁编造**不存在的经历、技能、数字、证书。
4. **默认简历是用户的事实源,永不被就地改写。** 定制永远生成**副本**,默认那份保持不动。
5. 生成内容都可编辑,用户是最终决定者。
6. **(产品新增)数据隔离**:多用户下每条数据归属明确的用户,任何查询按用户隔离,绝不跨用户泄露。
7. **(产品新增)最小数据**:只存必要的个人数据;支持用户导出与删除自己的全部数据(EU/GDPR)。

---

## 1. 架构主线:岗位源接口(核心解耦)

产品化的关键是把「岗位从哪来」抽象成一个接口,上层(推送 / 面板 / 定制 / 追踪)对数据源无感知。

```
JobSource(接口)
 ├─ PersonalRadarSource  个人模式:读雷达累积 Excel(仅 Hazel 自己用,复用现有 daily-job-radar 产物)
 └─ ApiJobSource         产品模式:按关键词从合规 API 拉岗(Remotive / Adzuna 等)
        ↓ 都产出统一的 JobItem[]
  上层共用:每日推送 · 岗位面板 · 定制材料 · 追踪 pipeline
```

**接口约定**:`JobSource.fetch({ keywords, location, sinceDate }) → JobItem[]`。
- 两种实现产出**同构的 `JobItem`**(见 2.1),上层只认 `JobItem`,不认 Excel 也不认某家 API。
- 换源 = 换实现,不动上层。个人雷达流与产品流因此不分叉两套代码。

**为什么砍掉「Excel 联动」进产品**:雷达 Excel 靠 Hazel 本人登录的 Chrome 抓登录站(LinkedIn/智联),账号与登录态无法共享,替他人抓站有 ToS/封号/反爬风险。故 Excel 仅作 `PersonalRadarSource` 的输入;产品版岗位一律走 `ApiJobSource`。Excel 对用户只提供**只读导出**,不做「下载改回传」同步。

---

## 2. 数据契约(字段名不许改)

### 2.1 JobItem(岗位统一结构,两种源都产出这个)
```json
{
  "jobKey": "岗位身份键(归一化,见 2.2)——去重与状态挂载全靠它",
  "title": "职位标题",
  "company": "公司名",
  "location": "城市/地点",
  "jobUrl": "岗位详情页链接(可空;搜索页兜底则标 isSearchPage)",
  "isSearchPage": false,
  "jdText": "岗位描述正文(可空——列表阶段常无,详情/打分时再补抓)",
  "source": "来源标识(radar / remotive / adzuna ...)",
  "direction": "方向(数据分析 / AI应用 / 运营 ... 可空)",
  "foreignTag": "外资标记(外资(欧美)/外资(非欧美)/国内/未知,可空)",
  "firstSeenDate": "首次出现日期 ISO",
  "rawExtra": {}
}
```

### 2.2 jobKey(岗位身份键,去重与状态挂载的唯一依据)
- 口径:**同 (职位 + 公司) 视为同一岗位**,复用雷达 `dedup_normalize.py` 的归一化:去全/半角括号及其内容 → 中文公司名删其中英文字母数字 → 删空格与 `- · . / & , 、|` → 转小写。纯英文公司名只去括号/空格并小写。
- `jobKey = normalize(title) + "␟" + normalize(company)`。
- 状态记录、定制草稿、去重全部以 `jobKey` 关联;数据源怎么重排/重刷都对得上。

### 2.3 TailorResult(定制材料,POST /api/agent/tailor 返回)
```json
{
  "tailoredResume": "基于默认简历、针对该岗重组/强调后的副本全文(默认简历不动)",
  "coverLetter": "针对该岗的求职信(语言随 JD:JD 英文则英文,否则中文)",
  "changeNotes": ["为贴合该 JD 做了哪些调整的中文说明"]
}
```

### 2.4 ApplicationDraft(申请草稿,挂在某岗位上)
```json
{
  "id": "唯一ID",
  "userId": "所属用户(个人模式恒为本机用户)",
  "jobKey": "关联的岗位身份键",
  "createdAt": "ISO", "updatedAt": "ISO",
  "jobTitle": "岗位标题", "jobUrl": "岗位链接(可空)", "jdText": "岗位描述",
  "baseResumeId": "所基于的默认简历 id(可空)",
  "tailoredResume": "定制副本全文(可编辑)",
  "coverLetter": "求职信全文(可编辑)"
}
```

### 2.5 JobStatus(追踪状态,人写;与岗位流分家)
```json
{
  "userId": "所属用户",
  "jobKey": "岗位身份键",
  "stage": "待投 | 已投 | 笔试OA | 一面 | 二面 | 终面 | Offer | 已拒 | 已结束",
  "history": [{ "stage": "已投", "at": "ISO", "note": "可空" }],
  "draftId": "关联的申请草稿 id(可空)",
  "note": "备注(可空)",
  "updatedAt": "ISO"
}
```
**关键设计**:`JobStatus` 存在**独立存储**(不写进岗位源/Excel),只对「用户动过手的岗」建记录——默认所有岗都是「待投/未处理」,点了「感兴趣/已投」才落一条。面板 = `JobItem`(源) 左连接 `JobStatus`(状态)。数据源每日重刷都不动用户进度。

### 2.6 接口(P0 单用户先落地,userId 留字段但恒为本机用户)
- `GET  /api/jobs?keywords=&location=&since=` → `JobItem[]`(经当前 JobSource 拉取 + 去重)。
- `POST /api/agent/tailor` 入参 `{ jdText, resumeText }` → `TailorResult`。
- `GET/POST/PATCH/DELETE /api/drafts` → `ApplicationDraft` 增删改查。
- `GET  /api/status` → `JobStatus[]`;`PUT /api/status/:jobKey` → 建/改状态(改 stage 时追加 history)。
- `GET  /api/export` → 只读导出(当前用户的岗位 + 状态,Excel/CSV)。
- 存储 P0 用 `server/data/*.json`(个人数据,gitignore);P1 迁数据库。

---

## 3. 产品主流程(用户视角)

1. **设定**:用户填「求职关键词 + 地点 + 默认简历」。
2. **每日推岗**:按关键词从 `ApiJobSource` 拉当日新岗(合规 API),去重后推「仅当天」摘要;面板里累积去重、可回看全部。
3. **定制**:看中的岗 → 一键 `tailor` → 基于默认简历出**定制副本 + 求职信**(默认简历不动),可编辑,存为挂在该 `jobKey` 的草稿。
4. **check + 辅助填表**:用户审核/编辑 → 一键把材料填进申请表单字段 → **停在提交前** → 用户本人点提交。遇登录/验证码/反爬交回用户手动。
5. **追踪**:岗位进 pipeline,用户手动推进阶段(待投→已投→几面→拒/Offer),每次留日期。

**面板两视图(应对量差):**
- **待投(量大)**:可筛表格,按 方向 / 外资欧美 / 城市 / 匹配分 筛选排序。
- **进行中(量小)**:已投及之后的岗用看板,按 stage 分列,可推进。

**匹配分(可选、非主过滤)**:关键词是主过滤;匹配分只作候选清单上的**轻量重排**(复用现有分析引擎:temperature=0 + 四模块加权 rubric + 预填 + 重试,保证稳定,不像随手判断那样飘)。打分需 `jdText`,列表阶段无正文时按需补抓再打分。

---

## 4. 分期(别一次全建)

- **P0(先做,单用户但可扩)**:落 `JobSource` 接口 + `PersonalRadarSource`(读雷达 Excel)/ 或先 `ApiJobSource` 试一家 API;落 `jobKey` 去重、`JobStatus` 独立存储、面板两视图、`tailor` 定制副本、草稿挂 `jobKey`、只读导出。所有数据访问收口到一层(见 §5),`userId` 留字段恒为本机用户。**Hazel 自己先用起来。**
- **P1(第二个人能用)**:最小鉴权(登录)+ 数据库替 JSON + 每条数据按 `userId` 隔离 + 用户可导出/删除自己数据。
- **P2(真正对外)**:`ApiJobSource` 合规 API 化 + 每用户 LLM 成本归属/限流 + GDPR 合规(保留期、同意、明文加密)+ Phase C 辅助填表打磨。

---

## 5. 产品化预留(现在只约束「别焊死」,勿提前实现)

现在几乎免费、以后回填很贵的两条,P0 就做:
1. **数据访问收口**:所有 `resumes/favorites/drafts/status` 读写走一层 repository 函数,不散在各处 `fs.readFile`。以后加 `userId` 维度或换数据库,改一处而非几十处。
2. **岗位源抽象成接口**:上层只依赖 `JobSource.fetch(...) → JobItem[]`,不写死 Excel 格式或某家 API。

以下明确**推迟**,但心里有数、别偷偷焊死:多租户隔离、鉴权、数据库、LLM 成本归属、GDPR。Excel 对用户永远只读导出,不做回传同步。

---

## 6. P0 给 Codex 的分任务(一次一个,带验收,做完单独 commit)

### 任务 p0-1:JobSource 接口 + 个人雷达源 + /api/jobs
- 建 `server/jobsource/index.js` 定义 `JobSource.fetch({keywords,location,sinceDate})→JobItem[]`。
- 建 `server/jobsource/personalRadar.js`:读雷达累积 Excel(用 openpyxl 逻辑对应的 Node 侧 xlsx 读),映射成 `JobItem`,算 `jobKey`(复用 2.2 归一化),按 `jobKey` 去重。
- 建 `server/routes/jobs.js` 实现 `GET /api/jobs`,挂 /api。
- **验收**:`GET /api/jobs` 返回去重后的 `JobItem[]`;同 (职位+公司) 只剩一条;`jobKey` 与雷达归一化口径一致。

### 任务 p0-2:定制材料 tailor(副本,不动默认简历)
- 建 `server/agent.js`:`tailor({jdText,resumeText})→TailorResult`,复用 `server/claude.js`(预填 `{`、temperature=0、健壮解析、重试);prompt 硬约束:只基于简历真实事实重组/强调,**严禁编造**;产出定制**副本**(默认简历不动);coverLetter 语言随 JD。
- 建 `server/routes/agent.js` 实现 `POST /api/agent/tailor`,挂 /api。空入参 400。
- **验收**:返回严格符合 2.3;`tailoredResume` 事实可在原简历找到、无编造;默认简历文件未被改动;JD 英文→coverLetter 英文。

### 任务 p0-3:草稿 + 状态存储(挂 jobKey)
- 建 `server/routes/drafts.js`:GET/POST/PATCH/DELETE `/api/drafts`,草稿带 `jobKey`。
- 建 `server/routes/status.js`:`GET /api/status`、`PUT /api/status/:jobKey`(改 stage 追加 history)。
- 存 `server/data/drafts.json` / `server/data/status.json`(初始 `[]`,gitignore);所有读写走 `server/data/repo.js`(收口层,§5-1)。
- **验收**:能建/改草稿与状态,重启后仍在;状态独立于岗位源(重拉 /api/jobs 不影响 status);`git status` 看不到这些 json。

### 任务 p0-4:前端面板两视图 + 定制入口 + 导出
- 顶部加「岗位面板」入口(与「我的简历」「收藏夹」并排)。
- **待投视图**:可筛表格(方向/外资/城市/匹配分),行内可「感兴趣/标已投」「生成申请材料」。
- **进行中视图**:已投及之后按 stage 看板,可推进阶段。
- **生成申请材料**:调 `tailor`,展示可编辑的 定制副本/求职信/changeNotes,「另存为草稿」挂当前 `jobKey`。
- **只读导出**按钮:`GET /api/export`。
- 加载态 + 失败中文兜底提示。
- **验收**:从面板选岗 → 生成材料 → 存草稿 → 标已投 → 该岗出现在「进行中」看板;导出得到含岗位+状态的文件;刷新后状态仍在。

### 任务 p0-5(收口层,建议随 p0-3 一起)
- 建 `server/data/repo.js`:封装 resumes/favorites/drafts/status 的读写,预留 `userId` 参数(P0 恒为本机用户)。其它路由只调 repo,不直接 `fs`。
- **验收**:全部数据读写经 repo;搜索代码里业务路由无直接 `fs.readFile('...json')`。

---

## 7. 运行 & 纪律提醒

- 改 `server/` → 关掉 start.command 窗口重开(Node 不热更新);改 `public/` 刷新浏览器。
- 每任务单独 commit、单独验收。
- `drafts.json / status.json / resumes.json / favorites.json / chats.json` 及雷达 Excel 均属个人数据,保持 gitignore,勿进仓库。
- 改需求先改本 SPEC,再拆 Codex 任务。
- Phase C(辅助填表停在提交前)细节 P2 再单独拆,现在不做。

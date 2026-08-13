# SPEC-v2.md — 后端地基 + 粘贴链接分析 + 收藏夹

> 这是 v2 阶段的**单一事实来源**。延续 SPEC.md 的纪律:Codex 每次施工前读这份,一切以它为准,不许自己发明字段名/文件名/函数名。需求变更先改 SPEC,再开新任务。
> 本文件只覆盖 **第 0 期(后端地基)** 和 **第 1 期(粘贴链接 + 收藏夹)**。第 2 期(合规 API 拉岗 + 每日定时)、第 3 期(邮件解析)以后另写。

---

## 0. 前置条件(你本机要先满足)

- 你的 Mac 需要装 **Node.js(LTS 版)**。先在终端跑 `node --version`:
  - 有版本号(≥18)→ 跳过。
  - 报 command not found → 去 nodejs.org 下 LTS 安装包装一下,再继续。
- Claude API key 从前端 `config.js` **迁移到后端 `.env`**(见第 3 节),前端不再持有 key。

---

## 1. 为什么要后端(背景,勿跳过)

三个目标功能都碰不了纯前端:
- **粘贴链接抓取**:浏览器跨站抓页面被 CORS 拦,必须后端代抓。
- **收藏夹跨天存储**:需要服务器端存储。
- **(后续)每日定时 + 邮件解析**:需要常驻后端。

同时,把 Claude 调用挪到后端,**API key 存服务器端、不再暴露在前端**,顺带解决了原来的安全隐患。

---

## 2. 技术选型(不许改)

- 后端:**Node.js + Express**。
- 前端:沿用现有单页(HTML + Tailwind CDN + 原生 JS + pdf.js/mammoth.js),移动到 `public/` 由后端托管。文件解析仍在前端本地做(只往输入框填文本)。
- 存储:**本地 JSON 文件**(`server/data/favorites.json`),先不上数据库。
- HTTP 请求(调 Claude):Node 内置 `fetch`;需渲染 JavaScript 的岗位页抓取:Playwright Chromium。
- 页面正文提取:`cheerio`(或 `@mozilla/readability` + `jsdom`),取标题和主要文本。
- 配置:`.env` 存 `CLAUDE_API_KEY`(gitignore),`.env.example` 作模板提交。
- 不引入前端框架、不引入打包工具。

---

## 3. 文件结构(目标形态)

```
resume-jd-matcher/
├── server/
│   ├── index.js              # Express 入口:托管 public/、挂载 /api 路由
│   ├── claude.js             # 封装调用 Claude 的函数(含预填、重试、temperature=0)
│   ├── routes/
│   │   ├── analyze.js        # POST /api/analyze
│   │   ├── chat.js           # POST /api/chat，学习助手自由问答
│   │   ├── chats.js          # GET/POST/DELETE /api/chats，对话持久化
│   │   ├── resumes.js        # GET/POST/PATCH/DELETE /api/resumes，多份简历管理
│   │   ├── fetchJob.js       # POST /api/fetch-job
│   │   └── favorites.js      # GET/POST/PATCH/DELETE /api/favorites
│   └── data/
│       └── favorites.json    # 收藏存储(初始为 [])
│       └── chats.json        # 学习助手对话存储(初始为 [])
│       └── resumes.json      # 多份简历档案(初始为 [])
├── public/
│   └── index.html            # 原前端,移入此处,去掉前端 key
├── .env                      # CLAUDE_API_KEY=...(gitignore,勿提交)
├── .env.example              # CLAUDE_API_KEY=your_key_here(提交)
├── package.json
├── start.command             # 更新为启动 node 服务器
└── SPEC-v2.md
```

启动方式从 `python3 -m http.server` 改为 **`node server/index.js`**(默认端口 3000),浏览器开 `http://localhost:3000`。

---

## 4. 数据契约(不许改字段名)

### 4.1 AnalysisResult
`matchScore` / `missingKeywords` / `learningPaths[{skill,path}]` / `suggestions[{original,improved,reason}]` / `summary` / `modules[{name,weight,score,comment}]`。

```json
{
  "matchScore": 72,
  "missingKeywords": ["Kubernetes"],
  "learningPaths": [
    {
      "skill": "Kubernetes",
      "path": "先理解容器编排、Pod、Deployment 和 Service 的关系。可用一个本地小项目练习部署应用，再观察扩缩容与日志。"
    }
  ],
  "suggestions": [{ "original": "...", "improved": "...", "reason": "..." }],
  "summary": "核心工程能力匹配，容器编排经验仍需补强。",
  "modules": [{ "name": "技能匹配", "weight": 40, "score": 72, "comment": "..." }]
}
```

### 4.2 FetchJobResult(POST /api/fetch-job 返回)
```json
{ "title": "岗位标题(可空字符串)", "text": "提取出的岗位正文纯文本", "url": "原始链接" }
```

### 4.3 Favorite(收藏项)
```json
{
  "id": "字符串唯一ID(时间戳或uuid)",
  "createdAt": "ISO 时间字符串",
  "jobTitle": "岗位标题",
  "jobUrl": "岗位链接(手动贴或空)",
  "jdText": "当时的 JD 文本",
  "matchScore": 72,
  "summary": "一句话总评",
  "analysis": { "……完整的 AnalysisResult 对象……" }
}
```

### 4.4 接口约定
- `POST /api/analyze` 入参 `{ jdText, resumeText }`,返回 **AnalysisResult**。
- `POST /api/chat` 入参 `{ messages }`，其中 `messages` 是按顺序排列的 `{ role: "user" | "assistant", content: "非空文本" }` 对话历史，且最后一项必须为 user；调用 Claude 自由问答并返回 `{ "reply": "文本回复" }`。服务端复用 `server/claude.js` 的 API key 和 Messages API 请求方式，不要求 JSON 回复。
- `GET /api/chats` 返回 `Chat[]`，按 `updatedAt` 倒序。
- `POST /api/chats` 入参 `{ id?, skill, messages }`；不含有效 `id` 时新建，含已有 `id` 时更新该对话，返回保存后的 `Chat`。
- `DELETE /api/chats/:id` 删除一条对话，返回 `{ ok: true }`。
- `GET /api/resumes` 返回 `Resume[]`；`POST /api/resumes` 入参 `{ name, resumeText }` 新增简历；`PATCH /api/resumes/:id` 可更新 `{ isDefault, name, resumeText }`；`DELETE /api/resumes/:id` 删除简历。
- `POST /api/fetch-job` 入参 `{ url }`,返回 **FetchJobResult**。
- `GET /api/favorites` 返回 `Favorite[]`(按 createdAt 倒序)。
- `POST /api/favorites` 入参一个 Favorite(可不含 id/createdAt,由后端补),返回存好的 Favorite。
- `PATCH /api/favorites/:id` 入参 `{ jobTitle }`，更新并返回该收藏；标题为空或收藏不存在时返回中文错误。
- `DELETE /api/favorites/:id` 删除,返回 `{ ok: true }`。
- 所有接口出错时返回 `{ error: "中文说明" }` 且合适的 HTTP 状态码,前端友好提示、不崩溃。

### 4.5 Chat(学习助手对话)
```json
{
  "id": "字符串唯一 ID",
  "skill": "Kubernetes",
  "createdAt": "ISO 时间字符串",
  "updatedAt": "ISO 时间字符串",
  "messages": [
    { "role": "user", "content": "我要补足【Kubernetes】,请给我具体学习路径和入门建议" },
    { "role": "assistant", "content": "..." }
  ]
}
```

### 4.6 Resume(我的简历)
```json
{ "id": "UUID", "name": "产品经理简历", "resumeText": "简历纯文本", "isDefault": true, "createdAt": "ISO 时间字符串" }
```

---

## 5. 给 Codex 的分任务清单(按顺序,一次一个,每个完成后 git commit)

### 第 0 期

**任务 v2-1:搭 Express 地基 + 托管现有前端**
- 建 `package.json`(type module 或 commonjs 二选一并全程一致)、`server/index.js`,用 Express 托管 `public/` 静态目录。
- 把现有 `index.html`(及其引用)移入 `public/`。
- 服务器默认端口 3000。
- **验收**:`node server/index.js` 启动后,浏览器开 `http://localhost:3000` 能看到原来的界面,布局/上传/渲染照旧(analyze 暂时还调旧逻辑也可以)。

**任务 v2-2:把 Claude 调用迁到后端**
- 建 `server/claude.js`:封装调用 Claude Messages API 的函数,包含已有的 temperature=0、assistant 预填 `{`、失败重试最多 2 次、剥离 ```json``` 与截取 `{...}` 的健壮解析。key 从 `process.env.CLAUDE_API_KEY` 读。
- 建 `server/routes/analyze.js` 实现 `POST /api/analyze`(入参 `{jdText, resumeText}`,返回 AnalysisResult),挂载到 `/api`。
- 建 `.env`(含 `CLAUDE_API_KEY=`,加进 .gitignore)与 `.env.example`(占位符,提交)。用 dotenv 加载。
- 前端 `analyze()` 改为 `fetch('/api/analyze', ...)` 调后端,**删除前端里的 Claude key、config.js 引用和浏览器直连 header**。数据契约、渲染逻辑不变。
- **验收**:在 `.env` 填真 key、启动服务器,贴 JD+简历分析,结果正常;查看前端源码里**不再含任何 API key**。

### 第 1 期

**任务 v2-3:粘贴岗位链接 → 后端代抓 → 填入 JD 框**
- 建 `server/routes/fetchJob.js` 实现 `POST /api/fetch-job`:后端用 fetch 抓 `url`,用 cheerio 提取标题和主要正文文本,返回 FetchJobResult。抓取失败(超时/被拒/无正文)返回中文错误。
- 前端:在 JD 输入区上方加一个"粘贴岗位链接"输入框 + "抓取"按钮;点击后调 `/api/fetch-job`,把返回的 text 填进 JD 框(用户仍可手动编辑),title 可显示出来。抓取中显示"抓取中…"。
- **说明与限制**:对公开、服务端渲染的岗位页效果好;对 LinkedIn/Boss 直聘等强反爬或强登录的站点可能抓不到完整正文——此时给友好提示,让用户手动粘贴 JD 文本兜底。不做绕过登录或反爬的处理。
- **验收**:贴一个公开岗位页链接能把 JD 正文填进框并可分析;贴一个抓不动的链接有友好提示、不崩溃、可手动粘贴继续。

**任务 v2-4:收藏夹(存储 + 列表 + 删除)**
- 建 `server/routes/favorites.js` 实现 `GET/POST/DELETE /api/favorites`,读写 `server/data/favorites.json`(不存在则初始化为 `[]`)。
- 前端:分析结果区加一个"收藏"按钮,点击把当前 JD、jobTitle/jobUrl(若来自抓取)、matchScore、summary 和完整 analysis 存为一个 Favorite(POST)。
- 前端加一个"收藏夹"视图/切换:列出已收藏项(倒序),每项显示岗位标题、匹配度、总评、时间,可展开看完整分析、可删除。
- `favorites.json` 加进 .gitignore(属于你的个人数据,不必进仓库);保留一个空的结构说明即可。
- **验收**:分析后点收藏,刷新页面后在收藏夹里还能看到;能删除;删除后刷新不再出现。

**任务 v2-15:收藏夹岗位标题重命名**
- `server/routes/favorites.js` 新增 `PATCH /api/favorites/:id`，仅更新 `jobTitle` 并写回 `favorites.json`，返回更新后的收藏；空标题、超长标题、未找到项或读写失败均返回中文友好错误。
- 收藏夹列表的每条收藏在岗位标题旁提供编辑入口。点击后显示可编辑输入框；按 Enter 或输入框失焦时调用 PATCH 保存并即时刷新列表，Escape 可取消编辑。
- 标题为空时不保存并提示；保存失败时保留编辑内容、显示提示且页面不崩溃。
- **验收**:可重命名并在刷新后保留；Enter 和失焦均能保存；空标题和接口失败均有友好提示。

**任务 v2-5:抓取升级为 Playwright 无头浏览器 + 浏览器自动化地基**
- 安装 `playwright` 与 Chromium 浏览器二进制;建立 `server/browser.js` 管理共享、懒加载的 Chromium 实例，并在进程退出时关闭。
- `fetchRenderedText(url)` 新建页面、以 20 秒超时和 `networkidle` 导航，优先用可读性提取主要正文，失败时回退到 `body.innerText`;页面用完关闭，浏览器复用。
- `POST /api/fetch-job` 改用该模块，保持 FetchJobResult `{ title, text, url }` 契约。无效链接、渲染失败、超时或无正文均返回中文友好错误。
- 前端抓取按钮在请求期间显示“抓取中…”，并展示后端错误提示。强登录/强反爬站点(LinkedIn/Boss 直聘等)仍可能失败，此时提示用户手动粘贴 JD 文本;不做绕过。
- **验收**:JavaScript 渲染的公开岗位页可提取正文;失败页面有友好提示且页面不崩溃;多个请求复用同一 Chromium 实例。

**任务 v2-6:学习路径 + 收藏夹友好渲染**
- AnalysisResult 新增 `learningPaths[{skill,path}]`;Claude 针对关键缺失技能生成中文探索性入门建议，每条 `path` 为 1–3 句。
- 主结果区展示“学习路径”板块；缺失或空数组时隐藏，不影响已有分析结果。
- 收藏夹展开后以总评、匹配度、缺失技能标签、简要改写建议和学习路径友好展示完整分析，不再展示原始 JSON；保留展开/收起与删除。
- **验收**:新分析结果可展示学习路径；旧收藏没有 learningPaths 时正常展示且不报错。

**任务 v2-7:收藏夹列表 + 详情页 + 补全学习路径**
- 收藏夹在单页内提供两级视图：列表默认以表格显示岗位标题、匹配度、收藏时间和删除按钮；点击标题进入详情，详情顶部可返回列表。
- 收藏详情展示完整分析板块：总评、匹配度、四模块、缺失技能标签、改写建议与学习路径；不再在列表中默认展开详情。
- 保持 AnalysisResult 的 `learningPaths[{skill,path}]` 契约及 Claude 生成要求；主结果区和收藏详情均渲染学习路径，缺失或空数组时优雅隐藏。
- **验收**:列表默认收起详情；可进入并返回详情；旧收藏缺少 learningPaths 时不报错。

**任务 v2-8:学习路径截断修复 + 收藏夹整屏切换**
- Claude 请求的 `max_tokens` 提升至 4096；将 AnalysisResult 的 `learningPaths` 放在 JSON 结构前段，并明确要求必须返回至少一项 `{ skill, path }`，降低输出截断导致字段缺失的风险。
- 主结果区与收藏详情均在“改写建议”之后渲染学习路径；学习路径为空或旧收藏缺少字段时隐藏且不报错。
- 点击右上角“收藏夹”后，隐藏主匹配界面并整屏显示收藏夹列表；列表与详情均提供返回按钮，列表返回匹配界面，详情返回收藏夹列表。
- **验收**:新分析结果含非空 learningPaths；主结果和收藏详情均显示学习路径；收藏夹不再追加在主界面下方。

**任务 v2-9:缺失技能点击 → 助手问答浮窗**
- 建 `server/routes/chat.js` 并挂载 `POST /api/chat`：校验对话历史，调用 Claude 进行自由文本问答，返回 `{ reply }`；缺 key、上游失败或非法入参时以合适状态码返回 `{ error: "中文说明" }`。
- 主结果区及收藏夹详情页的“缺失技能”标签均为可点击按钮。点击任一技能时，在不遮挡或阻塞主界面的可关闭浮窗中自动发送首问：`我要补足【技能】,请给我具体学习路径和入门建议`。
- 浮窗显示问答历史，可继续多轮追问；请求期间显示“回复中…”，失败显示友好错误提示并允许再次追问。
- **验收**:主结果和收藏详情的技能标签都能打开助手；首轮自动回复、多轮上下文和错误态均正常；关闭浮窗后主页面仍可继续操作。

**任务 v2-10:助手浮窗 Markdown 渲染 + 全屏 + 关键词提示**
- 前端从 CDN 引入 `marked.js`。学习助手的 Claude 回复以 Markdown 渲染为排版好的 HTML，支持标题、列表、粗体和代码块；代码块使用浅灰背景与等宽字体，正文保持清爽的段落留白。用户问题和“回复中…”继续按纯文本显示。
- 浮窗右上角在关闭按钮旁提供“全屏/还原”切换。全屏状态下浮窗居中并留少量页面边距，消息区域随之扩展；再次点击恢复右下角小窗。
- 主结果区“缺失关键词”标题旁显示浅色提示文字：`点击关键词可激活 AI 学习助手`。
- **验收**:含标题、列表、粗体和围栏代码块的回复均正确排版；全屏与还原切换正常；关键词提示清晰且不影响既有点击交互。

**任务 v2-11:学习助手对话保存**
- 建 `server/routes/chats.js`，实现 `GET/POST/DELETE /api/chats`，读写 `server/data/chats.json`；文件不存在时初始化为 `[]`，并加入 `.gitignore`，不提交个人对话数据。
- 每条 `Chat` 严格使用 `{ id, skill, createdAt, updatedAt, messages:[{role,content}] }` 契约；列表按 `updatedAt` 倒序，支持创建、更新和删除，并返回中文友好错误。
- 学习助手小窗仅显示当前对话。全屏时为左右两栏：左侧历史对话列表显示技能名和更新时间，可刷新、加载或删除；右侧显示当前对话的既有气泡与 Markdown 渲染。
- 点击缺失技能时新建对话；每完成一轮“用户发问 + 助手回复”后自动保存或更新当前对话。加载失败、空列表或删除失败均须有兜底提示且不影响继续使用。
- **验收**:重启服务器后能从 `/api/chats` 看到并加载历史；新建、更新、删除对话均正常；小窗不展示侧栏，全屏展示侧栏。

**任务 v2-12:我的简历档案(已由 v2-14 升级替代)**
- 原单份 `profile.json` 档案保留为兼容来源；具体多份管理与迁移规则以 v2-14 为准。

**任务 v2-14:我的简历多份管理 + 设为默认**
- 新增 `server/routes/resumes.js`，实现 `GET/POST/PATCH/DELETE /api/resumes`，读写 `server/data/resumes.json`（数组）。每项严格使用 `{ id, name, resumeText, isDefault, createdAt }`；新增必须提供名称与简历文本；设为默认时其他项均设为 `false`。`resumes.json` 加入 `.gitignore`。
- 若 `resumes.json` 不存在，服务端尝试读取旧 `profile.json`；其中有有效简历文本时，自动迁移成一条名为“默认简历”、`isDefault: true` 的记录；迁移失败则以空数组继续。
- “我的简历”页面按行列出全部简历，显示名称、创建时间、默认标记/“设为默认”按钮和删除操作。点击行可展开查看和编辑名称、文本；上传或粘贴后以用户填写的名称新增一份，而非直接覆盖已有记录。
- 页面初始化时读取默认简历并自动填入主分析简历框；设为默认、编辑或删除后同步刷新默认填充。
- **验收**:可新增、展开编辑、重命名、删除和设默认多份简历；任意时刻最多一份默认简历；刷新或重启后默认简历仍自动填入；存在旧 `profile.json` 时可自动迁移且不阻塞页面。

**任务 v2-13:助手浮窗升级 + 修复历史显示**
- 页面右下角常驻机器人样式 FAB，并显示引导气泡“点击关键词或问我任何问题”。点击 FAB 打开学习助手，首次打开可直接开始一条“自由问答”对话；点击缺失技能仍新建对应技能对话并自动发送学习路径首问。
- 学习助手每条消息气泡按文本内容自适应宽度（`width: fit-content`），最大宽度为消息区的 75%；用户消息靠右，助手消息靠左。右下角引导气泡使用 `white-space: nowrap`，始终单行显示“点击关键词或问我任何问题”。
- 聊天输入框初始单行且随内容自适应增高；Enter 发送，Shift+Enter 换行。关闭浮窗后 FAB 仍可重新打开当前对话。
- `chatWithClaude` 的 `max_tokens` 设为 4096，减少自由问答回复截断。
- `GET /api/chats` 正常返回按更新时间倒序的有效 `Chat[]`；服务端过滤不符合契约的存储项，前端在页面初始化和进入全屏时加载历史。左侧列表可点击加载，空列表显示空状态，加载失败才显示友好错误。
- 岗位链接输入框按 Enter 等同点击“抓取”。
- **验收**:FAB 可打开自由问答；技能点击首问不回归；对话气泡按内容宽度显示、用户靠右且助手靠左；引导气泡始终单行；输入快捷键和自适应高度正常；历史可加载/点击/空态均正常；长回复不因 2048 token 截断；岗位链接可回车抓取。

---

## 6. 运行方式变化(给你自己)

- 旧:`python3 -m http.server 8000` → `http://localhost:8000`
- 新:在项目根目录 `npm install`(第一次)→ `node server/index.js` → `http://localhost:3000`
- 任务 v2-1 完成后,让 Codex 顺手把 `start.command` 更新成启动 node 服务器。

---

## 7. 明确不在本期范围(勿提前做)

- 第 2 期:接 Remotive/Adzuna 等合规 API 拉岗、每日定时(node-cron)、按简历排序、每日推送。
- 第 3 期:邮箱授权 + 职位订阅邮件解析。
- 数据库(暂用 JSON 文件)、用户系统、公开部署(部署时再处理 key、HTTPS、鉴权)。

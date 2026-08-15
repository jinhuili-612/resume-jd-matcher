# SPEC-agent v4.3 迭代增补 — 独立生成页 + 抓取超时 + tailor 拆分

> 追加到 SPEC-agent.md 之后。解决"生成材料一直准备中",并把生成流程升级为独立页面(选基础简历、优化简历/求职信分开生成、可见进度)。
> 根因:resolve-jd 抓取无超时,遇登录/反爬站永久挂起 → 前端永远"准备中"。
> 更新日期:2026-08-15

---

## v4.3-1 抓取超时兜底(根治"一直准备中")

- `POST /api/agent/resolve-jd` 内部抓取(server/browser.js)**必须设超时**,建议 **15 秒**;超时或任何失败一律**立即**返回 `{ jdText: null, needManual: true }`,绝不无限挂起。
- 无头浏览器无论成功失败都要**释放**(关页面/超时中断),避免进程泄漏。
- 前端 `ensureJdText`:resolve-jd 返回 needManual、或请求本身超时/报错 → 一律退回**手动粘贴框**,并清除"准备中"状态,给明确中文提示("该岗位需登录或抓取超时,请手动粘贴岗位描述")。
- 前端所有生成/抓取动作都要有**结束态**:成功/失败都必须把加载态关掉,不允许出现无法结束的"准备中"。

## v4.3-2 tailor 拆成两个独立端点

把原 `/api/agent/tailor` 拆成两块,各自独立调用、独立返回、独立超时,便于分开生成与单独重生成。复用 server/claude.js(预填 `{`、temperature=0、健壮解析、重试),各自设**请求超时**(建议 60s)并在失败时返回明确中文错误。

- `POST /api/agent/tailor-resume` 入参 `{ jdText, resumeText }` → `{ tailoredResume, changeNotes }`
- `POST /api/agent/tailor-cover` 入参 `{ jdText, resumeText }` → `{ coverLetter, changeNotes }`
- 约束不变:只基于简历真实事实重组/强调,**严禁编造**;默认简历不被改写(输出为副本/独立文本);coverLetter 语言随 JD。
- 旧 `/api/agent/tailor`(一次返回两者)保留兼容,不删;新页用上面两个。

## v4.3-3 基础简历列表(供选择器)

- `GET /api/resumes` → `[{ id, name, text, isDefault }]`(来自 resumes.json;`name` 无则用默认名如「简历1」)。若已有等价接口则复用,不重复造。
- 生成页用它渲染"选择基础简历"下拉,默认选 `isDefault` 那封。

## v4.3-4 独立生成页(从面板/匹配历史某岗打开)

进入方式:面板/匹配历史/收藏某岗点「生成申请材料」→ **打开独立生成页**(整屏或新视图),带上该岗 jobKey / title / jobUrl / jdText。

页面结构:
- **顶部**:岗位信息 + JD 正文(可编辑 textarea;无正文时先走 ensureJdText 抓取/粘贴填入)。
- **选择基础简历**:下拉(GET /api/resumes),默认选默认简历。
- **两块分开生成,各自独立**:
  - **优化简历**:「生成」按钮 → 状态机 `空闲 → 生成中(显示"正在生成…"+spinner)→ 完成 / 失败(提示+重试)`;调 `POST /api/agent/tailor-resume`;结果 textarea 可编辑;有 复制 / 重新生成。
  - **求职信**:同上,调 `POST /api/agent/tailor-cover`;可单独重生成(不影响另一块)。
- **changeNotes**:各块生成后展示本次调整说明(中文)。
- **存为草稿**:把两块(编辑后的)`tailoredResume` / `coverLetter` 连同 `jobKey` / `baseResumeId` / `jobTitle` / `jobUrl` / `jdText` 存进 ApplicationDraft(POST /api/drafts,§2.4)。给"已保存"反馈。
- **进度**:先做简单状态(生成中/完成/失败)+ 每次调用有超时,不做流式;任一块出错只影响自己、可单独重试。

---

## Codex 任务(一次一个,带验收,单独 commit)

### 任务 v43-1:抓取超时兜底(先做,修"一直准备中")
- `server/browser.js` / resolve-jd:抓取加 15s 超时,超时或失败立即返回 `{ jdText:null, needManual:true }`,并释放无头浏览器。
- 前端 ensureJdText:needManual / 超时 / 报错 → 关掉"准备中",弹手动粘贴框 + 中文提示。
- **验收**:对一个登录/反爬岗点生成材料,**15 秒内**结束"准备中"并弹出粘贴框(不再无限转);粘贴 JD 后能继续生成。做完单独 commit。

### 任务 v43-2:tailor 拆分 + 简历列表(后端)
- 新增 `POST /api/agent/tailor-resume` → `{ tailoredResume, changeNotes }`;`POST /api/agent/tailor-cover` → `{ coverLetter, changeNotes }`。各复用 claude.js、各设 60s 超时、失败返回中文错误。约束:严禁编造、默认简历不改写、cover 语言随 JD。旧 /api/agent/tailor 保留。
- 新增 `GET /api/resumes` → `[{id,name,text,isDefault}]`(复用已有则不重复造),走 repo 层。
- **验收**:两个新端点分别只返回各自字段且无编造;`GET /api/resumes` 列出多封、标出默认;旧 tailor 仍可用。做完单独 commit。

### 任务 v43-3:独立生成页(前端)
- 从面板/匹配历史/收藏某岗「生成申请材料」→ 打开独立生成页(结构见 v4.3-4)。
- 顶部 JD 可编辑(无正文先 ensureJdText);基础简历下拉(GET /api/resumes,默认默认简历)。
- 优化简历、求职信两块**各自**:生成按钮 + 状态(生成中/完成/失败)+ 可编辑结果 + 复制 + 重新生成;分别调 tailor-resume / tailor-cover;各自出 changeNotes。
- 存为草稿:两块 + jobKey/baseResumeId/jobTitle/jobUrl/jdText → POST /api/drafts。
- 任一块失败只影响自己、可单独重试;不出现无法结束的加载态。
- **验收**:打开生成页 → 选一封简历 → 分别生成优化简历和求职信(各自进度可见)→ 编辑 → 单独重生成其中一块另一块不动 → 存草稿 → 在申请草稿里能看到。做完单独 commit。

---

## 顺序与提醒
- 顺序:v43-1(先修卡住)→ v43-2(后端)→ v43-3(前端页)。
- 改 server/ 必 `lsof -ti:3000 | xargs kill -9` 再启;改 public/ 刷新浏览器。
- 字段名以 v4 §2 + 本节为准;每任务单独 commit、单独验收。

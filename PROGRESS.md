# PROGRESS.md — 简历/JD 匹配 · 求职助手

> 项目进度与开工指南。久违回来先读这份 + 跑 `git log --oneline` 对齐状态。
> 更新日期:2026-08-15

---

## 🚀 如何启动(每天开工)

1. 双击项目根目录的 `start.command`,等终端出现 `服务器已启动：http://localhost:3000`,约 3 秒后自动开网页。**该终端窗口保持打开,服务器才运行。**
2. 浏览器访问 http://localhost:3000。
3. 要改代码:另开终端 → `cd ~/Documents/resume-jd-matcher` → `codex`。

**铁律:**
- 改了 `server/` 后端 → 关掉 start.command 窗口再双击重开(Node 不热更新)。改 `public/` 前端 → 浏览器刷新即可。
- 重启后新接口还 404 / 行为还是旧的 → 旧进程没死透占着端口,先跑 `lsof -ti:3000 | xargs kill -9` 再启。
- 每个 Codex 任务单独 commit、单独验收;改需求先改 SPEC 再开任务。

---

## ✅ 已完成(核心已可用)

**分析引擎**
- 真 AI(Claude)驱动的简历 vs 岗位匹配:总分 0–100 + 等级;四模块加权(技能40/经验30/关键词20/教育10);模块点评 + 缺失关键词;改写建议;一句话总评;学习路径。
- 稳定性加固:temperature=0 + assistant 预填 + 自动重试 + 健壮 JSON 解析。

**输入方式**
- 粘贴 JD + 简历;PDF/Word 上传解析;粘贴岗位链接 → Playwright 无头浏览器抓取正文。

**收藏与学习助手**
- 学习助手浮窗(Markdown 渲染、全屏、多轮追问、对话保存、右下角常驻机器人、自由提问、回车发送)。
- 我的简历:多份管理 + 设为默认。

**求职 agent(2026-08-15 大推进,SPEC v4 → v4.4)**
- **岗位面板中枢**:待投 / 收藏 / 进行中 / 匹配历史 四板块(取消独立收藏夹入口)。
- **JobRecord 统一记录**:一岗一条(按 jobKey 归一化),挂 名称/正文/匹配分/分析历史/收藏/追踪阶段;取代旧 JobStatus,含 status.json + favorites.json 迁移。
- **岗位源接口**:个人模式读雷达 Excel「已筛选」sheet(可切换),产品模式留 API 实现位。
- **拿JD桥 ensureJdText**:有正文用 / 有链接抓(resolve-jd,15s 超时兜底)/ 抓不到手动粘贴;根治"一直准备中"。
- **独立生成页**:选基础简历、优化简历/求职信分开生成、进度条、存草稿。
- **匹配闭环**:待投「去匹配」跳首页 → 分数回填待投 + 进匹配历史;每次匹配存进 analysisHistory,支持二次匹配对比。
- **筛选/导出**:待投多选模糊筛选 + 搜索 + 分页;导出快照 `岗位列_日期.xlsx`(不动底表)。
- 交互:操作反馈左下 toast;助手浮窗最小化「_」。

**架构与工程**
- Express 后端;Claude key 存 `.env`;`server/browser.js` Playwright 地基;数据访问收口 `server/data/repo.js`(预留 userId)。
- 个人数据 JSON 均 gitignore:resumes/favorites/drafts/jobrecords/chats。
- Git 全程管理;GitHub 公开仓库(压平历史 + 清理密钥);`start.command` 前台启动器;Codex 按量付费。

---

## 🟡 待验收 / 已知待修(回来先确认)

- **v44-6**:匹配历史改「每次匹配一条」(逐条删)+ 修「匹配分」筛选无效——如未验收,先确认。
- **收藏删除 bug**:通过"首页直接粘贴 JD 匹配并收藏"进来的岗位,在收藏里无法删除(非岗位列表路径)。待修。
- 旧匹配记录公司名为空(jobKey 结尾 `␟`,如 seb/oppo/volvo)——新匹配携带公司后会带上,老的可不管。
- `/api/status` 兼容层:前端全迁 `/api/records` 后可移除。

---

## ⬜ 待开发

1. **求职 agent Phase C · 浏览器辅助填表(人工提交)** — 用 Playwright 打开申请页、把定制材料填进表单,**停在提交前**交你审核点提交。复用 browser.js。压轴。
2. **产品化(P1/P2,仅在决定做成给别人用的产品时)** — 最小鉴权 + 数据库替 JSON + userId 隔离(P1);合规 API 岗位源 + 每用户 LLM 成本 + GDPR + in-app 筛选/入选步骤(P2)。见 SPEC-agent v4 §4/§5。

**已划掉/替代:**
- 每日岗位推送:用现有 `daily-job-radar`(schedule)替代,不在 app 内重造。
- 邮件订阅解析:可选,暂不做。

---

## 🛠 开发方法论(一直在用)

- **SPEC 当图纸**:`SPEC-v1.md`、`SPEC-v2.md`、`SPEC-agent.md`(v4)+ `SPEC-agent-v4.1/4.2/4.3/4.4-迭代.md` 是单一事实来源,改需求先改 SPEC 再开任务。
- **锁死数据契约**:字段名/结构提前定死(jobKey / JobRecord / TailorResult 等),前后端和 AI 都照它来。
- **Codex 分任务施工**:一次一个,带验收,做完 git commit。
- **调试三板斧**:看浏览器 Network、看服务器终端日志、改后端必重启(端口没释放就 kill 端口)。
- **安全红线**:密钥永不进 git(`.env`、`*.json` 数据已 gitignore);公开仓库前扫历史。**投递永远由用户本人点提交。**

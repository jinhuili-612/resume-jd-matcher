# SPEC.md — 简历/JD 匹配助手（v0）

> 这是本项目的**单一事实来源（single source of truth）**。
> Codex 每次施工前必须读这份文件，一切以它为准，不许自己发明字段名、文件名、函数名。
> 需求变更 → 先改这份 SPEC，再开新任务。

---

## 1. 产品目标

一个纯前端单文件网页。用户粘贴一份「岗位描述（JD）」和一份「简历」，点击按钮后，页面展示：

- 匹配度打分（0–100）
- JD 里出现、简历里缺失的关键词
- 针对简历的逐条改写建议（原句 → 改写后 → 理由）

**v0 范围**：结果由写死的假数据（mock）生成，不接任何 AI、不联网。目的是把界面和交互一次跑通。
**非目标（v0 不做）**：不接真 AI、不爬岗位、不做登录、不存数据库、不上传文件。这些留给 v1+。

---

## 2. 技术选型（不许改）

- 单个 `index.html` 文件，包含全部 HTML + CSS + JS。
- 样式用 Tailwind CDN（`<script src="https://cdn.tailwindcss.com"></script>`）。
- 不使用任何构建工具、不使用 npm、不使用框架（无 React/Vue）。原生 JS。
- 不使用 `localStorage` / `sessionStorage`；所有状态存在 JS 变量里。
- 双击 `index.html` 即可在浏览器打开运行。

---

## 3. 文件结构

```
resume-jd-matcher/
└── index.html      # 全部代码都在这里
```

v0 只有这一个文件。

---

## 4. 数据契约（本项目的命门，绝对不许改字段名）

分析结果统一为下面这个 JSON 结构。v0 的假数据吐它，v1 的真 AI 也吐它，界面只认它。

```json
{
  "matchScore": 72,
  "summary": "后端开发经验与岗位核心要求契合，但缺少云原生实践描述",
  "modules": [
    {
      "name": "技能匹配",
      "weight": 40,
      "score": 70,
      "comment": "核心后端技能匹配，但缺少 Kubernetes"
    },
    {
      "name": "经验匹配",
      "weight": 30,
      "score": 80,
      "comment": "后端开发年限和量化成果符合岗位要求"
    },
    {
      "name": "关键词覆盖",
      "weight": 20,
      "score": 55,
      "comment": "已覆盖主要语言和框架，云原生关键词不足"
    },
    {
      "name": "教育匹配",
      "weight": 10,
      "score": 90,
      "comment": "学历与专业符合岗位要求"
    }
  ],
  "missingKeywords": ["Kubernetes", "CI/CD", "单元测试"],
  "suggestions": [
    {
      "original": "负责后端开发",
      "improved": "主导后端服务开发，将核心接口 QPS 提升 3 倍",
      "reason": "用量化成果替代空泛描述"
    }
  ]
}
```

字段约定：

- `matchScore`: number，0–100 的整数；必须按四个模块的 `score × weight` 加权求和后四舍五入取整，即 `Math.round(技能匹配.score × 40% + 经验匹配.score × 30% + 关键词覆盖.score × 20% + 教育匹配.score × 10%)`，不得独立打分。
- `summary`: string，对本次简历与 JD 匹配情况的一句话中文总评。
- `modules`: 对象数组，固定且依次为技能匹配（`weight: 40`）、经验匹配（`weight: 30`）、关键词覆盖（`weight: 20`）、教育匹配（`weight: 10`）四项；每项含 `name`、`weight`（权重百分比）、`score`（0–100 的整数）、`comment`（相对 JD 的中文点评）。评分标尺统一为：90–100 高度匹配且有明确证据，75–89 主要要求匹配，60–74 部分匹配但有明显缺口，40–59 匹配较弱，0–39 基本不匹配或无证据。接口异常导致字段缺失或为空时，界面必须安全兜底。
- `missingKeywords`: string 数组，可能为空数组 `[]`。
- `suggestions`: 对象数组，每项含 `original` / `improved` / `reason` 三个字符串字段；可能为空数组 `[]`。

**唯一的分析入口函数签名（Codex 必须严格遵守）：**

```js
// 输入两段纯文本，返回符合上面契约的对象。
// v0 内部返回写死的 mock；v1 会把函数体换成 fetch 调 AI，但签名和返回结构不变。
function analyze(jdText, resumeText) { /* returns AnalysisResult */ }
```

---

## 5. 界面与交互

布局：

- 顶部标题栏：产品名「简历匹配助手」。
- 主体左右两栏（窄屏自动上下堆叠）：
  - 左栏：`<textarea id="jdInput">`，占位符「粘贴岗位描述 JD…」。
  - 右栏：`<textarea id="resumeInput">`，占位符「粘贴你的简历…」。
- 中间/下方一个按钮 `<button id="analyzeBtn">`，文字「开始分析」。
- 结果区 `<div id="result">`，初始隐藏，分析后显示，含以下内容：
  1. 一句话总评：显示 `summary` 的中文总评；缺失或为空时隐藏。
  2. 匹配度：一个大号数字 + 一条进度条，颜色随分数变（<50 红、50–75 黄、>75 绿）；数字下方按分数显示同色等级标签与说明：76–100「高度匹配」、50–75「部分匹配」、0–49「匹配度较低」。
  3. 模块匹配度：在整体匹配度下方逐行显示 `modules` 的模块名、权重、小进度条与分数、中文点评；字段缺失或为空数组时隐藏且不报错。
  4. 缺失关键词：把 `missingKeywords` 渲染成一排标签（chip）。空数组时显示「无明显缺失，很棒 🎉」。
  5. 改写建议：把 `suggestions` 渲染成卡片列表，每张卡显示原句（灰）、改写后（高亮）、理由（小字）。空数组时显示「暂无改写建议」。

交互规则：

- 两个输入框任一为空时点按钮 → 提示「请先填写 JD 和简历」，不出结果。
- 点按钮 → 调用 `analyze(jd, resume)` → 用返回对象渲染结果区 → 平滑滚动到结果区。
- 全中文界面。

---

## 6. 给 Codex 的分任务清单（按顺序做，一次一个）

### 任务 1：搭静态骨架 + 样式
- 产出 `index.html`：标题栏、左右两个 textarea、分析按钮、隐藏的结果区容器。
- 引入 Tailwind CDN，做好响应式（窄屏上下堆叠）。
- **验收**：浏览器打开，布局正确、美观、能在手机宽度下正常堆叠；此时点按钮无反应也可以。

### 任务 2：实现 `analyze()`（假数据）
- 实现 `function analyze(jdText, resumeText)`，返回严格符合第 4 节契约的**写死对象**（至少 3 条 missingKeywords、2 条 suggestions）。
- 不联网、不接 AI。
- **验收**：在控制台调用 `analyze("a","b")` 返回的对象字段名和结构与契约完全一致。

### 任务 3：接线交互 + 渲染结果
- 点按钮 → 空值校验 → 调 `analyze()` → 渲染三块结果 → 滚动到结果区。
- 匹配度进度条颜色按第 5 节规则。空数组按第 5 节兜底文案处理。
- **验收**：贴任意文字点「开始分析」，三块结果都正确显示；清空某一栏点按钮出提示不出结果。

### 任务 4（收尾）：细节打磨
- 空状态、hover 态、按钮加载态（点后短暂禁用防连点）、整体间距与配色统一。
- **验收**：整体观感干净一致，无控制台报错。

### 任务 5：简历文件上传（PDF / Word 解析）
- 在简历输入框上方加「上传简历文件」按钮，`input type=file`，`accept=".pdf,.docx"`。
- PDF 用 pdf.js、docx 用 mammoth.js，都从 CDN 引入，在浏览器本地解析出纯文本。
- 关键约束：解析出的文字直接写入现有的 `#resumeInput` 文本框，`analyze()`、渲染、数据契约一律不动，用户仍可手动编辑。
- 解析中显示「解析中…」，格式不支持或文件损坏给友好提示不崩溃。
- 仍纯前端、不联网、不上传服务器。

### 任务 6：接入 Claude API（v1）
- 将 `analyze(jdText, resumeText)` 改为 `async`，调用 Claude Messages API：`POST https://api.anthropic.com/v1/messages`，模型使用 `claude-haiku-4-5-20251001`。
- 请求头包含 `x-api-key`、`anthropic-version: 2023-06-01`、`content-type: application/json` 和 `anthropic-dangerous-direct-browser-access: true`。
- 请求 body 使用 `temperature: 0` 降低同一输入多次分析的评分波动。
- prompt 要求 Claude 只返回严格符合第 4 节数据契约的 JSON（`matchScore` / `summary` / `missingKeywords` / `suggestions`），代码解析 JSON 后返回；`summary` 必须为不超过 40 字的中文一句话总评，概括最关键的匹配亮点或最大短板。
- prompt 的语言规则：`suggestions.reason` 一律使用中文；`missingKeywords` 的技术名词保留原文；`suggestions.improved` 与简历使用相同语言。
- API key 从单独的 `config.js` 读取，内容形如 `window.CLAUDE_API_KEY = "xxx"`；`config.js` 必须加入 `.gitignore` 且绝不提交，提交 `config.example.js` 模板。
- 因 `analyze()` 改为 async，按钮点击处使用 `await`，并提供「分析中…」加载态及请求失败的友好错误提示。
- 界面、渲染逻辑、数据契约保持不变。

---

## 7. v1 预告（v0 完成后再开，此处仅记录，勿提前做）

- 把 `analyze()` 函数体从「返回 mock」换成「`fetch` 调大模型 API，把 JD+简历拼进 prompt，要求模型只返回第 4 节的 JSON」。
- 界面、渲染逻辑、函数签名**一律不动**——这就是先锁死契约的回报。

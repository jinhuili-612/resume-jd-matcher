import { requestClaudeJson } from './claude.js';

const TAILOR_TIMEOUT_MS = 60_000;

function createFactRules() {
  return `绝对铁律：只能使用“原始简历”中明确写出的真实事实。严禁编造、推断或补全任何未写明的经历、技能、职责、项目、业绩数字、年限、学历、证书、公司、职位或个人信息。若 JD 要求而简历没有证据，不得写入输出。你只可以重排原始信息、突出 JD 相关内容、压缩无关内容和优化原有表述，不得改变事实含义。`;
}

function createTailorPrompt(jdText, resumeText) {
  return `你是一名严谨的求职材料编辑。请根据岗位描述和候选人的原始简历，生成定制简历与求职信。

${createFactRules()}

只返回可被 JSON.parse 直接解析的纯 JSON；不要 Markdown、代码块或额外说明。结构必须且只能如下：
{
  "tailoredResume": "针对该岗位重组后的完整简历纯文本",
  "coverLetter": "求职信全文",
  "changeNotes": ["中文调整说明"]
}

规则：
- tailoredResume 必须保留简历的真实经历与事实，只调整顺序、层级、重点和措辞；不得加入原简历没有的事实。
- coverLetter 必须针对岗位描述，但其中的候选人自述只能引用原始简历事实；不得声称具备未列出的能力或成果。
- 岗位描述以英文为主时 coverLetter 用英文，否则用中文。
- changeNotes 必须是中文字符串数组，说明本次重组或强调的方向；没有必要说明时返回空数组。说明不得声称新增了不存在的事实。

岗位描述（JD）：
---
${jdText}
---

原始简历（唯一事实来源）：
---
${resumeText}
---`;
}

function createTailorResumePrompt(jdText, resumeText) {
  return `你是一名严谨的求职材料编辑。请根据岗位描述和候选人的原始简历，生成定制简历副本。

${createFactRules()}

只返回可被 JSON.parse 直接解析的纯 JSON；不要 Markdown、代码块或额外说明。结构必须且只能如下：
{
  "tailoredResume": "针对该岗位重组后的完整简历纯文本",
  "changeNotes": ["中文调整说明"]
}

规则：tailoredResume 必须保留简历的真实经历与事实，只调整顺序、层级、重点和措辞；不得加入原简历没有的事实。changeNotes 必须是中文字符串数组，说明本次重组或强调的方向。

岗位描述（JD）：
---
${jdText}
---

原始简历（唯一事实来源）：
---
${resumeText}
---`;
}

function createTailorCoverPrompt(jdText, resumeText) {
  return `你是一名严谨的求职材料编辑。请根据岗位描述和候选人的原始简历，生成求职信。

${createFactRules()}

只返回可被 JSON.parse 直接解析的纯 JSON；不要 Markdown、代码块或额外说明。结构必须且只能如下：
{
  "coverLetter": "求职信全文",
  "changeNotes": ["中文调整说明"]
}

规则：求职信必须针对岗位描述，但候选人自述只能引用原始简历事实；不得声称具备未列出的能力或成果。岗位描述以英文为主时 coverLetter 用英文，否则用中文。changeNotes 必须是中文字符串数组。

岗位描述（JD）：
---
${jdText}
---

原始简历（唯一事实来源）：
---
${resumeText}
---`;
}

function parseTailorResult(responseText) {
  const normalizedText = (`{${responseText}`).replace(/```(?:json)?/gi, '');
  const firstBrace = normalizedText.indexOf('{');
  const lastBrace = normalizedText.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || firstBrace > lastBrace) {
    throw new Error('invalid-tailor-json');
  }

  const result = JSON.parse(normalizedText.slice(firstBrace, lastBrace + 1));
  if (
    !result
    || typeof result.tailoredResume !== 'string'
    || typeof result.coverLetter !== 'string'
    || !Array.isArray(result.changeNotes)
    || !result.changeNotes.every((note) => typeof note === 'string')
  ) {
    throw new Error('invalid-tailor-result');
  }

  return {
    tailoredResume: result.tailoredResume,
    coverLetter: result.coverLetter,
    changeNotes: result.changeNotes,
  };
}

function parseTailorPart(responseText, field) {
  const normalizedText = (`{${responseText}`).replace(/```(?:json)?/gi, '');
  const firstBrace = normalizedText.indexOf('{');
  const lastBrace = normalizedText.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || firstBrace > lastBrace) throw new Error('invalid-tailor-json');
  const result = JSON.parse(normalizedText.slice(firstBrace, lastBrace + 1));
  if (!result || typeof result[field] !== 'string' || !Array.isArray(result.changeNotes) || !result.changeNotes.every((note) => typeof note === 'string')) {
    throw new Error('invalid-tailor-result');
  }
  return { [field]: result[field], changeNotes: result.changeNotes };
}

export async function tailor({ jdText, resumeText }) {
  return requestClaudeJson(createTailorPrompt(jdText, resumeText), parseTailorResult);
}

export async function tailorResume({ jdText, resumeText }) {
  return requestClaudeJson(createTailorResumePrompt(jdText, resumeText), (text) => parseTailorPart(text, 'tailoredResume'), { timeoutMs: TAILOR_TIMEOUT_MS });
}

export async function tailorCover({ jdText, resumeText }) {
  return requestClaudeJson(createTailorCoverPrompt(jdText, resumeText), (text) => parseTailorPart(text, 'coverLetter'), { timeoutMs: TAILOR_TIMEOUT_MS });
}

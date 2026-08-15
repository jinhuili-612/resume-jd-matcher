const moduleWeights = [
  { name: '技能匹配', weight: 40 },
  { name: '经验匹配', weight: 30 },
  { name: '关键词覆盖', weight: 20 },
  { name: '教育匹配', weight: 10 },
];

function createPrompt(jdText, resumeText) {
  return `你是一名简历优化专家。请对以下岗位描述（JD）和简历进行匹配分析。

只返回纯 JSON，不要加任何 Markdown 代码块或解释文字。返回内容必须是一个可被 JSON.parse 直接解析的 JSON 对象，结构严格如下：
{
  "matchScore": 0 到 100 的整数,
  "summary": "不超过 40 字的中文一句话总评，概括最关键的匹配亮点或最大短板",
  "learningPaths": [
    {
      "skill": "强化学习",
      "path": "从公开课入门，先搞懂 MDP 与 Q-learning，再用 Gymnasium 跑通一个小项目。"
    }
  ],
  "modules": [
    { "name": "技能匹配", "weight": 40, "score": 0 到 100 的整数, "comment": "中文点评" },
    { "name": "经验匹配", "weight": 30, "score": 0 到 100 的整数, "comment": "中文点评" },
    { "name": "关键词覆盖", "weight": 20, "score": 0 到 100 的整数, "comment": "中文点评" },
    { "name": "教育匹配", "weight": 10, "score": 0 到 100 的整数, "comment": "中文点评" }
  ],
  "missingKeywords": ["JD 中出现但简历缺失的关键词"],
  "suggestions": [
    {
      "original": "简历中的原句",
      "improved": "改写后的句子",
      "reason": "改写理由"
    }
  ]
}

modules 必须严格按上面的名称、顺序和权重返回且恰好四项。逐项按以下统一标尺打整数分：90–100 表示高度匹配且有明确证据，75–89 表示主要要求匹配，60–74 表示部分匹配但有明显缺口，40–59 表示匹配较弱，0–39 表示基本不匹配或简历中无证据。技能匹配看 JD 要求的技术与能力，经验匹配看年限、领域、职责和成果，关键词覆盖按 JD 关键要求在简历中的实际覆盖程度评分，教育匹配看学历、专业及资质（JD 未提出教育要求时计 100 分）。每项 comment 必须用中文说明得分依据与主要缺口，不得凭空推断简历未写明的能力。

matchScore 必须严格按公式 Math.round(技能匹配.score × 40% + 经验匹配.score × 30% + 关键词覆盖.score × 20% + 教育匹配.score × 10%) 计算，不能凭整体印象另行打分，确保总分与模块分完全自洽。

语言规则：无论 JD 和简历使用中文还是英文，summary 一律用中文书写且不超过 40 字；modules 中每一项的 comment 一律用中文书写；suggestions 中每一项的 reason 一律用中文书写；learningPaths 中的 path 一律用中文书写；missingKeywords 和 learningPaths.skill 中的技术名词保留原文（例如 Kubernetes）；improved 改写句子必须与简历使用相同语言，英文简历请输出英文改写句，中文简历请输出中文改写句。

必须返回非空的 learningPaths 数组，且必须包含 3–5 项。针对最关键的 3–5 个缺失技能或能力各给一条中文入门路径；若明显缺失不足 3 项，则补充最值得继续深化的相关能力。每条 path 用 1–3 句给出中文探索性入门建议：包含学习方向、应先理解的关键概念，以及可尝试的学习方式或小练习；不要编造具体课程、证书或资源链接。

岗位描述（JD）：
---
${jdText}
---

简历：
---
${resumeText}
---`;
}

function parseAnalysis(responseText) {
  const normalizedText = (`{${responseText}`).replace(/```(?:json)?/gi, '');
  const firstBrace = normalizedText.indexOf('{');
  const lastBrace = normalizedText.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || firstBrace > lastBrace) {
    throw new Error('invalid-claude-json');
  }

  const analysis = JSON.parse(normalizedText.slice(firstBrace, lastBrace + 1));

  if (Array.isArray(analysis.modules)) {
    const weightedModules = moduleWeights.map(({ name, weight }) => {
      const module = analysis.modules.find((item) => item?.name === name);
      const score = module && Number.isFinite(module.score) ? Math.min(100, Math.max(0, Math.round(module.score))) : null;
      return score === null ? null : { ...module, name, weight, score };
    });

    if (weightedModules.every(Boolean)) {
      analysis.modules = weightedModules;
      analysis.matchScore = Math.round(
        weightedModules.reduce((total, module) => total + module.score * module.weight, 0) / 100,
      );
    }
  }

  return analysis;
}

export async function requestClaudeJson(prompt, parseResponse, { timeoutMs } = {}) {
  const apiKey = process.env.CLAUDE_API_KEY;

  if (!apiKey) {
    const error = new Error('missing-api-key');
    error.statusCode = 500;
    throw error;
  }

  let lastError;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const controller = timeoutMs ? new AbortController() : null;
      const timeout = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : null;
      let response;
      try {
        response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: 'claude-haiku-4-5-20251001',
            max_tokens: 4096,
            temperature: 0,
            messages: [
              { role: 'user', content: prompt },
              { role: 'assistant', content: '{' },
            ],
          }),
          signal: controller?.signal,
        });
      } finally {
        if (timeout) clearTimeout(timeout);
      }

      if (!response.ok) {
        throw new Error('claude-request-failed');
      }

      const responseData = await response.json();
      const responseText = responseData.content?.[0]?.text;

      if (!responseText) {
        throw new Error('invalid-claude-response');
      }

      return parseResponse(responseText);
    } catch (error) {
      if (error?.name === 'AbortError') {
        const timeoutError = new Error('claude-request-timeout');
        timeoutError.statusCode = 504;
        lastError = timeoutError;
        continue;
      }
      lastError = error;
    }
  }

  lastError.statusCode = lastError.statusCode || 502;
  throw lastError;
}

export async function analyzeWithClaude(jdText, resumeText) {
  return requestClaudeJson(createPrompt(jdText, resumeText), parseAnalysis);
}

export async function chatWithClaude(messages) {
  const apiKey = process.env.CLAUDE_API_KEY;

  if (!apiKey) {
    const error = new Error('missing-api-key');
    error.statusCode = 500;
    throw error;
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 4096,
        temperature: 0,
        messages,
      }),
    });

    if (!response.ok) {
      throw new Error('claude-request-failed');
    }

    const responseData = await response.json();
    const reply = responseData.content?.find((item) => item?.type === 'text')?.text;
    if (!reply) {
      throw new Error('invalid-claude-response');
    }

    return reply;
  } catch (error) {
    error.statusCode = error.statusCode || 502;
    throw error;
  }
}

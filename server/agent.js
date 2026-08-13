function createTailorPrompt(jdText, resumeText) {
  return `你是一名严谨的求职材料编辑。请根据岗位描述和候选人的原始简历，生成定制简历与求职信。

绝对铁律：只能使用“原始简历”中明确写出的真实事实。严禁编造、推断或补全任何未写明的经历、技能、职责、项目、业绩数字、年限、学历、证书、公司、职位或个人信息。若 JD 要求而简历没有证据，不得把它写进定制简历或求职信。你只可以重排原始信息、突出 JD 相关内容、压缩无关内容和优化原有表述，不得改变事实含义。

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

export async function tailorWithClaude(jdText, resumeText) {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) {
    const error = new Error('missing-api-key');
    error.statusCode = 500;
    throw error;
  }

  const prompt = createTailorPrompt(jdText, resumeText);
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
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
          messages: [
            { role: 'user', content: prompt },
            { role: 'assistant', content: '{' },
          ],
        }),
      });
      if (!response.ok) throw new Error('claude-request-failed');
      const responseData = await response.json();
      const responseText = responseData.content?.[0]?.text;
      if (!responseText) throw new Error('invalid-claude-response');
      return parseTailorResult(responseText);
    } catch (error) {
      lastError = error;
    }
  }

  lastError.statusCode = lastError.statusCode || 502;
  throw lastError;
}

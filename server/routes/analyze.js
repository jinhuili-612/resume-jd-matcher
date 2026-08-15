import { Router } from 'express';
import { analyzeWithClaude } from '../claude.js';
import { createJobKey } from '../jobsource/index.js';
import { upsertJobRecord } from '../records.js';
import { createHash } from 'node:crypto';

const router = Router();

router.post('/analyze', async (req, res) => {
  const { jdText, resumeText, title = '', company = '', location = '', jobUrl = null, isSearchPage = false, jobKey = '' } = req.body ?? {};

  if (typeof jdText !== 'string' || typeof resumeText !== 'string' || !jdText.trim() || !resumeText.trim()) {
    return res.status(400).json({ error: '请提供岗位描述和简历文本。' });
  }

  try {
    const analysis = await analyzeWithClaude(jdText.trim(), resumeText.trim());
    const normalizedTitle = typeof title === 'string' ? title.trim() : '';
    const normalizedCompany = typeof company === 'string' ? company.trim() : '';
    const recordKey = typeof jobKey === 'string' && jobKey.trim()
      ? jobKey.trim()
      : (normalizedTitle || normalizedCompany
        ? createJobKey(normalizedTitle, normalizedCompany)
        : `manual:${createHash('sha256').update(jdText.trim()).digest('hex').slice(0, 24)}`);
    await upsertJobRecord(recordKey, {
      title: normalizedTitle, company: normalizedCompany, location: typeof location === 'string' ? location.trim() : '',
      jobUrl: typeof jobUrl === 'string' ? jobUrl.trim() : null, isSearchPage: Boolean(isSearchPage), jdText: jdText.trim(),
      matchScore: Number.isFinite(analysis.matchScore) ? analysis.matchScore : null,
      matchDetail: analysis, analyzedAt: new Date().toISOString(),
    });
    return res.json(analysis);
  } catch (error) {
    if (error.message === 'missing-api-key') {
      return res.status(500).json({ error: '服务器未配置 Claude API Key。' });
    }

    return res.status(error.statusCode || 502).json({ error: '分析服务暂时不可用，请稍后重试。' });
  }
});

export default router;

import { Router } from 'express';
import { analyzeWithClaude } from '../claude.js';

const router = Router();

router.post('/analyze', async (req, res) => {
  const { jdText, resumeText } = req.body ?? {};

  if (typeof jdText !== 'string' || typeof resumeText !== 'string' || !jdText.trim() || !resumeText.trim()) {
    return res.status(400).json({ error: '请提供岗位描述和简历文本。' });
  }

  try {
    const analysis = await analyzeWithClaude(jdText.trim(), resumeText.trim());
    return res.json(analysis);
  } catch (error) {
    if (error.message === 'missing-api-key') {
      return res.status(500).json({ error: '服务器未配置 Claude API Key。' });
    }

    return res.status(error.statusCode || 502).json({ error: '分析服务暂时不可用，请稍后重试。' });
  }
});

export default router;

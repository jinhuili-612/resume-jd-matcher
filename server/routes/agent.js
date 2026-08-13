import { Router } from 'express';
import { tailorWithClaude } from '../agent.js';

const router = Router();

router.post('/agent/tailor', async (req, res) => {
  const { jdText, resumeText } = req.body ?? {};
  if (
    typeof jdText !== 'string' || !jdText.trim() || jdText.length > 500000
    || typeof resumeText !== 'string' || !resumeText.trim() || resumeText.length > 500000
  ) {
    return res.status(400).json({ error: '请提供有效的岗位描述和真实简历文本。' });
  }

  try {
    const result = await tailorWithClaude(jdText.trim(), resumeText.trim());
    return res.json(result);
  } catch (error) {
    if (error.message === 'missing-api-key') {
      return res.status(500).json({ error: '服务器未配置 Claude API Key。' });
    }
    return res.status(error.statusCode || 502).json({ error: '定制材料服务暂时不可用，请稍后重试。' });
  }
});

export default router;

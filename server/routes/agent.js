import { Router } from 'express';
import { tailor } from '../agent.js';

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
    const result = await tailor({ jdText: jdText.trim(), resumeText: resumeText.trim() });
    return res.json(result);
  } catch (error) {
    console.error('tailor failed:', error);
    return res.status(500).json({ error: '生成定制材料失败，请稍后重试。' });
  }
});

export default router;

import { Router } from 'express';
import { tailor, tailorCover, tailorResume } from '../agent.js';

const router = Router();

function validTailorInput(body) {
  const { jdText, resumeText } = body ?? {};
  return typeof jdText === 'string' && jdText.trim() && jdText.length <= 500000
    && typeof resumeText === 'string' && resumeText.trim() && resumeText.length <= 500000;
}

function tailorInput(body) {
  return { jdText: body.jdText.trim(), resumeText: body.resumeText.trim() };
}

router.post('/agent/tailor', async (req, res) => {
  if (!validTailorInput(req.body)) {
    return res.status(400).json({ error: '请提供有效的岗位描述和真实简历文本。' });
  }

  try {
    const result = await tailor(tailorInput(req.body));
    return res.json(result);
  } catch (error) {
    console.error('tailor failed:', error);
    return res.status(500).json({ error: '生成定制材料失败，请稍后重试。' });
  }
});

router.post('/agent/tailor-resume', async (req, res) => {
  if (!validTailorInput(req.body)) return res.status(400).json({ error: '请提供有效的岗位描述和真实简历文本。' });
  try {
    return res.json(await tailorResume(tailorInput(req.body)));
  } catch (error) {
    console.error('tailor resume failed:', error);
    return res.status(error?.statusCode || 500).json({ error: '生成定制简历失败，请稍后重试。' });
  }
});

router.post('/agent/tailor-cover', async (req, res) => {
  if (!validTailorInput(req.body)) return res.status(400).json({ error: '请提供有效的岗位描述和真实简历文本。' });
  try {
    return res.json(await tailorCover(tailorInput(req.body)));
  } catch (error) {
    console.error('tailor cover failed:', error);
    return res.status(error?.statusCode || 500).json({ error: '生成求职信失败，请稍后重试。' });
  }
});

export default router;

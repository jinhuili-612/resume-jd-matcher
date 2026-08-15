import { Router } from 'express';
import { getProfile, saveProfile } from '../data/repo.js';

const router = Router();

router.get('/profile', async (_req, res) => {
  try {
    return res.json(await getProfile());
  } catch {
    return res.status(500).json({ error: '读取我的简历失败，请稍后重试。' });
  }
});

router.put('/profile', async (req, res) => {
  const { resumeText } = req.body ?? {};
  if (typeof resumeText !== 'string' || !resumeText.trim() || resumeText.length > 500000) {
    return res.status(400).json({ error: '请提供有效的简历文本后再保存。' });
  }

  try {
    const profile = { resumeText: resumeText.trim(), updatedAt: new Date().toISOString() };
    await saveProfile(profile);
    return res.json(profile);
  } catch {
    return res.status(500).json({ error: '保存我的简历失败，请稍后重试。' });
  }
});

export default router;

import { Router } from 'express';
import { fetchRenderedText } from '../browser.js';

const router = Router();

router.post('/fetch-job', async (req, res) => {
  const { url } = req.body ?? {};
  let jobUrl;

  if (typeof url !== 'string' || !url.trim()) {
    return res.status(400).json({ error: '请输入岗位链接。' });
  }

  try {
    jobUrl = new URL(url.trim());
  } catch {
    return res.status(400).json({ error: '岗位链接格式不正确，请输入完整的 http 或 https 链接。' });
  }

  if (!['http:', 'https:'].includes(jobUrl.protocol)) {
    return res.status(400).json({ error: '岗位链接仅支持 http 或 https 地址。' });
  }

  try {
    const { title, text } = await fetchRenderedText(jobUrl.href);
    if (text.length < 80) {
      return res.status(422).json({ error: '未能从该页面提取到完整岗位正文，请手动粘贴 JD 文本。' });
    }

    return res.json({ title, text, url: url.trim() });
  } catch (error) {
    return res.status(error?.statusCode || 502).json({
      error: error?.message || '抓取岗位页面失败，请确认链接可公开访问，或手动粘贴 JD 文本。',
    });
  }
});

export default router;

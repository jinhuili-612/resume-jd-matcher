import { Router } from 'express';
import { fetchRenderedText } from '../browser.js';

const router = Router();

function needsManual() {
  return { jdText: null, needManual: true };
}

function looksLikeSearchPage(url) {
  const pathAndQuery = `${url.pathname}${url.search}`.toLowerCase();
  return /(?:\/search(?:\/|$)|[?&](?:q|query|keyword|keywords)=|\/jobs?\/?$)/.test(pathAndQuery);
}

router.post('/agent/resolve-jd', async (req, res) => {
  const { jobUrl } = req.body ?? {};
  if (typeof jobUrl !== 'string' || !jobUrl.trim()) return res.json(needsManual());

  let url;
  try {
    url = new URL(jobUrl.trim());
  } catch {
    return res.json(needsManual());
  }
  if (!['http:', 'https:'].includes(url.protocol) || looksLikeSearchPage(url)) return res.json(needsManual());

  try {
    const { text } = await fetchRenderedText(url.href);
    if (!text || text.length < 80) return res.json(needsManual());
    return res.json({ jdText: text, needManual: false });
  } catch {
    return res.json(needsManual());
  }
});

export default router;

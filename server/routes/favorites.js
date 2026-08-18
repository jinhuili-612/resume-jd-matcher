import { Router } from 'express';
import { LOCAL_USER_ID, listJobRecords } from '../data/repo.js';
import { deleteJobRecord, upsertJobRecord } from '../records.js';
import { createJobKey } from '../jobsource/index.js';

const router = Router();

function asFavorite(record) {
  return {
    id: record.jobKey,
    jobKey: record.jobKey,
    createdAt: record.favoritedAt || record.createdAt,
    jobTitle: record.title || record.name || '未命名岗位',
    company: record.company || '',
    jobUrl: record.jobUrl || '',
    jdText: record.jdText || '',
    matchScore: record.matchScore,
    summary: record.matchDetail?.summary || '',
    analysis: record.matchDetail || {},
  };
}

router.get('/favorites', async (_req, res) => {
  try {
    const records = await listJobRecords(LOCAL_USER_ID);
    return res.json(records.filter((record) => record.favorited).map(asFavorite)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  } catch { return res.status(500).json({ error: '读取收藏夹失败，请稍后重试。' }); }
});

// Kept for clients from earlier versions; it now writes only JobRecord.
router.post('/favorites', async (req, res) => {
  const favorite = req.body ?? {};
  if (typeof favorite.jobTitle !== 'string' || typeof favorite.jdText !== 'string' || !favorite.jdText.trim()) {
    return res.status(400).json({ error: '收藏内容不完整，无法保存。' });
  }
  try {
    const company = typeof favorite.company === 'string' ? favorite.company.trim() : '';
    const jobKey = typeof favorite.jobKey === 'string' && favorite.jobKey.trim()
      ? favorite.jobKey.trim() : createJobKey(favorite.jobTitle.trim(), company);
    const record = await upsertJobRecord(jobKey, {
      title: favorite.jobTitle.trim(), company, jobUrl: typeof favorite.jobUrl === 'string' ? favorite.jobUrl.trim() || null : null,
      jdText: favorite.jdText.trim(), favorited: true,
    }, LOCAL_USER_ID);
    return res.status(201).json(asFavorite(record));
  } catch { return res.status(500).json({ error: '保存收藏失败，请稍后重试。' }); }
});

router.patch('/favorites/:jobKey', async (req, res) => {
  const { jobTitle } = req.body ?? {};
  if (typeof jobTitle !== 'string' || !jobTitle.trim() || jobTitle.trim().length > 200) return res.status(400).json({ error: '岗位标题不能为空，且不能超过 200 个字符。' });
  try { return res.json(asFavorite(await upsertJobRecord(req.params.jobKey, { title: jobTitle.trim(), name: jobTitle.trim() }, LOCAL_USER_ID))); }
  catch { return res.status(500).json({ error: '更新岗位标题失败，请稍后重试。' }); }
});

router.delete('/favorites/:jobKey', async (req, res) => {
  try { await deleteJobRecord(req.params.jobKey, LOCAL_USER_ID); return res.json({ ok: true }); }
  catch { return res.status(500).json({ error: '删除收藏失败，请稍后重试。' }); }
});

export default router;

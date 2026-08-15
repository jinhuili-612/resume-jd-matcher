import { Router } from 'express';
import { LOCAL_USER_ID, listJobRecords } from '../data/repo.js';
import { RECORD_FIELDS, deleteJobAnalysisHistory, deleteJobRecord, upsertJobRecord } from '../records.js';

const router = Router();

function filterBoard(records, board) {
  if (board === '匹配历史') return records.filter((record) => Array.isArray(record.analysisHistory) && record.analysisHistory.length > 0);
  if (board === '收藏') return records.filter((record) => record.favorited);
  if (board === '进行中') return records.filter((record) => record.stage !== '待投');
  return records;
}

router.get('/records', async (req, res) => {
  try { return res.json(filterBoard(await listJobRecords(LOCAL_USER_ID), req.query.board)); }
  catch { return res.status(500).json({ error: '读取岗位记录失败，请稍后重试。' }); }
});

router.get('/records/:jobKey', async (req, res) => {
  try {
    const record = (await listJobRecords(LOCAL_USER_ID)).find((item) => item.jobKey === req.params.jobKey);
    if (!record) return res.status(404).json({ error: '未找到该岗位记录。' });
    return res.json({ ...record, analysisHistory: Array.isArray(record.analysisHistory) ? record.analysisHistory : [] });
  } catch {
    return res.status(500).json({ error: '读取岗位记录失败，请稍后重试。' });
  }
});

router.post('/records/:jobKey', async (req, res) => {
  try { return res.status(201).json(await upsertJobRecord(req.params.jobKey, req.body ?? {}, LOCAL_USER_ID)); }
  catch (error) { return res.status(400).json({ error: error.message === 'invalid-stage' ? '请提供有效的岗位阶段。' : '请提供有效的岗位记录。' }); }
});

router.patch('/records/:jobKey', async (req, res) => {
  const updates = req.body ?? {};
  if (!updates || typeof updates !== 'object' || !Object.keys(updates).some((field) => RECORD_FIELDS.has(field))) return res.status(400).json({ error: '请提供有效的岗位记录更新内容。' });
  try { return res.json(await upsertJobRecord(req.params.jobKey, updates, LOCAL_USER_ID)); }
  catch (error) { return res.status(400).json({ error: error.message === 'invalid-stage' ? '请提供有效的岗位阶段。' : '更新岗位记录失败，请检查输入。' }); }
});

router.delete('/records/:jobKey/history/:id', async (req, res) => {
  try {
    const record = await deleteJobAnalysisHistory(req.params.jobKey, req.params.id, LOCAL_USER_ID);
    if (!record) return res.status(404).json({ error: '未找到该次匹配历史。' });
    return res.json({ ok: true, record });
  } catch { return res.status(500).json({ error: '删除匹配历史失败，请稍后重试。' }); }
});

router.delete('/records/:jobKey', async (req, res) => {
  try { await deleteJobRecord(req.params.jobKey, LOCAL_USER_ID); return res.json({ ok: true }); }
  catch { return res.status(500).json({ error: '删除岗位记录失败，请稍后重试。' }); }
});

export default router;

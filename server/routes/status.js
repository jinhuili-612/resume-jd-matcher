import { Router } from 'express';
import { LOCAL_USER_ID, listJobRecords } from '../data/repo.js';
import { RECORD_STAGES, deleteJobRecord, upsertJobRecord } from '../records.js';

const router = Router();

router.get('/status', async (_req, res) => {
  try {
    return res.json(await listJobRecords(LOCAL_USER_ID));
  } catch (error) {
    console.error('list status failed:', error);
    return res.status(500).json({ error: '读取岗位状态失败，请稍后重试。' });
  }
});

router.put('/status/:jobKey', async (req, res) => {
  const jobKey = req.params.jobKey?.trim();
  const { stage, note, draftId } = req.body ?? {};
  if (!jobKey || (stage !== undefined && !RECORD_STAGES.has(stage)) || (note !== undefined && (typeof note !== 'string' && note !== null)) || (draftId !== undefined && (typeof draftId !== 'string' && draftId !== null))) {
    return res.status(400).json({ error: '请提供有效的岗位状态。' });
  }

  try {
    if (stage === undefined && note === undefined && draftId === undefined) return res.status(400).json({ error: '请提供有效的岗位状态。' });
    if (!stage && !(await listJobRecords(LOCAL_USER_ID)).some((record) => record.jobKey === jobKey)) {
      return res.status(400).json({ error: '新建岗位状态时请选择有效阶段。' });
    }
    return res.json(await upsertJobRecord(jobKey, { stage, note, draftId }, LOCAL_USER_ID));
  } catch (error) {
    console.error('save status failed:', error);
    return res.status(500).json({ error: '保存岗位状态失败，请稍后重试。' });
  }
});

router.delete('/status/:jobKey', async (req, res) => {
  const jobKey = req.params.jobKey?.trim();
  if (!jobKey) return res.status(400).json({ error: '请提供有效的岗位标识。' });

  try {
    await deleteJobRecord(jobKey, LOCAL_USER_ID);
    return res.json({ ok: true });
  } catch (error) {
    console.error('delete status failed:', error);
    return res.status(500).json({ error: '移出岗位追踪失败，请稍后重试。' });
  }
});

export default router;

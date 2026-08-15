import { Router } from 'express';
import { LOCAL_USER_ID, listStatuses, saveStatuses } from '../data/repo.js';

const router = Router();
const stages = new Set(['待投', '已投', '笔试OA', '一面', '二面', '终面', 'Offer', '已拒', '已结束']);

router.get('/status', async (_req, res) => {
  try {
    return res.json(await listStatuses(LOCAL_USER_ID));
  } catch (error) {
    console.error('list status failed:', error);
    return res.status(500).json({ error: '读取岗位状态失败，请稍后重试。' });
  }
});

router.put('/status/:jobKey', async (req, res) => {
  const jobKey = req.params.jobKey?.trim();
  const { stage, note, draftId } = req.body ?? {};
  if (!jobKey || (stage !== undefined && !stages.has(stage)) || (note !== undefined && (typeof note !== 'string' && note !== null)) || (draftId !== undefined && (typeof draftId !== 'string' && draftId !== null))) {
    return res.status(400).json({ error: '请提供有效的岗位状态。' });
  }

  try {
    const statuses = await listStatuses(LOCAL_USER_ID);
    const now = new Date().toISOString();
    let status = statuses.find((item) => item.jobKey === jobKey);
    if (!status) {
      if (!stages.has(stage)) return res.status(400).json({ error: '新建岗位状态时请选择有效阶段。' });
      status = { userId: LOCAL_USER_ID, jobKey, stage, history: [], draftId: null, note: '', updatedAt: now };
      statuses.push(status);
    }
    if (stage !== undefined && (status.stage !== stage || status.history.length === 0)) {
      status.stage = stage;
      status.history.push({ stage, at: now, note: typeof note === 'string' ? note.trim() : '' });
    }
    if (note !== undefined) status.note = note === null ? '' : note.trim();
    if (draftId !== undefined) status.draftId = draftId === null ? null : draftId.trim();
    status.updatedAt = now;
    await saveStatuses(statuses, LOCAL_USER_ID);
    return res.json(status);
  } catch (error) {
    console.error('save status failed:', error);
    return res.status(500).json({ error: '保存岗位状态失败，请稍后重试。' });
  }
});

router.delete('/status/:jobKey', async (req, res) => {
  const jobKey = req.params.jobKey?.trim();
  if (!jobKey) return res.status(400).json({ error: '请提供有效的岗位标识。' });

  try {
    const statuses = await listStatuses(LOCAL_USER_ID);
    await saveStatuses(statuses.filter((status) => status.jobKey !== jobKey), LOCAL_USER_ID);
    return res.json({ ok: true });
  } catch (error) {
    console.error('delete status failed:', error);
    return res.status(500).json({ error: '移出岗位追踪失败，请稍后重试。' });
  }
});

export default router;

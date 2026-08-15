import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { LOCAL_USER_ID, listDrafts, saveDrafts } from '../data/repo.js';

const router = Router();
const draftFields = ['jobKey', 'jobTitle', 'jobUrl', 'jdText', 'baseResumeId', 'tailoredResume', 'coverLetter'];
const editableFields = ['jobTitle', 'jobUrl', 'jdText', 'baseResumeId', 'tailoredResume', 'coverLetter'];

function isOptionalText(value) {
  return value === undefined || value === null || typeof value === 'string';
}

function validDraftInput(draft, { creating = false } = {}) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return false;
  if (!draftFields.every((field) => isOptionalText(draft[field]))) return false;
  if (!creating) return true;
  return ['jobKey', 'jobTitle', 'jdText', 'tailoredResume', 'coverLetter'].every(
    (field) => typeof draft[field] === 'string' && draft[field].trim(),
  );
}

function applyDraftFields(draft, update, fields) {
  for (const field of fields) {
    if (update[field] !== undefined) draft[field] = update[field] === null ? null : update[field].trim();
  }
}

router.get('/drafts', async (req, res) => {
  try {
    const drafts = await listDrafts(LOCAL_USER_ID);
    const jobKey = typeof req.query.jobKey === 'string' ? req.query.jobKey.trim() : '';
    return res.json(jobKey ? drafts.filter((draft) => draft.jobKey === jobKey) : drafts);
  } catch (error) {
    console.error('list drafts failed:', error);
    return res.status(500).json({ error: '读取草稿失败，请稍后重试。' });
  }
});

router.post('/drafts', async (req, res) => {
  if (!validDraftInput(req.body, { creating: true })) {
    return res.status(400).json({ error: '请提供有效的草稿内容和岗位标识。' });
  }
  try {
    const drafts = await listDrafts(LOCAL_USER_ID);
    const now = new Date().toISOString();
    const draft = {
      id: randomUUID(), userId: LOCAL_USER_ID, createdAt: now, updatedAt: now,
      jobKey: '', jobTitle: '', jobUrl: null, jdText: '', baseResumeId: null, tailoredResume: '', coverLetter: '',
    };
    applyDraftFields(draft, req.body, draftFields);
    drafts.push(draft);
    await saveDrafts(drafts, LOCAL_USER_ID);
    return res.status(201).json(draft);
  } catch (error) {
    console.error('create draft failed:', error);
    return res.status(500).json({ error: '保存草稿失败，请稍后重试。' });
  }
});

router.patch('/drafts/:id', async (req, res) => {
  if (!validDraftInput(req.body) || !editableFields.some((field) => req.body?.[field] !== undefined)) {
    return res.status(400).json({ error: '请提供有效的草稿更新内容。' });
  }
  try {
    const drafts = await listDrafts(LOCAL_USER_ID);
    const draft = drafts.find((item) => item.id === req.params.id);
    if (!draft) return res.status(404).json({ error: '未找到该草稿。' });
    applyDraftFields(draft, req.body, editableFields);
    draft.updatedAt = new Date().toISOString();
    await saveDrafts(drafts, LOCAL_USER_ID);
    return res.json(draft);
  } catch (error) {
    console.error('update draft failed:', error);
    return res.status(500).json({ error: '更新草稿失败，请稍后重试。' });
  }
});

router.delete('/drafts/:id', async (req, res) => {
  try {
    const drafts = await listDrafts(LOCAL_USER_ID);
    const remaining = drafts.filter((item) => item.id !== req.params.id);
    if (remaining.length === drafts.length) return res.status(404).json({ error: '未找到该草稿。' });
    await saveDrafts(remaining, LOCAL_USER_ID);
    return res.json({ ok: true });
  } catch (error) {
    console.error('delete draft failed:', error);
    return res.status(500).json({ error: '删除草稿失败，请稍后重试。' });
  }
});

export default router;

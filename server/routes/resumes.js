import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { listResumes, saveResumes } from '../data/repo.js';

const router = Router();

export async function initializeResumes() {
  return listResumes();
}

router.get('/resumes', async (_req, res) => {
  try {
    return res.json((await listResumes()).map((resume) => ({
      id: resume.id,
      name: resume.name || '未命名简历',
      text: resume.resumeText,
      isDefault: resume.isDefault,
      createdAt: resume.createdAt,
    })));
  } catch {
    return res.status(500).json({ error: '读取简历列表失败，请稍后重试。' });
  }
});

router.post('/resumes', async (req, res) => {
  const { name, resumeText } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || typeof resumeText !== 'string' || !resumeText.trim() || resumeText.length > 500000) {
    return res.status(400).json({ error: '请填写有效的简历名称和简历文本。' });
  }
  try {
    const resumes = await listResumes();
    const resume = { id: randomUUID(), name: name.trim(), resumeText: resumeText.trim(), isDefault: resumes.length === 0, createdAt: new Date().toISOString() };
    resumes.push(resume);
    await saveResumes(resumes);
    return res.status(201).json(resume);
  } catch {
    return res.status(500).json({ error: '新增简历失败，请稍后重试。' });
  }
});

router.patch('/resumes/:id', async (req, res) => {
  const { name, resumeText, isDefault } = req.body ?? {};
  if ((name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 100))
    || (resumeText !== undefined && (typeof resumeText !== 'string' || !resumeText.trim() || resumeText.length > 500000))
    || (isDefault !== undefined && typeof isDefault !== 'boolean')
    || (name === undefined && resumeText === undefined && isDefault === undefined)) {
    return res.status(400).json({ error: '请提供有效的简历更新内容。' });
  }
  try {
    const resumes = await listResumes();
    const index = resumes.findIndex((resume) => resume.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: '未找到该简历。' });
    if (isDefault) resumes.forEach((resume) => { resume.isDefault = false; });
    const resume = resumes[index];
    if (name !== undefined) resume.name = name.trim();
    if (resumeText !== undefined) resume.resumeText = resumeText.trim();
    if (isDefault !== undefined) resume.isDefault = isDefault;
    await saveResumes(resumes);
    return res.json(resume);
  } catch {
    return res.status(500).json({ error: '更新简历失败，请稍后重试。' });
  }
});

router.delete('/resumes/:id', async (req, res) => {
  try {
    const resumes = await listResumes();
    const index = resumes.findIndex((resume) => resume.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: '未找到该简历。' });
    resumes.splice(index, 1);
    if (resumes.length > 0 && !resumes.some((resume) => resume.isDefault)) resumes[0].isDefault = true;
    await saveResumes(resumes);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: '删除简历失败，请稍后重试。' });
  }
});

export default router;

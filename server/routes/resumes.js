import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.join(__dirname, '..', 'data');
const resumesFile = path.join(dataDirectory, 'resumes.json');
const legacyProfileFile = path.join(dataDirectory, 'profile.json');
const router = Router();

function isResume(resume) {
  return resume
    && typeof resume.id === 'string'
    && typeof resume.name === 'string'
    && typeof resume.resumeText === 'string'
    && typeof resume.isDefault === 'boolean'
    && typeof resume.createdAt === 'string';
}

async function writeResumes(resumes) {
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(resumesFile, `${JSON.stringify(resumes, null, 2)}\n`);
}

async function migrateLegacyProfile() {
  try {
    const legacy = JSON.parse(await readFile(legacyProfileFile, 'utf8'));
    if (typeof legacy?.resumeText !== 'string' || !legacy.resumeText.trim()) return [];
    return [{
      id: randomUUID(),
      name: '默认简历',
      resumeText: legacy.resumeText.trim(),
      isDefault: true,
      createdAt: typeof legacy.updatedAt === 'string' && legacy.updatedAt ? legacy.updatedAt : new Date().toISOString(),
    }];
  } catch {
    return [];
  }
}

async function readResumes() {
  await mkdir(dataDirectory, { recursive: true });
  try {
    const resumes = JSON.parse(await readFile(resumesFile, 'utf8'));
    if (!Array.isArray(resumes)) throw new Error('invalid-resumes');
    return resumes.filter(isResume);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const resumes = await migrateLegacyProfile();
    await writeResumes(resumes);
    return resumes;
  }
}

export async function initializeResumes() {
  return readResumes();
}

router.get('/resumes', async (_req, res) => {
  try {
    return res.json(await readResumes());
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
    const resumes = await readResumes();
    const resume = { id: randomUUID(), name: name.trim(), resumeText: resumeText.trim(), isDefault: resumes.length === 0, createdAt: new Date().toISOString() };
    resumes.push(resume);
    await writeResumes(resumes);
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
    const resumes = await readResumes();
    const index = resumes.findIndex((resume) => resume.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: '未找到该简历。' });
    if (isDefault) resumes.forEach((resume) => { resume.isDefault = false; });
    const resume = resumes[index];
    if (name !== undefined) resume.name = name.trim();
    if (resumeText !== undefined) resume.resumeText = resumeText.trim();
    if (isDefault !== undefined) resume.isDefault = isDefault;
    await writeResumes(resumes);
    return res.json(resume);
  } catch {
    return res.status(500).json({ error: '更新简历失败，请稍后重试。' });
  }
});

router.delete('/resumes/:id', async (req, res) => {
  try {
    const resumes = await readResumes();
    const index = resumes.findIndex((resume) => resume.id === req.params.id);
    if (index < 0) return res.status(404).json({ error: '未找到该简历。' });
    resumes.splice(index, 1);
    if (resumes.length > 0 && !resumes.some((resume) => resume.isDefault)) resumes[0].isDefault = true;
    await writeResumes(resumes);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: '删除简历失败，请稍后重试。' });
  }
});

export default router;

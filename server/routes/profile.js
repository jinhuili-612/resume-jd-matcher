import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.join(__dirname, '..', 'data');
const profileFile = path.join(dataDirectory, 'profile.json');
const router = Router();
const emptyProfile = { resumeText: '', updatedAt: '' };

async function readProfile() {
  await mkdir(dataDirectory, { recursive: true });
  try {
    const content = await readFile(profileFile, 'utf8');
    const profile = JSON.parse(content);
    if (typeof profile?.resumeText !== 'string' || typeof profile?.updatedAt !== 'string') {
      throw new Error('invalid-profile');
    }
    return profile;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await writeFile(profileFile, `${JSON.stringify(emptyProfile, null, 2)}\n`);
    return { ...emptyProfile };
  }
}

async function writeProfile(profile) {
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(profileFile, `${JSON.stringify(profile, null, 2)}\n`);
}

router.get('/profile', async (_req, res) => {
  try {
    return res.json(await readProfile());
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
    await writeProfile(profile);
    return res.json(profile);
  } catch {
    return res.status(500).json({ error: '保存我的简历失败，请稍后重试。' });
  }
});

export default router;

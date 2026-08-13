import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.join(__dirname, '..', 'data');
const favoritesFile = path.join(dataDirectory, 'favorites.json');
const router = Router();

async function readFavorites() {
  await mkdir(dataDirectory, { recursive: true });

  try {
    const content = await readFile(favoritesFile, 'utf8');
    const favorites = JSON.parse(content);
    return Array.isArray(favorites) ? favorites : [];
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }

    await writeFile(favoritesFile, '[]\n');
    return [];
  }
}

async function writeFavorites(favorites) {
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(favoritesFile, `${JSON.stringify(favorites, null, 2)}\n`);
}

function sortByCreatedAt(favorites) {
  return [...favorites].sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
}

router.get('/favorites', async (_req, res) => {
  try {
    return res.json(sortByCreatedAt(await readFavorites()));
  } catch {
    return res.status(500).json({ error: '读取收藏夹失败，请稍后重试。' });
  }
});

router.post('/favorites', async (req, res) => {
  const favorite = req.body ?? {};
  const { jobTitle, jobUrl, jdText, matchScore, summary, analysis } = favorite;

  if (
    typeof jobTitle !== 'string' ||
    typeof jobUrl !== 'string' ||
    typeof jdText !== 'string' ||
    !jdText.trim() ||
    !Number.isFinite(matchScore) ||
    typeof summary !== 'string' ||
    !analysis ||
    typeof analysis !== 'object' ||
    Array.isArray(analysis)
  ) {
    return res.status(400).json({ error: '收藏内容不完整，无法保存。' });
  }

  try {
    const favorites = await readFavorites();
    const requestedId = typeof favorite.id === 'string' && favorite.id.trim() ? favorite.id : '';
    const requestedCreatedAt = typeof favorite.createdAt === 'string' ? Date.parse(favorite.createdAt) : Number.NaN;
    const savedFavorite = {
      id: requestedId && !favorites.some((item) => item.id === requestedId) ? requestedId : randomUUID(),
      createdAt: Number.isNaN(requestedCreatedAt) ? new Date().toISOString() : favorite.createdAt,
      jobTitle: jobTitle.trim(),
      jobUrl: jobUrl.trim(),
      jdText: jdText.trim(),
      matchScore,
      summary: summary.trim(),
      analysis,
    };
    favorites.push(savedFavorite);
    await writeFavorites(favorites);
    return res.status(201).json(savedFavorite);
  } catch {
    return res.status(500).json({ error: '保存收藏失败，请稍后重试。' });
  }
});

router.patch('/favorites/:id', async (req, res) => {
  const { jobTitle } = req.body ?? {};
  if (typeof jobTitle !== 'string' || !jobTitle.trim() || jobTitle.trim().length > 200) {
    return res.status(400).json({ error: '岗位标题不能为空，且不能超过 200 个字符。' });
  }

  try {
    const favorites = await readFavorites();
    const favorite = favorites.find((item) => item.id === req.params.id);
    if (!favorite) return res.status(404).json({ error: '未找到该收藏项。' });
    favorite.jobTitle = jobTitle.trim();
    await writeFavorites(favorites);
    return res.json(favorite);
  } catch {
    return res.status(500).json({ error: '更新岗位标题失败，请稍后重试。' });
  }
});

router.delete('/favorites/:id', async (req, res) => {
  try {
    const favorites = await readFavorites();
    const remainingFavorites = favorites.filter((favorite) => favorite.id !== req.params.id);

    if (remainingFavorites.length === favorites.length) {
      return res.status(404).json({ error: '未找到该收藏项。' });
    }

    await writeFavorites(remainingFavorites);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: '删除收藏失败，请稍后重试。' });
  }
});

export default router;

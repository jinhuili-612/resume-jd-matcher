import { Router } from 'express';
import { PersonalRadarWarning, personalRadarSource } from '../jobsource/personalRadar.js';

const router = Router();

router.get('/jobs/sheets', async (_req, res) => {
  try {
    return res.json(await personalRadarSource.listSheets());
  } catch (error) {
    if (error instanceof PersonalRadarWarning) {
      return res.status(503).json({ error: error.message });
    }
    return res.status(500).json({ error: '读取岗位 sheet 列表失败，请稍后重试。' });
  }
});

router.get('/jobs', async (req, res) => {
  const { keywords = '', location = '', since = '', sheet = '' } = req.query;
  try {
    const jobs = await personalRadarSource.fetch({ keywords, location, sinceDate: since, sheet });
    return res.json(jobs);
  } catch (error) {
    if (error instanceof PersonalRadarWarning) {
      res.set('X-Jobs-Warning', error.message);
      return res.json([]);
    }
    return res.status(500).json({ error: '读取岗位列表失败，请稍后重试。' });
  }
});

export default router;

import { Router } from 'express';
import { LOCAL_USER_ID, listStatuses } from '../data/repo.js';
import { PersonalRadarWarning, personalRadarSource } from '../jobsource/personalRadar.js';

const router = Router();

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

router.get('/export', async (_req, res) => {
  try {
    const [jobs, statuses] = await Promise.all([
      personalRadarSource.fetch({}),
      listStatuses(LOCAL_USER_ID),
    ]);
    const statusesByKey = new Map(statuses.map((status) => [status.jobKey, status]));
    const headers = ['jobKey', '职位', '公司', '地点', '方向', '外资标记', '岗位链接', '来源', '首次出现', '阶段', '状态更新时间', '备注', '历史记录'];
    const rows = jobs.map((job) => {
      const status = statusesByKey.get(job.jobKey);
      return [
        job.jobKey, job.title, job.company, job.location, job.direction, job.foreignTag,
        job.jobUrl, job.source, job.firstSeenDate, status?.stage ?? '待投', status?.updatedAt ?? '',
        status?.note ?? '', Array.isArray(status?.history) ? JSON.stringify(status.history) : '',
      ];
    });
    statuses.filter((status) => !jobs.some((job) => job.jobKey === status.jobKey)).forEach((status) => {
      rows.push([
        status.jobKey, '', '', '', '', '', '', '', '', status.stage ?? '待投', status.updatedAt ?? '',
        status.note ?? '', Array.isArray(status.history) ? JSON.stringify(status.history) : '',
      ]);
    });
    const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="jobs-and-status.csv"',
      'Cache-Control': 'no-store',
    });
    return res.send(csv);
  } catch (error) {
    if (error instanceof PersonalRadarWarning) {
      return res.status(503).json({ error: error.message });
    }
    console.error('export failed:', error);
    return res.status(500).json({ error: '导出岗位与状态失败，请稍后重试。' });
  }
});

export default router;

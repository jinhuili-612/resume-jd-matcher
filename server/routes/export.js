import { Router } from 'express';
import XLSX from 'xlsx';
import { LOCAL_USER_ID, listJobRecords } from '../data/repo.js';
import { PersonalRadarWarning, personalRadarSource } from '../jobsource/personalRadar.js';

const router = Router();

function exportDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(new Date()).replaceAll('-', '');
}

function selectedJobKeys(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? new Set(parsed.filter((key) => typeof key === 'string' && key)) : null;
  } catch { return null; }
}

router.get('/export', async (req, res) => {
  try {
    const keys = selectedJobKeys(req.query.jobKeys);
    const [jobs, records] = await Promise.all([
      personalRadarSource.fetch({ sheet: typeof req.query.sheet === 'string' ? req.query.sheet : '' }),
      listJobRecords(LOCAL_USER_ID),
    ]);
    const recordsByKey = new Map(records.map((record) => [record.jobKey, record]));
    const headers = ['jobKey', '职位', '公司', '地点', '方向', '外资标记', '岗位链接', '来源', '首次出现', '阶段', '状态更新时间', '备注', '历史记录'];
    const rows = jobs.filter((job) => !keys || keys.has(job.jobKey)).map((job) => {
      const status = recordsByKey.get(job.jobKey);
      return [
        job.jobKey, job.title, job.company, job.location, job.direction, job.foreignTag,
        job.jobUrl, job.source, job.firstSeenDate, status?.stage ?? '待投', status?.updatedAt ?? '',
        status?.note ?? '', Array.isArray(status?.history) ? JSON.stringify(status.history) : '',
      ];
    });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...rows]), '岗位列');
    const filename = `岗位列_${exportDate()}.xlsx`;
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    });
    return res.send(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
  } catch (error) {
    if (error instanceof PersonalRadarWarning) {
      return res.status(503).json({ error: error.message });
    }
    console.error('export failed:', error);
    return res.status(500).json({ error: '导出岗位与状态失败，请稍后重试。' });
  }
});

export default router;

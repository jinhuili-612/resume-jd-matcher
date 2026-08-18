import XLSX from 'xlsx';
import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { JobSource, createJobKey } from './index.js';

const radarDirectory = '/Users/lijinhui/Documents/JOB/job radar';
const radarFilename = '求职雷达_每日更新.xlsx';
export const PERSONAL_SHEET_DEFAULT = '已筛选';
const personalSheetFallback = '岗位';
const headers = ['抓取日期', '来源', '方向', '职位', '公司', '公司性质', '城市/地点', '届别/经验', '薪资', '行业/规模', '状态', '备注/链接', '投递链接'];

export class PersonalRadarWarning extends Error {
  constructor(message) {
    super(message);
    this.name = 'PersonalRadarWarning';
  }
}

function toText(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function toIsoDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  const text = toText(value);
  if (!text) return '';
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function getCellLink(sheet, rowIndex, columnIndex) {
  const cell = sheet[XLSX.utils.encode_cell({ r: rowIndex - 1, c: columnIndex })];
  return typeof cell?.l?.Target === 'string' ? cell.l.Target : '';
}

function isSearchPage(label) {
  return toText(label).includes('搜索页');
}

function rowToJobItem(sheet, row, rowIndex, columnIndexes) {
  const values = Object.fromEntries(headers.map((header) => [header, row[columnIndexes.get(header)]]));
  const title = toText(values.职位);
  const company = toText(values.公司);
  const capturedDate = toIsoDate(values.抓取日期);
  const updatedDate = toIsoDate(row[columnIndexes.get('更新日期')]);
  // firstSeenDate is the source date exposed by the JobItem contract. When the
  // radar has refreshed a row, expose that newer date so consumers can sort and
  // display the job's effective update time without knowing Excel's schema.
  const firstSeenDate = updatedDate && (!capturedDate || new Date(updatedDate) > new Date(capturedDate))
    ? updatedDate
    : capturedDate;
  if (!title || !firstSeenDate) return null;

  const linkLabel = toText(values.投递链接);
  return {
    jobKey: createJobKey(title, company),
    title,
    company,
    location: toText(values['城市/地点']),
    jobUrl: getCellLink(sheet, rowIndex, columnIndexes.get('投递链接')),
    isSearchPage: isSearchPage(linkLabel),
    jdText: '',
    source: toText(values.来源) || 'radar',
    direction: toText(values.方向),
    foreignTag: toText(values.公司性质),
    firstSeenDate,
    rawExtra: {
      capturedDate,
      updatedDate,
      experience: toText(values['届别/经验']),
      salary: toText(values.薪资),
      industry: toText(values['行业/规模']),
      status: toText(values.状态),
      note: toText(values['备注/链接']),
      linkLabel,
      sheet: sheet.name,
    },
  };
}

function matchesFilters(job, { keywords, location, sinceDate }) {
  const keywordList = Array.isArray(keywords)
    ? keywords
    : toText(keywords).split(/[,，]/);
  const normalizedKeywords = keywordList.map((keyword) => toText(keyword).toLowerCase()).filter(Boolean);
  const haystack = `${job.title} ${job.company} ${job.direction} ${job.location}`.toLowerCase();
  if (normalizedKeywords.length > 0 && !normalizedKeywords.some((keyword) => haystack.includes(keyword))) return false;
  if (toText(location) && !job.location.toLowerCase().includes(toText(location).toLowerCase())) return false;
  if (toText(sinceDate)) {
    const since = new Date(sinceDate);
    if (!Number.isNaN(since.getTime()) && new Date(job.firstSeenDate) < since) return false;
  }
  return true;
}

export class PersonalRadarSource extends JobSource {
  constructor({ directory = radarDirectory, filename = radarFilename } = {}) {
    super();
    this.directory = directory;
    this.filename = filename;
  }

  async readWorkbook() {
    const filePath = path.join(this.directory, this.filename);
    try {
      const directoryEntries = await readdir(this.directory);
      if (directoryEntries.some((entry) => entry.startsWith('.~') && entry.endsWith('.xlsx'))) {
        throw new PersonalRadarWarning('雷达 Excel 正被占用，请关闭 Excel 后重试。');
      }
      await access(filePath);
    } catch (error) {
      if (error instanceof PersonalRadarWarning) throw error;
      throw new PersonalRadarWarning('未找到雷达 Excel，暂时无法读取个人岗位源。');
    }

    try {
      return XLSX.readFile(filePath, { cellDates: true });
    } catch {
      throw new PersonalRadarWarning('雷达 Excel 无法读取，请确认文件未损坏后重试。');
    }
  }

  async listSheets() {
    const workbook = await this.readWorkbook();
    return workbook.SheetNames;
  }

  async fetch({ keywords = [], location = '', sinceDate = '', sheet = '' } = {}) {
    const workbook = await this.readWorkbook();
    const requestedSheet = toText(sheet);
    const sheetName = requestedSheet || [PERSONAL_SHEET_DEFAULT, personalSheetFallback]
      .find((candidate) => workbook.Sheets[candidate]);
    if (!sheetName || !workbook.Sheets[sheetName]) {
      const message = requestedSheet
        ? `未找到「${requestedSheet}」sheet，请切换后重试。`
        : `未找到「${PERSONAL_SHEET_DEFAULT}」或「${personalSheetFallback}」sheet，暂时没有可展示的岗位。`;
      throw new PersonalRadarWarning(message);
    }

    const worksheet = workbook.Sheets[sheetName];
    const byJobKey = new Map();
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null, raw: true });
    const columnIndexes = new Map(rows[0].map((header, index) => [toText(header), index]));
    rows.slice(1).forEach((row, index) => {
      const job = rowToJobItem(worksheet, row, index + 2, columnIndexes);
      if (!job) return;
      const existing = byJobKey.get(job.jobKey);
      if (!existing || new Date(job.firstSeenDate) < new Date(existing.firstSeenDate)) {
        byJobKey.set(job.jobKey, job);
      }
    });
    return [...byJobKey.values()].filter((job) => matchesFilters(job, { keywords, location, sinceDate }));
  }
}

export const personalRadarSource = new PersonalRadarSource();

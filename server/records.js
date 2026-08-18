import { LOCAL_USER_ID, hasCompletedJobRecordsMigration, listFavorites, listJobRecords, listStatuses, markJobRecordsMigrationComplete, saveJobRecords } from './data/repo.js';
import { createJobKey, normalizeJobTitle } from './jobsource/index.js';
import { randomUUID } from 'node:crypto';

export const RECORD_STAGES = new Set(['待投', '已投', '笔试OA', '一面', '二面', '终面', 'Offer', '已拒', '已结束']);
export const RECORD_FIELDS = new Set(['name', 'title', 'company', 'location', 'jobUrl', 'isSearchPage', 'jdText', 'matchScore', 'matchDetail', 'analyzedAt', 'favorited', 'favoritedAt', 'stage', 'draftId', 'note']);

function text(value, fallback = '') { return typeof value === 'string' ? value.trim() : fallback; }
function optionalText(value) { return value === null ? null : text(value); }
function defaultName({ company, title }, now) {
  if (company && title) return `${company} - ${title}`;
  if (title) return title;
  return `未命名岗位 · ${new Date(now).toLocaleString('zh-CN')}`;
}

function newRecord(jobKey, updates, userId, now) {
  const title = text(updates.title);
  const company = text(updates.company);
  return {
    userId, jobKey, name: text(updates.name) || defaultName({ company, title }, now), title, company,
    location: text(updates.location), jobUrl: optionalText(updates.jobUrl), isSearchPage: Boolean(updates.isSearchPage),
    jdText: text(updates.jdText), matchScore: null, matchDetail: {}, analyzedAt: null, analysisHistory: [],
    favorited: false, favoritedAt: null, stage: '待投', history: [], draftId: null, note: '', createdAt: now, updatedAt: now,
  };
}

function ensureRecordCollections(record) {
  if (!Array.isArray(record.history)) record.history = [];
  if (!Array.isArray(record.analysisHistory)) record.analysisHistory = [];
  return record;
}

function legacyAnalysisEntry(record, fallbackAt) {
  if (!Number.isFinite(record?.matchScore)) return null;
  const output = record.matchDetail && typeof record.matchDetail === 'object' && !Array.isArray(record.matchDetail) ? record.matchDetail : {};
  return {
    id: randomUUID(),
    at: text(record.analyzedAt) || text(record.updatedAt) || text(record.createdAt) || fallbackAt,
    resumeId: null,
    resumeName: '旧记录·无明细',
    matchScore: Math.round(record.matchScore),
    matchDetail: Array.isArray(output.modules) ? output.modules : {},
    summary: text(output.summary),
    output: Object.keys(output).length ? output : null,
    legacyNoDetail: Object.keys(output).length === 0,
  };
}

function backfillAnalysisHistory(record, fallbackAt) {
  ensureRecordCollections(record);
  if (record.analysisHistory.length) return false;
  const entry = legacyAnalysisEntry(record, fallbackAt);
  if (!entry) return false;
  record.analysisHistory.push(entry);
  return true;
}

function ensureAnalysisHistoryIds(record) {
  ensureRecordCollections(record);
  let changed = false;
  record.analysisHistory.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    if (typeof item.id !== 'string' || !item.id.trim()) { item.id = randomUUID(); changed = true; }
    if (!item.output || typeof item.output !== 'object' || Array.isArray(item.output) || Object.keys(item.output).length === 0) {
      if (item.output !== null || item.resumeName !== '旧记录·无明细' || !item.legacyNoDetail) { item.output = null; item.resumeName = '旧记录·无明细'; item.legacyNoDetail = true; changed = true; }
    } else if (!text(item.resumeName) || item.resumeName === '历史匹配（简历未知）') {
      item.resumeName = '旧记录·无明细'; changed = true;
    }
  });
  return changed;
}

function dedupeAnalysisHistory(record) {
  ensureRecordCollections(record);
  const seen = new Set();
  const unique = record.analysisHistory.filter((item) => {
    const key = `${text(item?.at)}\u001f${item?.matchScore ?? ''}\u001f${text(item?.summary)}\u001f${JSON.stringify(item?.output ?? null)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (unique.length === record.analysisHistory.length) return false;
  record.analysisHistory = unique;
  return true;
}

function removeDuplicateLegacyAnalysisHistory(record) {
  ensureRecordCollections(record);
  let keptLegacyEntry = false;
  const entries = record.analysisHistory.filter((item) => {
    if (item?.resumeName !== '旧记录·无明细') return true;
    if (keptLegacyEntry) return false;
    keptLegacyEntry = true;
    return true;
  });
  if (entries.length === record.analysisHistory.length) return false;
  record.analysisHistory = entries;
  return true;
}

function refreshLatestAnalysis(record) {
  if (!record.analysisHistory.length) return;
  record.analysisHistory.sort((left, right) => new Date(left.at || 0) - new Date(right.at || 0));
  const latest = record.analysisHistory[record.analysisHistory.length - 1];
  record.matchScore = latest.matchScore;
  record.analyzedAt = latest.at;
  record.matchDetail = latest.output;
}

function applyUpdates(record, updates, now) {
  for (const field of RECORD_FIELDS) {
    if (updates[field] === undefined) continue;
    if (field === 'stage') {
      if (!RECORD_STAGES.has(updates.stage)) throw new Error('invalid-stage');
      if (record.stage !== updates.stage || record.history.length === 0) record.history.push({ stage: updates.stage, at: now, note: text(updates.note) });
      record.stage = updates.stage;
    } else if (field === 'favorited') {
      if (typeof updates.favorited !== 'boolean') throw new Error('invalid-favorited');
      record.favorited = updates.favorited;
      record.favoritedAt = updates.favorited ? (text(updates.favoritedAt) || now) : null;
    } else if (field === 'matchScore') {
      if (updates.matchScore !== null && (!Number.isFinite(updates.matchScore) || updates.matchScore < 0 || updates.matchScore > 100)) throw new Error('invalid-match-score');
      record.matchScore = updates.matchScore === null ? null : Math.round(updates.matchScore);
    } else if (field === 'matchDetail') {
      if (!updates.matchDetail || typeof updates.matchDetail !== 'object' || Array.isArray(updates.matchDetail)) throw new Error('invalid-match-detail');
      record.matchDetail = updates.matchDetail;
    } else if (field === 'isSearchPage') {
      if (typeof updates.isSearchPage !== 'boolean') throw new Error('invalid-search-page');
      record.isSearchPage = updates.isSearchPage;
    } else if (field === 'jobUrl' || field === 'favoritedAt' || field === 'draftId') {
      record[field] = optionalText(updates[field]);
    } else {
      if (typeof updates[field] !== 'string') throw new Error(`invalid-${field}`);
      record[field] = text(updates[field]);
    }
  }
  record.updatedAt = now;
  return record;
}

export async function upsertJobRecord(jobKey, updates = {}, userId = LOCAL_USER_ID) {
  if (typeof jobKey !== 'string' || !jobKey.trim()) throw new Error('invalid-job-key');
  const records = await listJobRecords(userId); const now = new Date().toISOString();
  let record = records.find((item) => item.jobKey === jobKey);
  if (!record) { record = newRecord(jobKey.trim(), updates, userId, now); records.push(record); }
  ensureRecordCollections(record);
  ensureAnalysisHistoryIds(record);
  applyUpdates(record, updates, now);
  await saveJobRecords(records, userId);
  return record;
}

export async function appendJobAnalysis(jobKey, updates, analysis, { resumeId = null, resumeName = '' } = {}, userId = LOCAL_USER_ID) {
  if (typeof jobKey !== 'string' || !jobKey.trim()) throw new Error('invalid-job-key');
  if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis)) throw new Error('invalid-analysis');
  const matchScore = Number.isFinite(analysis.matchScore) ? Math.round(analysis.matchScore) : null;
  if (matchScore === null || matchScore < 0 || matchScore > 100) throw new Error('invalid-match-score');

  const records = await listJobRecords(userId); const now = new Date().toISOString();
  let record = records.find((item) => item.jobKey === jobKey);
  if (!record) { record = newRecord(jobKey.trim(), updates, userId, now); records.push(record); }
  ensureRecordCollections(record);
  ensureAnalysisHistoryIds(record);
  record.analysisHistory.push({
    id: randomUUID(),
    at: now,
    resumeId: typeof resumeId === 'string' && resumeId.trim() ? resumeId.trim() : null,
    resumeName: text(resumeName) || '手动输入简历',
    matchScore,
    matchDetail: Array.isArray(analysis.modules) ? analysis.modules : {},
    summary: text(analysis.summary),
    output: analysis,
  });
  applyUpdates(record, { ...updates, matchScore, matchDetail: analysis, analyzedAt: now }, now);
  await saveJobRecords(records, userId);
  return record;
}

export async function migrateAnalysisHistoryAndDuplicateRecords(userId = LOCAL_USER_ID) {
  const records = await listJobRecords(userId); const now = new Date().toISOString(); let changed = false;
  records.forEach((record) => {
    if (backfillAnalysisHistory(record, now)) changed = true;
    if (ensureAnalysisHistoryIds(record)) changed = true;
    if (dedupeAnalysisHistory(record)) changed = true;
    if (removeDuplicateLegacyAnalysisHistory(record)) changed = true;
    if (record.analysisHistory.length) {
      const previousAt = record.analyzedAt; const previousScore = record.matchScore;
      refreshLatestAnalysis(record);
      if (record.analyzedAt !== previousAt || record.matchScore !== previousScore) changed = true;
    }
  });
  const survivors = [];
  for (const record of [...records].sort((left, right) => Number(Boolean(text(right.company))) - Number(Boolean(text(left.company))))) {
    const title = normalizeJobTitle(record.title);
    const duplicate = !text(record.company) && title && survivors.find((candidate) => text(candidate.company) && normalizeJobTitle(candidate.title) === title);
    if (!duplicate) { survivors.push(record); continue; }
    ensureRecordCollections(duplicate); ensureRecordCollections(record);
    duplicate.analysisHistory.push(...record.analysisHistory);
    duplicate.history.push(...record.history);
    duplicate.favorited ||= record.favorited;
    duplicate.favoritedAt ||= record.favoritedAt;
    if (duplicate.stage === '待投' && record.stage && record.stage !== '待投') duplicate.stage = record.stage;
    for (const field of ['name', 'location', 'jobUrl', 'jdText', 'draftId', 'note']) if (!duplicate[field] && record[field]) duplicate[field] = record[field];
    refreshLatestAnalysis(duplicate);
    duplicate.updatedAt = now;
    changed = true;
  }
  if (changed) await saveJobRecords(survivors, userId);
}

export async function deleteJobAnalysisHistory(jobKey, historyId, userId = LOCAL_USER_ID) {
  const records = await listJobRecords(userId);
  const record = records.find((item) => item.jobKey === jobKey);
  if (!record) return null;
  ensureRecordCollections(record);
  const remaining = record.analysisHistory.filter((item) => item?.id !== historyId);
  if (remaining.length === record.analysisHistory.length) return null;
  record.analysisHistory = remaining;
  if (remaining.length) refreshLatestAnalysis(record);
  else { record.matchScore = null; record.matchDetail = {}; record.analyzedAt = null; }
  record.updatedAt = new Date().toISOString();
  await saveJobRecords(records, userId);
  return record;
}

export async function deleteJobRecord(jobKey, userId = LOCAL_USER_ID) {
  const records = await listJobRecords(userId);
  await saveJobRecords(records.filter((record) => record.jobKey !== jobKey), userId);
}

export async function migrateLegacyStatuses(userId = LOCAL_USER_ID) {
  const [records, statuses] = await Promise.all([listJobRecords(userId), listStatuses(userId)]);
  const byKey = new Set(records.map((record) => record.jobKey));
  const now = new Date().toISOString(); let changed = false;
  statuses.forEach((status) => {
    if (!status?.jobKey || byKey.has(status.jobKey)) return;
    const stage = RECORD_STAGES.has(status.stage) ? status.stage : '待投';
    const updatedAt = text(status.updatedAt) || now;
    records.push({
      ...newRecord(status.jobKey, {}, userId, updatedAt), stage,
      history: Array.isArray(status.history) ? status.history.filter((item) => item && RECORD_STAGES.has(item.stage) && typeof item.at === 'string').map((item) => ({ stage: item.stage, at: item.at, note: text(item.note) })) : [],
      draftId: optionalText(status.draftId), note: text(status.note), createdAt: updatedAt, updatedAt,
    });
    changed = true;
  });
  if (changed) await saveJobRecords(records, userId);
}

export async function migrateLegacyFavorites(userId = LOCAL_USER_ID) {
  const [records, favorites] = await Promise.all([listJobRecords(userId), listFavorites(userId)]);
  const byKey = new Map(records.map((record) => [record.jobKey, record]));
  let changed = false;
  favorites.forEach((favorite) => {
    if (!favorite || typeof favorite !== 'object') return;
    const title = text(favorite.jobTitle); const company = text(favorite.company || favorite.jobCompany);
    const jobKey = text(favorite.jobKey) || createJobKey(title, company);
    if (!jobKey) return;
    const at = text(favorite.createdAt) || new Date().toISOString();
    const existing = byKey.get(jobKey);
    if (existing) {
      if (!existing.favorited || !existing.jdText) { existing.favorited = true; existing.favoritedAt = existing.favoritedAt || at; existing.jdText = existing.jdText || text(favorite.jdText); existing.title = existing.title || title; existing.company = existing.company || company; existing.updatedAt = new Date().toISOString(); changed = true; }
      return;
    }
    const record = newRecord(jobKey, { title, company, jobUrl: text(favorite.jobUrl) || null, jdText: text(favorite.jdText), favorited: true, favoritedAt: at, matchScore: Number.isFinite(favorite.matchScore) ? favorite.matchScore : null, matchDetail: favorite.analysis && typeof favorite.analysis === 'object' ? favorite.analysis : {} }, userId, at);
    applyUpdates(record, { favorited: true, favoritedAt: at, matchScore: Number.isFinite(favorite.matchScore) ? favorite.matchScore : null, matchDetail: favorite.analysis && typeof favorite.analysis === 'object' ? favorite.analysis : {} }, at);
    records.push(record); byKey.set(jobKey, record); changed = true;
  });
  if (changed) await saveJobRecords(records, userId);
}

// Legacy status/favorites files are import-only.  The marker is deliberately
// written last so a successful migration can never be replayed on restart.
export async function migrateLegacyJobRecordsOnce(userId = LOCAL_USER_ID) {
  if (await hasCompletedJobRecordsMigration()) return false;
  await migrateLegacyStatuses(userId);
  await migrateLegacyFavorites(userId);
  await migrateAnalysisHistoryAndDuplicateRecords(userId);
  await markJobRecordsMigrationComplete();
  return true;
}

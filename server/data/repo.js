import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

export const LOCAL_USER_ID = 'local';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = __dirname;
const files = {
  drafts: path.join(dataDirectory, 'drafts.json'),
  chats: path.join(dataDirectory, 'chats.json'),
  favorites: path.join(dataDirectory, 'favorites.json'),
  profile: path.join(dataDirectory, 'profile.json'),
  resumes: path.join(dataDirectory, 'resumes.json'),
  jobrecords: path.join(dataDirectory, 'jobrecords.json'),
  status: path.join(dataDirectory, 'status.json'),
};
const legacyProfileFile = path.join(dataDirectory, 'profile.json');
const jobRecordsMigrationMarker = path.join(dataDirectory, '.jobrecords-migrated');

async function readCollection(name, { initializeOnMissing = true } = {}) {
  await mkdir(dataDirectory, { recursive: true });
  try {
    const collection = JSON.parse(await readFile(files[name], 'utf8'));
    if (!Array.isArray(collection)) throw new Error(`invalid-${name}`);
    return collection;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (!initializeOnMissing) throw error;
    await writeCollection(name, []);
    return [];
  }
}

async function writeCollection(name, collection) {
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(files[name], `${JSON.stringify(collection, null, 2)}\n`);
}

function isResume(resume) {
  return resume
    && typeof resume.id === 'string'
    && typeof resume.name === 'string'
    && typeof resume.resumeText === 'string'
    && typeof resume.isDefault === 'boolean'
    && typeof resume.createdAt === 'string';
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

export async function listResumes(userId = LOCAL_USER_ID) {
  void userId;
  try {
    return (await readCollection('resumes', { initializeOnMissing: false })).filter(isResume);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const resumes = await migrateLegacyProfile();
    await saveResumes(resumes);
    return resumes;
  }
}

export async function saveResumes(resumes, userId = LOCAL_USER_ID) {
  void userId;
  await writeCollection('resumes', resumes);
}

export async function listFavorites(userId = LOCAL_USER_ID) {
  void userId;
  return readCollection('favorites');
}

export async function saveFavorites(favorites, userId = LOCAL_USER_ID) {
  void userId;
  await writeCollection('favorites', favorites);
}

export async function listDrafts(userId = LOCAL_USER_ID) {
  return (await readCollection('drafts')).filter((draft) => draft?.userId === userId);
}

export async function saveDrafts(drafts, userId = LOCAL_USER_ID) {
  const allDrafts = await readCollection('drafts');
  await writeCollection('drafts', [...allDrafts.filter((draft) => draft?.userId !== userId), ...drafts]);
}

export async function listStatuses(userId = LOCAL_USER_ID) {
  return (await readCollection('status')).filter((status) => status?.userId === userId);
}

export async function saveStatuses(statuses, userId = LOCAL_USER_ID) {
  const allStatuses = await readCollection('status');
  await writeCollection('status', [...allStatuses.filter((status) => status?.userId !== userId), ...statuses]);
}

export async function listJobRecords(userId = LOCAL_USER_ID) {
  return (await readCollection('jobrecords')).filter((record) => record?.userId === userId);
}

export async function saveJobRecords(records, userId = LOCAL_USER_ID) {
  const allRecords = await readCollection('jobrecords');
  await writeCollection('jobrecords', [...allRecords.filter((record) => record?.userId !== userId), ...records]);
}

export async function hasCompletedJobRecordsMigration() {
  try { await access(jobRecordsMigrationMarker); return true; } catch { return false; }
}

export async function markJobRecordsMigrationComplete() {
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(jobRecordsMigrationMarker, `${new Date().toISOString()}\n`);
}

export async function listChats(userId = LOCAL_USER_ID) {
  void userId;
  return readCollection('chats');
}

export async function saveChats(chats, userId = LOCAL_USER_ID) {
  void userId;
  await writeCollection('chats', chats);
}

export async function getProfile(userId = LOCAL_USER_ID) {
  void userId;
  const emptyProfile = { resumeText: '', updatedAt: '' };
  await mkdir(dataDirectory, { recursive: true });
  try {
    const profile = JSON.parse(await readFile(files.profile, 'utf8'));
    if (typeof profile?.resumeText !== 'string' || typeof profile?.updatedAt !== 'string') {
      throw new Error('invalid-profile');
    }
    return profile;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await saveProfile(emptyProfile);
    return emptyProfile;
  }
}

export async function saveProfile(profile, userId = LOCAL_USER_ID) {
  void userId;
  await mkdir(dataDirectory, { recursive: true });
  await writeFile(files.profile, `${JSON.stringify(profile, null, 2)}\n`);
}

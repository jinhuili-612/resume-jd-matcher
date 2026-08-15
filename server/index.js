import express from 'express';
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import analyzeRouter from './routes/analyze.js';
import fetchJobRouter from './routes/fetchJob.js';
import favoritesRouter from './routes/favorites.js';
import chatRouter from './routes/chat.js';
import chatsRouter from './routes/chats.js';
import resumesRouter, { initializeResumes } from './routes/resumes.js';
import agentRouter from './routes/agent.js';
import jobsRouter from './routes/jobs.js';
import draftsRouter from './routes/drafts.js';
import exportRouter from './routes/export.js';
import agentResolveRouter from './routes/agentResolve.js';
import recordsRouter from './routes/records.js';
import { migrateAnalysisHistoryAndDuplicateRecords, migrateLegacyFavorites, migrateLegacyStatuses } from './records.js';
import statusRouter from './routes/status.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDirectory = path.join(__dirname, '..', 'public');
const port = process.env.PORT || 3000;

const app = express();

app.use(express.json());
app.use('/api', analyzeRouter);
app.use('/api', fetchJobRouter);
app.use('/api', favoritesRouter);
app.use('/api', chatRouter);
app.use('/api', chatsRouter);
app.use('/api', resumesRouter);
app.use('/api', agentRouter);
app.use('/api', jobsRouter);
app.use('/api', draftsRouter);
app.use('/api', recordsRouter);
app.use('/api', statusRouter);
app.use('/api', exportRouter);
app.use('/api', agentResolveRouter);
app.use(express.static(publicDirectory));

try {
  await initializeResumes();
  await migrateLegacyStatuses();
  await migrateLegacyFavorites();
  await migrateAnalysisHistoryAndDuplicateRecords();
} catch {
  // 简历数据初始化失败时仍允许服务启动，接口会返回友好错误。
}

app.listen(port, () => {
  console.log(`服务器已启动：http://localhost:${port}`);
});

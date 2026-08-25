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
import { migrateLegacyJobRecordsOnce } from './records.js';
import statusRouter from './routes/status.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDirectory = path.join(__dirname, '..', 'public');
const port = process.env.PORT || 3000;

const app = express();

function accessPasswordGate(req, res, next) {
  const password = process.env.ACCESS_PASSWORD;
  if (!password) return next();

  const authorization = req.get('authorization');
  if (typeof authorization === 'string' && authorization.startsWith('Basic ')) {
    try {
      const credentials = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
      const separator = credentials.indexOf(':');
      const suppliedPassword = separator >= 0 ? credentials.slice(separator + 1) : '';
      if (suppliedPassword === password) return next();
    } catch {
      // Fall through to the standard browser authentication prompt.
    }
  }

  res.set('WWW-Authenticate', 'Basic realm="Resume JD Matcher", charset="UTF-8"');
  return res.status(401).send('Authentication required.');
}

// Render supplies PORT and environment variables directly. Locally, dotenv/config
// above loads the same values from the gitignored .env file.
app.use(accessPasswordGate);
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
  await migrateLegacyJobRecordsOnce();
} catch {
  // 简历数据初始化失败时仍允许服务启动，接口会返回友好错误。
}

app.listen(port, () => {
  console.log(`服务器已启动：http://localhost:${port}`);
});

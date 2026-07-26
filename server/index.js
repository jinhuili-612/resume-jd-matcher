import express from 'express';
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import analyzeRouter from './routes/analyze.js';
import fetchJobRouter from './routes/fetchJob.js';
import favoritesRouter from './routes/favorites.js';
import chatRouter from './routes/chat.js';
import chatsRouter from './routes/chats.js';
import profileRouter from './routes/profile.js';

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
app.use('/api', profileRouter);
app.use(express.static(publicDirectory));

app.listen(port, () => {
  console.log(`服务器已启动：http://localhost:${port}`);
});

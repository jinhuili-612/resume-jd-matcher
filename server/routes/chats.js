import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { listChats, saveChats } from '../data/repo.js';

const router = Router();
const allowedRoles = new Set(['user', 'assistant']);

function hasValidMessages(messages) {
  return Array.isArray(messages) && messages.length <= 100
    && messages.every((message) => (
      message
      && allowedRoles.has(message.role)
      && typeof message.content === 'string'
      && message.content.trim()
      && message.content.length <= 8000
    ));
}

function isStoredChat(chat) {
  return chat
    && typeof chat.id === 'string'
    && typeof chat.skill === 'string'
    && typeof chat.createdAt === 'string'
    && typeof chat.updatedAt === 'string'
    && hasValidMessages(chat.messages);
}

function sortByUpdatedAt(chats) {
  return [...chats].sort((first, second) => new Date(second.updatedAt) - new Date(first.updatedAt));
}

router.get('/chats', async (_req, res) => {
  try {
    return res.json(sortByUpdatedAt((await listChats()).filter(isStoredChat)));
  } catch {
    return res.status(500).json({ error: '读取历史对话失败，请稍后重试。' });
  }
});

router.post('/chats', async (req, res) => {
  const chat = req.body ?? {};
  if (typeof chat.skill !== 'string' || !chat.skill.trim() || chat.skill.length > 200 || !hasValidMessages(chat.messages)) {
    return res.status(400).json({ error: '对话内容不完整，无法保存。' });
  }

  try {
    const chats = (await listChats()).filter(isStoredChat);
    const existingIndex = typeof chat.id === 'string' ? chats.findIndex((item) => item.id === chat.id) : -1;
    const now = new Date().toISOString();
    const savedChat = {
      id: existingIndex >= 0 ? chats[existingIndex].id : randomUUID(),
      skill: chat.skill.trim(),
      createdAt: existingIndex >= 0 ? chats[existingIndex].createdAt : now,
      updatedAt: now,
      messages: chat.messages.map((message) => ({ role: message.role, content: message.content.trim() })),
    };

    if (existingIndex >= 0) {
      chats.splice(existingIndex, 1, savedChat);
    } else {
      chats.push(savedChat);
    }
    await saveChats(chats);
    return res.status(existingIndex >= 0 ? 200 : 201).json(savedChat);
  } catch {
    return res.status(500).json({ error: '保存历史对话失败，请稍后重试。' });
  }
});

router.delete('/chats/:id', async (req, res) => {
  try {
    const chats = (await listChats()).filter(isStoredChat);
    const remainingChats = chats.filter((chat) => chat.id !== req.params.id);
    if (remainingChats.length === chats.length) {
      return res.status(404).json({ error: '未找到该历史对话。' });
    }
    await saveChats(remainingChats);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: '删除历史对话失败，请稍后重试。' });
  }
});

export default router;

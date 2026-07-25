import { Router } from 'express';
import { chatWithClaude } from '../claude.js';

const router = Router();
const allowedRoles = new Set(['user', 'assistant']);

router.post('/chat', async (req, res) => {
  const { messages } = req.body ?? {};
  const validMessages = Array.isArray(messages) && messages.length > 0 && messages.length <= 50
    && messages.every((message) => (
      message
      && allowedRoles.has(message.role)
      && typeof message.content === 'string'
      && message.content.trim()
      && message.content.length <= 8000
    ));

  if (!validMessages || messages.at(-1).role !== 'user') {
    return res.status(400).json({ error: '请提供以用户问题结尾的有效对话历史。' });
  }

  try {
    const reply = await chatWithClaude(messages.map((message) => ({
      role: message.role,
      content: message.content.trim(),
    })));
    return res.json({ reply });
  } catch (error) {
    if (error.message === 'missing-api-key') {
      return res.status(500).json({ error: '服务器未配置 Claude API Key。' });
    }

    return res.status(error.statusCode || 502).json({ error: '助手暂时不可用，请稍后重试。' });
  }
});

export default router;

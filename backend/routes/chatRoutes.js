import express from 'express';
import mongoose from 'mongoose';
import { Chunk } from '../models/Chunk.js';
import { ChatSession } from '../models/ChatSession.js';
import { embedTexts, getAiClient } from '../config/aiClient.js';
import { searchRelevantChunks } from '../utils/vectorSearch.js';
import {
  buildGroundedSystemPrompt,
  deriveSessionTitle,
  formatCitations,
  sanitizeHistoryMessages,
  validateTenantId,
} from '../utils/ragHelpers.js';

const router = express.Router();

function resolveUserQuestionAndHistory({ message, messages }) {
  if (typeof message === 'string' && message.trim()) {
    return {
      userText: message.trim(),
      clientHistory: sanitizeHistoryMessages(messages, 10),
    };
  }

  const sanitized = sanitizeHistoryMessages(messages, 11);
  if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
    const err = new Error('Provide a non-empty user message or messages array ending with a user turn.');
    err.statusCode = 400;
    throw err;
  }

  return {
    userText: sanitized[sanitized.length - 1].content,
    clientHistory: sanitized.slice(0, -1).slice(-10),
  };
}

/**
 * POST /api/chat
 * Pipeline B:
 * 1. Embed query + load/create ChatSession in parallel
 * 2. Run vector search (Atlas/Docker $vectorSearch or local cosine fallback)
 * 3. Assemble strict server-side grounded prompt (role allowlisted)
 * 4. Stream Gemini 2.5 Flash tokens via SSE & persist conversation to MongoDB
 */
router.post('/', async (req, res, next) => {
  let clientClosed = false;
  const abortController = new AbortController();

  res.on('close', () => {
    if (!res.writableFinished) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendSse = (payload) => {
    if (clientClosed || res.writableEnded) {
      return;
    }
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const tenantId = validateTenantId(req.body?.tenantId || req.headers['x-tenant-id']);
    const { sessionId } = req.body || {};
    const { userText, clientHistory } = resolveUserQuestionAndHistory(req.body || {});

    if (sessionId && !mongoose.isValidObjectId(sessionId)) {
      return res.status(400).json({ error: 'Invalid sessionId format.' });
    }

    const sessionPromise = sessionId
      ? ChatSession.findOne({ _id: sessionId, tenantId })
      : Promise.resolve(
          new ChatSession({
            tenantId,
            title: deriveSessionTitle(userText),
            messages: [],
          })
        );

    const [embeddings, loadedSession] = await Promise.all([
      embedTexts([userText], { dimensions: 768 }),
      sessionPromise,
    ]);

    if (sessionId && !loadedSession) {
      return res.status(404).json({ error: 'Chat session not found for this workspace.' });
    }

    if (!loadedSession._id || loadedSession.isNew) {
      await loadedSession.save();
    }

    const queryVector = embeddings[0];
    const { results: matchedChunks, engine } = await searchRelevantChunks({
      ChunkModel: Chunk,
      tenantId,
      queryVector,
      limit: 4,
    });

    const dbHistory = sanitizeHistoryMessages(loadedSession.messages, 10);
    const historyMessages = dbHistory.length > 0 ? dbHistory : clientHistory;
    const systemPrompt = buildGroundedSystemPrompt(matchedChunks);
    const citations = formatCitations(matchedChunks);

    // Switch to SSE stream
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sendSse({
      type: 'session',
      sessionId: String(loadedSession._id),
      title: loadedSession.title,
      engine,
    });

    sendSse({
      type: 'citations',
      sources: citations,
      retrievedCount: matchedChunks.length,
    });

    const aiClient = getAiClient();
    const chatModel = process.env.CHAT_MODEL || 'gemini-2.5-flash';
    const reasoningEffort = process.env.GEMINI_REASONING_EFFORT;

    const stream = await aiClient.chat.completions.create(
      {
        model: chatModel,
        temperature: 0.3,
        stream: true,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          ...historyMessages,
          { role: 'user', content: userText },
        ],
      },
      { signal: abortController.signal }
    );

    let assistantContent = '';
    let chunkNumber = 0;

    console.log(
      `\n[SSE:backend] Streaming started | session=${loadedSession._id} | model=${chatModel}`
    );

    for await (const part of stream) {
      if (clientClosed) {
        break;
      }
      const delta = part.choices?.[0]?.delta?.content;
      if (delta) {
        chunkNumber += 1;
        assistantContent += delta;
        console.log(
          `[SSE:backend] chunk #${chunkNumber} (${delta.length} chars): ${JSON.stringify(delta)}`
        );
        sendSse({ type: 'delta', text: delta });
      }
    }

    if (!clientClosed) {
      const finalReply = assistantContent.trim()
        ? assistantContent
        : 'I could not generate a response from the uploaded documents.';

      if (loadedSession.messages.length === 0 && loadedSession.title === 'New Chat') {
        loadedSession.title = deriveSessionTitle(userText);
      }

      loadedSession.messages.push(
        { role: 'user', content: userText, citations: [] },
        { role: 'assistant', content: finalReply, citations }
      );
      await loadedSession.save();

      console.log(
        `[SSE:backend] Stream done | totalChunks=${chunkNumber} | totalChars=${assistantContent.length}`
      );

      sendSse({
        type: 'done',
        sessionId: String(loadedSession._id),
        title: loadedSession.title,
      });
      res.end();
    }
  } catch (error) {
    if (clientClosed || abortController.signal.aborted || error?.name === 'AbortError') {
      console.log('[SSE:backend] Stream aborted by client.');
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    console.error('[POST /api/chat] Error:', error);

    if (res.headersSent) {
      sendSse({
        type: 'error',
        message: error.message || 'Streaming error occurred while generating answer.',
      });
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    return next(error);
  }
});

export default router;

import express from 'express';
import mongoose from 'mongoose';
import { ChatSession } from '../models/ChatSession.js';
import { validateTenantId } from '../utils/ragHelpers.js';

const router = express.Router();

/**
 * GET /api/sessions?tenantId=...
 * Lists recent saved conversation sessions for a workspace.
 */
router.get('/', async (req, res) => {
  const tenantId = validateTenantId(req.query?.tenantId || req.headers['x-tenant-id']);

  const sessions = await ChatSession.aggregate([
    { $match: { tenantId } },
    { $sort: { updatedAt: -1 } },
    { $limit: 50 },
    {
      $project: {
        _id: 1,
        tenantId: 1,
        title: 1,
        messageCount: { $size: '$messages' },
        createdAt: 1,
        updatedAt: 1,
      },
    },
  ]);

  return res.json({ sessions });
});

/**
 * POST /api/sessions
 * Creates an empty ChatSession in MongoDB.
 */
router.post('/', async (req, res) => {
  const tenantId = validateTenantId(req.body?.tenantId || req.headers['x-tenant-id']);
  const title =
    typeof req.body?.title === 'string' && req.body.title.trim()
      ? req.body.title.trim().slice(0, 120)
      : 'New Chat';

  const session = await ChatSession.create({
    tenantId,
    title,
    messages: [],
  });

  return res.status(201).json({
    session: {
      _id: session._id,
      tenantId: session.tenantId,
      title: session.title,
      messageCount: 0,
      messages: [],
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    },
  });
});

/**
 * GET /api/sessions/:sessionId?tenantId=...
 * Fetches full conversation messages and citations for a saved session.
 */
router.get('/:sessionId', async (req, res) => {
  const tenantId = validateTenantId(req.query?.tenantId || req.headers['x-tenant-id']);
  const { sessionId } = req.params;

  if (!mongoose.isValidObjectId(sessionId)) {
    return res.status(400).json({ error: 'Invalid sessionId format.' });
  }

  const session = await ChatSession.findOne({ _id: sessionId, tenantId }).lean();
  if (!session) {
    return res.status(404).json({ error: 'Chat session not found.' });
  }

  return res.json({ session });
});

/**
 * DELETE /api/sessions/:sessionId?tenantId=...
 * Deletes a ChatSession scoped by tenantId.
 */
router.delete('/:sessionId', async (req, res) => {
  const tenantId = validateTenantId(req.query?.tenantId || req.headers['x-tenant-id']);
  const { sessionId } = req.params;

  if (!mongoose.isValidObjectId(sessionId)) {
    return res.status(400).json({ error: 'Invalid sessionId format.' });
  }

  const deleted = await ChatSession.findOneAndDelete({ _id: sessionId, tenantId });
  if (!deleted) {
    return res.status(404).json({ error: 'Chat session not found.' });
  }

  return res.json({ message: 'Chat session deleted.', sessionId });
});

export default router;

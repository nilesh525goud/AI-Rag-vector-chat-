import express from 'express';
import { Chunk } from '../models/Chunk.js';
import { validateTenantId } from '../utils/ragHelpers.js';

const router = express.Router();

/**
 * GET /api/documents?tenantId=...
 * Lists uploaded knowledge-base documents for the active workspace.
 */
router.get('/', async (req, res) => {
  const tenantId = validateTenantId(req.query?.tenantId || req.headers['x-tenant-id']);

  const documents = await Chunk.aggregate([
    { $match: { tenantId } },
    {
      $group: {
        _id: '$documentId',
        sourceFile: { $first: '$sourceFile' },
        fileType: { $first: '$fileType' },
        chunkCount: { $sum: 1 },
        pageCount: { $max: { $ifNull: ['$pageNumber', 1] } },
        createdAt: { $min: '$createdAt' },
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $project: {
        _id: 0,
        documentId: '$_id',
        sourceFile: 1,
        fileType: 1,
        chunkCount: 1,
        pageCount: 1,
        createdAt: 1,
      },
    },
  ]);

  return res.json({ documents });
});

/**
 * DELETE /api/documents/:documentId?tenantId=...
 * Deletes all stored chunks belonging to one document in the active workspace.
 */
router.delete('/:documentId', async (req, res) => {
  const tenantId = validateTenantId(req.query?.tenantId || req.headers['x-tenant-id']);
  const { documentId } = req.params;

  if (!documentId || !documentId.trim()) {
    return res.status(400).json({ error: 'documentId parameter is required.' });
  }

  const result = await Chunk.deleteMany({
    tenantId,
    documentId: documentId.trim(),
  });

  if (result.deletedCount === 0) {
    return res.status(404).json({ error: 'Document not found in this workspace.' });
  }

  return res.json({
    message: 'Document deleted from knowledge base.',
    documentId: documentId.trim(),
    deletedChunks: result.deletedCount,
  });
});

export default router;

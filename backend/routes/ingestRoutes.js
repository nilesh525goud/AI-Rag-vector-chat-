import crypto from 'node:crypto';
import express from 'express';
import { uploadSingleDocument } from '../middleware/upload.js';
import { extractDocumentContent } from '../utils/documentExtractor.js';
import { chunkDocumentPages } from '../utils/chunker.js';
import { embedTexts } from '../config/aiClient.js';
import { validateTenantId } from '../utils/ragHelpers.js';
import { Chunk } from '../models/Chunk.js';

const router = express.Router();

/**
 * POST /api/ingest
 * Uploads PDF/DOCX/TXT/MD/CSV/JSON -> extracts text -> chunks -> embeds (768d L2) -> saves to MongoDB.
 */
router.post('/', uploadSingleDocument, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a document in the "file" field.' });
  }

  const tenantId = validateTenantId(req.body?.tenantId || req.headers['x-tenant-id']);
  const sourceFile = req.file.originalname;

  const extracted = await extractDocumentContent(req.file.buffer, sourceFile);
  const chunkRecords = chunkDocumentPages(extracted.pages, {
    chunkSize: 800,
    overlap: 150,
  });

  if (chunkRecords.length === 0) {
    return res.status(422).json({
      error: `Document "${sourceFile}" produced zero non-empty text chunks.`,
    });
  }

  const embeddings = await embedTexts(
    chunkRecords.map((item) => item.content),
    { dimensions: 768, batchSize: 100 }
  );

  const documentId = crypto.randomUUID();
  const docsToInsert = chunkRecords.map((chunk, idx) => ({
    tenantId,
    documentId,
    sourceFile,
    fileType: extracted.fileType,
    chunkIndex: chunk.chunkIndex,
    pageNumber: chunk.pageNumber,
    content: chunk.content,
    embedding: embeddings[idx],
  }));

  const inserted = await Chunk.insertMany(docsToInsert, { ordered: true });

  return res.status(201).json({
    message: `Ingested "${sourceFile}" into ${inserted.length} searchable chunks.`,
    document: {
      documentId,
      tenantId,
      sourceFile,
      fileType: extracted.fileType,
      pageCount: extracted.pageCount,
      chunkCount: inserted.length,
      createdAt: inserted[0]?.createdAt || new Date(),
    },
  });
});

export default router;

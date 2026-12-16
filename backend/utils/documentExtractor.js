import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';

function createTypedError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function assertPdfMagicBytes(buffer) {
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw createTypedError(
      'Uploaded .pdf file does not have a valid PDF signature (%PDF-).',
      400
    );
  }
}

function assertDocxMagicBytes(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw createTypedError(
      'Uploaded .docx file does not appear to be a valid Word ZIP archive.',
      400
    );
  }
}

async function extractPdfPages(buffer) {
  assertPdfMagicBytes(buffer);

  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    if (Array.isArray(result?.pages) && result.pages.length > 0) {
      const pages = result.pages
        .map((page, idx) => ({
          pageNumber: typeof page?.num === 'number' ? page.num : idx + 1,
          text: String(page?.text || ''),
        }))
        .filter((page) => page.text.trim().length > 0);

      if (pages.length > 0) {
        return {
          fileType: 'pdf',
          pageCount: result.total || result.pages.length,
          pages,
        };
      }
    }

    const fallbackText = String(result?.text || '');
    return {
      fileType: 'pdf',
      pageCount: result?.total || 1,
      pages: fallbackText.trim() ? [{ pageNumber: 1, text: fallbackText }] : [],
    };
  } finally {
    await parser.destroy();
  }
}

async function extractDocxPages(buffer) {
  assertDocxMagicBytes(buffer);
  const result = await mammoth.extractRawText({ buffer });
  const text = String(result?.value || '');
  return {
    fileType: 'docx',
    pageCount: 1,
    pages: text.trim() ? [{ pageNumber: 1, text }] : [],
  };
}

function extractPlainTextPages(buffer, ext) {
  const raw = stripBom(buffer.toString('utf8'));
  if (raw.includes('\u0000')) {
    throw createTypedError(
      `File with extension "${ext}" appears to contain binary data instead of UTF-8 text.`,
      400
    );
  }

  let formatted = raw;
  if (ext === '.json') {
    try {
      formatted = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      formatted = raw;
    }
  }

  return {
    fileType: ext.slice(1),
    pageCount: 1,
    pages: formatted.trim() ? [{ pageNumber: 1, text: formatted }] : [],
  };
}

/**
 * Extracts normalized page-tagged text from PDF, DOCX, TXT, MD, CSV, or JSON buffers.
 */
export async function extractDocumentContent(buffer, originalName) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createTypedError('Uploaded file buffer is empty.', 400);
  }

  const ext = path.extname(originalName || '').toLowerCase();
  let extracted;

  switch (ext) {
    case '.pdf':
      extracted = await extractPdfPages(buffer);
      break;
    case '.docx':
      extracted = await extractDocxPages(buffer);
      break;
    case '.txt':
    case '.md':
    case '.csv':
    case '.json':
      extracted = extractPlainTextPages(buffer, ext);
      break;
    default:
      throw createTypedError(
        `Unsupported file extension "${ext || 'unknown'}". Allowed: .pdf, .docx, .txt, .md, .csv, .json`,
        400
      );
  }

  const hasText = extracted.pages.some((p) => p.text.trim().length > 0);
  if (!hasText) {
    const hint =
      ext === '.pdf'
        ? ' If this is a scanned or image-only PDF, OCR is required before ingestion.'
        : '';
    throw createTypedError(`No readable text could be extracted from "${originalName}".${hint}`, 422);
  }

  return extracted;
}

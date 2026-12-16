import path from 'node:path';
import multer from 'multer';

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export const SUPPORTED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.csv',
  '.json',
]);

const ALLOWED_MIMETYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'text/csv',
  'application/csv',
  'application/json',
  'text/json',
  'application/octet-stream',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      const err = new Error(
        `Unsupported file type "${ext || 'unknown'}". Allowed formats: PDF, DOCX, TXT, MD, CSV, JSON.`
      );
      err.statusCode = 400;
      return cb(err, false);
    }

    if (file.mimetype && !ALLOWED_MIMETYPES.has(file.mimetype)) {
      const err = new Error(
        `Invalid MIME type "${file.mimetype}" for ${ext} upload.`
      );
      err.statusCode = 400;
      return cb(err, false);
    }

    return cb(null, true);
  },
});

const uploadSingle = upload.single('file');

/**
 * Express middleware wrapper that converts Multer errors into structured JSON errors.
 */
export function uploadSingleDocument(req, res, next) {
  uploadSingle(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        err.statusCode = 413;
        err.message = 'File exceeds the 15 MB upload limit.';
      } else {
        err.statusCode = 400;
      }
    } else if (!err.statusCode) {
      err.statusCode = 400;
    }

    return next(err);
  });
}

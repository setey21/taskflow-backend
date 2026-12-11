import crypto from 'node:crypto';
import multer from 'multer';
import { ensureAttachmentDirectory, getAttachmentStorageDirectory } from '../utils/attachmentStorage.js';

const allowedTypes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain'
]);

const upload = multer({
  storage: multer.diskStorage({
    destination(_request, _file, callback) {
      ensureAttachmentDirectory().then(
        () => callback(null, getAttachmentStorageDirectory()),
        callback
      );
    },
    filename(_request, _file, callback) {
      callback(null, crypto.randomUUID());
    }
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(_request, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      const error = new Error('Only PDF, JPEG, PNG, WebP, or plain text attachments are allowed.');
      error.statusCode = 422;
      return callback(error);
    }
    return callback(null, true);
  }
});

export const uploadTaskAttachment = upload.single('file');

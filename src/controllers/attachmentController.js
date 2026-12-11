import { open } from 'node:fs/promises';
import * as attachmentService from '../services/attachmentService.js';
import { attachmentPath, removeAttachmentFile } from '../utils/attachmentStorage.js';

async function matchesFileSignature(file) {
  const handle = await open(file.path, 'r');
  try {
    const bytes = Buffer.alloc(12);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    const signature = bytes.subarray(0, bytesRead);
    switch (file.mimetype) {
      case 'application/pdf':
        return signature.subarray(0, 5).toString() === '%PDF-';
      case 'image/png':
        return signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      case 'image/jpeg':
        return signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
      case 'image/webp':
        return signature.subarray(0, 4).toString() === 'RIFF' &&
          signature.subarray(8, 12).toString() === 'WEBP';
      case 'text/plain':
        return !signature.includes(0);
      default:
        return false;
    }
  } finally {
    await handle.close();
  }
}

function safeOriginalFilename(value) {
  return value
    .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 255) || 'attachment';
}

export async function listAttachments(request, response) {
  const attachments = await attachmentService.list({
    taskId: request.params.id,
    userId: request.user.id
  });
  if (!attachments) {
    return response.status(404).json({ success: false, message: 'Task not found.' });
  }
  return response.status(200).json({ success: true, data: attachments });
}

export async function uploadAttachment(request, response, next) {
  if (!request.file) {
    return response.status(422).json({ success: false, message: 'A file is required.' });
  }
  try {
    if (!(await matchesFileSignature(request.file))) {
      await removeAttachmentFile(request.file.filename);
      return response.status(422).json({
        success: false,
        message: 'The uploaded file content does not match an allowed file type.'
      });
    }
    const attachment = await attachmentService.add({
      taskId: request.params.id,
      userId: request.user.id,
      originalFilename: safeOriginalFilename(request.file.originalname),
      storageKey: request.file.filename,
      mimeType: request.file.mimetype,
      fileSize: request.file.size
    });
    if (!attachment) {
      await removeAttachmentFile(request.file.filename);
      return response.status(404).json({ success: false, message: 'Task not found.' });
    }
    return response.status(201).json({
      success: true,
      message: 'Attachment uploaded successfully.',
      data: attachment
    });
  } catch (error) {
    await removeAttachmentFile(request.file.filename);
    return next(error);
  }
}

export async function downloadAttachment(request, response) {
  const attachment = await attachmentService.get({
    taskId: request.params.id,
    attachmentId: request.params.attachmentId,
    userId: request.user.id
  });
  if (!attachment) {
    return response.status(404).json({ success: false, message: 'Attachment not found.' });
  }
  response.set('X-Content-Type-Options', 'nosniff');
  return response.type(attachment.mimeType).download(
    attachmentPath(attachment.storageKey),
    attachment.originalFilename
  );
}

export async function deleteAttachment(request, response) {
  const storageKey = await attachmentService.remove({
    taskId: request.params.id,
    attachmentId: request.params.attachmentId,
    userId: request.user.id
  });
  if (!storageKey) {
    return response.status(404).json({ success: false, message: 'Attachment not found.' });
  }
  await removeAttachmentFile(storageKey);
  return response.status(200).json({ success: true, message: 'Attachment deleted successfully.' });
}

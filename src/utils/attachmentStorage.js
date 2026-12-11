import { mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';

const storageDirectory = path.resolve(
  process.env.ATTACHMENT_STORAGE_DIR || path.join(process.cwd(), 'storage', 'attachments')
);

export function getAttachmentStorageDirectory() {
  return storageDirectory;
}

export async function ensureAttachmentDirectory() {
  await mkdir(storageDirectory, { recursive: true });
}

export function attachmentPath(storageKey) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storageKey)) {
    throw new Error('Invalid attachment storage key.');
  }
  return path.join(storageDirectory, storageKey);
}

export async function removeAttachmentFile(storageKey) {
  try {
    await unlink(attachmentPath(storageKey));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

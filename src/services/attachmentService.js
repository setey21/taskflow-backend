import * as attachmentRepository from '../repositories/attachmentRepository.js';

export const add = (input) => attachmentRepository.addTaskAttachment(input);
export const list = (input) => attachmentRepository.listTaskAttachments(input);
export const get = (input) => attachmentRepository.findTaskAttachment(input);
export const remove = (input) => attachmentRepository.deleteTaskAttachment(input);

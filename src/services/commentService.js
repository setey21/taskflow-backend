import * as commentRepository from '../repositories/commentRepository.js';

export function list(taskId, userId, options) {
  return commentRepository.listTaskComments(taskId, userId, options);
}

export function create(input) {
  return commentRepository.createTaskComment(input);
}

export function update(input) {
  return commentRepository.updateTaskComment(input);
}

export function remove(input) {
  return commentRepository.deleteTaskComment(input);
}

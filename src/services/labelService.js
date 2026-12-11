import * as labelRepository from '../repositories/labelRepository.js';

export const listProjectLabels = (projectId, userId) => labelRepository.listProjectLabels(projectId, userId);
export const createProjectLabel = (input) => labelRepository.createProjectLabel(input);
export const updateProjectLabel = (input) => labelRepository.updateProjectLabel(input);
export const deleteProjectLabel = (input) => labelRepository.deleteProjectLabel(input);
export const listTaskLabels = (input) => labelRepository.listTaskLabels(input);
export const addTaskLabel = (input) => labelRepository.addTaskLabel(input);
export const removeTaskLabel = (input) => labelRepository.removeTaskLabel(input);

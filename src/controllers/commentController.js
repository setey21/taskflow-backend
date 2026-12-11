import * as commentService from '../services/commentService.js';

function missing(response) {
  return response.status(404).json({
    success: false,
    message: 'Task or comment not found.'
  });
}

export async function listComments(request, response) {
  const page = Number(request.query.page ?? 1);
  const limit = Number(request.query.limit ?? 20);
  const result = await commentService.list(request.params.id, request.user.id, { page, limit });
  if (!result) return missing(response);
  return response.status(200).json({
    success: true,
    data: result.comments,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit)
    }
  });
}

export async function createComment(request, response) {
  const comment = await commentService.create({
    taskId: request.params.id,
    userId: request.user.id,
    content: request.body.content
  });
  if (!comment) return missing(response);
  return response.status(201).json({
    success: true,
    message: 'Comment created successfully.',
    data: comment
  });
}

export async function updateComment(request, response) {
  const comment = await commentService.update({
    taskId: request.params.id,
    commentId: request.params.commentId,
    userId: request.user.id,
    content: request.body.content
  });
  if (!comment) return missing(response);
  return response.status(200).json({
    success: true,
    message: 'Comment updated successfully.',
    data: comment
  });
}

export async function deleteComment(request, response) {
  const deleted = await commentService.remove({
    taskId: request.params.id,
    commentId: request.params.commentId,
    userId: request.user.id
  });
  if (!deleted) return missing(response);
  return response.status(200).json({
    success: true,
    message: 'Comment deleted successfully.'
  });
}

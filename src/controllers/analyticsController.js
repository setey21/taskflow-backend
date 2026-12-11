import * as analyticsService from '../services/analyticsService.js';

export async function getDashboard(request, response) {
  const data = await analyticsService.dashboard(request.user.id);
  return response.status(200).json({ success: true, data });
}

export async function listActivity(request, response) {
  const page = Number(request.query.page ?? 1);
  const limit = Number(request.query.limit ?? 20);
  const result = await analyticsService.activity(request.user.id, { page, limit });
  return response.status(200).json({
    success: true,
    data: result.activity,
    pagination: {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit)
    }
  });
}

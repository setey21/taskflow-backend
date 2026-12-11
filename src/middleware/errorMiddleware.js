export default function errorMiddleware(error, _request, response, next) {
  if (response.headersSent) {
    return next(error);
  }

  if (error.type === 'entity.parse.failed') {
    return response.status(400).json({
      success: false,
      message: 'Request body must contain valid JSON.',
      error: 'Request body must contain valid JSON.'
    });
  }

  if (error.type === 'entity.too.large') {
    return response.status(413).json({
      success: false,
      message: 'Request body is too large.',
      error: 'Request body is too large.'
    });
  }

  if (error.name === 'MulterError') {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 422;
    return response.status(status).json({
      success: false,
      message: error.code === 'LIMIT_FILE_SIZE'
        ? 'Attachment exceeds the 10 MB limit.'
        : 'Invalid attachment upload.'
    });
  }

  if ([400, 403, 404, 409, 422].includes(error.statusCode)) {
    return response.status(error.statusCode).json({
      success: false,
      message: error.message || 'The request could not be completed.'
    });
  }

  if (error.code === '23505' && error.constraint === 'products_sku_lower_unique_idx') {
    return response.status(409).json({
      success: false,
      message: 'A product with this SKU already exists.',
      error: 'A product with this SKU already exists.'
    });
  }

  if (
    error.code === '23505' &&
    (error.constraint === 'users_email_lower_unique_idx' ||
      error.constraint === 'users_email_key')
  ) {
    return response.status(409).json({
      success: false,
      message: 'An account with this email address already exists.',
      error: 'An account with this email address already exists.'
    });
  }

  if (error.code === '23505') {
    return response.status(409).json({
      success: false,
      message: 'A record with this value already exists.',
      error: 'A record with this value already exists.'
    });
  }

  console.error('Unhandled request error:', {
    code: error.code || null,
    name: error.name || 'Error',
    message: error.message || 'Unknown error'
  });
  return response.status(500).json({
    success: false,
    message: 'Internal server error.',
    error: 'Internal server error.'
  });
}

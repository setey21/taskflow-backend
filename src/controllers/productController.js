import * as productService from '../services/productService.js';

function respondError(response, status, message) {
  return response.status(status).json({
    success: false,
    message
  });
}

export async function createProduct(request, response) {
  const product = await productService.create(request.body, request.user.id);

  return response.status(201).json({
    success: true,
    message: 'Product created successfully.',
    data: product
  });
}

export async function listProducts(request, response) {
  const {
    page = 1,
    limit = 20,
    search,
    category,
    sortBy = 'createdAt',
    order = 'desc'
  } = request.query;
  const result = await productService.list({
    page: Number(page),
    limit: Number(limit),
    search,
    category,
    sortBy,
    order
  });

  return response.status(200).json({
    success: true,
    data: result.products,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total: result.total,
      totalPages: Math.ceil(result.total / Number(limit))
    }
  });
}

export async function getProduct(request, response) {
  const product = await productService.getById(request.params.id);

  if (!product) {
    return respondError(response, 404, 'Product not found.');
  }

  return response.status(200).json({
    success: true,
    data: product
  });
}

export async function updateProduct(request, response) {
  const product = await productService.update(request.params.id, request.body, request.user.id);

  if (!product) {
    return respondError(response, 404, 'Product not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'Product updated successfully.',
    data: product
  });
}

export async function deleteProduct(request, response) {
  const removed = await productService.remove(request.params.id, request.user.id);

  if (!removed) {
    return respondError(response, 404, 'Product not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'Product deactivated successfully.'
  });
}

export async function updateProductStatus(request, response) {
  const product = await productService.setStatus(
    request.params.id,
    request.body.isActive,
    request.user.id
  );

  if (!product) {
    return respondError(response, 404, 'Product not found.');
  }

  return response.status(200).json({
    success: true,
    message: 'Product status updated successfully.',
    data: product
  });
}

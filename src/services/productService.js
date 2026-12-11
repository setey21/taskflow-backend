import {
  createProduct,
  deactivateProduct,
  findProductById,
  listProducts,
  updateProduct,
  updateProductStatus
} from '../repositories/productRepository.js';

export function create(product, userId) {
  return createProduct(product, userId);
}

export function list(options) {
  return listProducts(options);
}

export function getById(id) {
  return findProductById(id);
}

export function update(id, product, userId) {
  return updateProduct(id, product, userId);
}

export function remove(id, userId) {
  return deactivateProduct(id, userId);
}

export function setStatus(id, isActive, userId) {
  return updateProductStatus(id, isActive, userId);
}

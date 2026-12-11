import express from 'express';
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
  updateProductStatus
} from '../controllers/productController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/roleMiddleware.js';
import {
  createProductRules,
  productIdRules,
  productListRules,
  productStatusRules,
  validateProductRequest
} from '../validators/productValidator.js';

const router = express.Router();

router.use(authenticate);
router.get('/', productListRules, validateProductRequest, listProducts);
router.post(
  '/',
  requireRole('ADMIN'),
  createProductRules,
  validateProductRequest,
  createProduct
);
router.get('/:id', productIdRules, validateProductRequest, getProduct);
router.put(
  '/:id',
  requireRole('ADMIN'),
  productIdRules,
  createProductRules,
  validateProductRequest,
  updateProduct
);
router.delete(
  '/:id',
  requireRole('ADMIN'),
  productIdRules,
  validateProductRequest,
  deleteProduct
);
router.patch(
  '/:id/status',
  requireRole('ADMIN'),
  productStatusRules,
  validateProductRequest,
  updateProductStatus
);

export default router;

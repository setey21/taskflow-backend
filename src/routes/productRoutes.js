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
  createProductRules,
  validateProductRequest,
  createProduct
);
router.get('/:id', productIdRules, validateProductRequest, getProduct);
router.put(
  '/:id',
  productIdRules,
  createProductRules,
  validateProductRequest,
  updateProduct
);
router.delete(
  '/:id',
  productIdRules,
  validateProductRequest,
  deleteProduct
);
router.patch(
  '/:id/status',
  productStatusRules,
  validateProductRequest,
  updateProductStatus
);

export default router;

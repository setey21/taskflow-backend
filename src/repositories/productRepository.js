import { pool } from '../config/database.js';

const sortColumns = {
  name: 'name',
  sku: 'sku',
  category: 'category',
  price: 'price',
  quantity: 'quantity',
  createdAt: 'created_at'
};

function mapProduct(row) {
  if (!row) {
    return null;
  }

  return {
    ...row,
    price: Number(row.price)
  };
}

export async function createProduct(product, userId) {
  const { rows } = await pool.query(
    `INSERT INTO public.products
       (name, sku, description, category, price, quantity, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id,
               name,
               sku,
               description,
               category,
               price,
               quantity,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      product.name,
      product.sku,
      product.description,
      product.category,
      product.price,
      product.quantity,
      userId
    ]
  );

  return mapProduct(rows[0]);
}

export async function listProducts({
  page,
  limit,
  search,
  category,
  sortBy,
  order
}) {
  const values = [];
  const conditions = ['is_active = TRUE'];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(name ILIKE $${values.length} OR sku ILIKE $${values.length})`);
  }

  if (category) {
    values.push(category);
    conditions.push(`category ILIKE $${values.length}`);
  }

  const whereClause = conditions.join(' AND ');
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM public.products
     WHERE ${whereClause}`,
    values
  );

  values.push(limit);
  const limitParameter = values.length;
  values.push((page - 1) * limit);
  const offsetParameter = values.length;
  const sortColumn = sortColumns[sortBy] ?? sortColumns.createdAt;
  const direction = order === 'asc' ? 'ASC' : 'DESC';
  const { rows } = await pool.query(
    `SELECT id,
            name,
            sku,
            description,
            category,
            price,
            quantity,
            is_active AS "isActive",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM public.products
     WHERE ${whereClause}
     ORDER BY ${sortColumn} ${direction}, id ASC
     LIMIT $${limitParameter} OFFSET $${offsetParameter}`,
    values
  );

  return {
    products: rows.map(mapProduct),
    total: countResult.rows[0].total
  };
}

export async function findProductById(id) {
  const { rows } = await pool.query(
    `SELECT id,
            name,
            sku,
            description,
            category,
            price,
            quantity,
            is_active AS "isActive",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM public.products
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  return mapProduct(rows[0]);
}

export async function updateProduct(id, product, userId) {
  const { rows } = await pool.query(
    `UPDATE public.products
     SET name = $2,
         sku = $3,
         description = $4,
         category = $5,
         price = $6,
         quantity = $7,
         updated_by = $8,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id,
               name,
               sku,
               description,
               category,
               price,
               quantity,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      id,
      product.name,
      product.sku,
      product.description,
      product.category,
      product.price,
      product.quantity,
      userId
    ]
  );

  return mapProduct(rows[0]);
}

export async function deactivateProduct(id, userId) {
  const { rows } = await pool.query(
    `UPDATE public.products
     SET is_active = FALSE,
         deactivated_by = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id`,
    [id, userId]
  );

  return rows.length > 0;
}

export async function updateProductStatus(id, isActive, userId) {
  const { rows } = await pool.query(
    `UPDATE public.products
     SET is_active = $2,
         updated_by = $3,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id,
               name,
               sku,
               description,
               category,
               price,
               quantity,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [id, isActive, userId]
  );

  return mapProduct(rows[0]);
}

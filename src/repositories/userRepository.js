import { pool } from '../config/database.js';

async function resolveRoleValue(role) {
  const enumResult = await pool.query(
    `SELECT enum_value.enumlabel AS role
     FROM pg_attribute column_attribute
     JOIN pg_enum enum_value ON enum_value.enumtypid = column_attribute.atttypid
     WHERE column_attribute.attrelid = 'public.users'::regclass
       AND column_attribute.attname = 'role'
       AND lower(enum_value.enumlabel) = lower($1)
     LIMIT 1`,
    [role]
  );
  if (enumResult.rows[0]) {
    return enumResult.rows[0].role;
  }

  const existingResult = await pool.query(
    `SELECT role::text AS role
     FROM public.users
     WHERE lower(role::text) = lower($1)
     LIMIT 1`,
    [role]
  );
  if (existingResult.rows[0]) {
    return existingResult.rows[0].role;
  }

  const defaultResult = await pool.query(
    `SELECT column_default AS "columnDefault"
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'users'
       AND column_name = 'role'`
  );
  const defaultRole = defaultResult.rows[0]?.columnDefault?.match(/'([^']+)'/)?.[1];

  if (defaultRole && defaultRole.toLowerCase() === 'user') {
    if (defaultRole === defaultRole.toLowerCase()) {
      return role.toLowerCase();
    }
    if (defaultRole === defaultRole.toUpperCase()) {
      return role.toUpperCase();
    }
    return `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}`;
  }

  return role.toUpperCase();
}

export async function createUser({
  fullName,
  email,
  passwordHash,
  role
}) {
  if (role === undefined) {
    const { rows } = await pool.query(
      `INSERT INTO public.users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id,
                 full_name AS "fullName",
                 email,
                 role,
                 is_active AS "isActive",
                 created_at AS "createdAt",
                 updated_at AS "updatedAt"`,
      [fullName, email, passwordHash]
    );

    return rows[0];
  }

  const storedRole = await resolveRoleValue(role);
  const { rows } = await pool.query(
    `INSERT INTO public.users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id,
               full_name AS "fullName",
               email,
               role,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [fullName, email, passwordHash, storedRole]
  );

  return rows[0];
}

export async function findUserForLogin(email) {
  const { rows } = await pool.query(
    `SELECT id,
            full_name AS "fullName",
            email,
            password_hash AS "passwordHash",
            role,
            is_active AS "isActive",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM public.users
     WHERE lower(email) = $1
     LIMIT 1`,
    [email]
  );

  return rows[0] ?? null;
}

export async function findPublicUserById(id) {
  const { rows } = await pool.query(
    `SELECT id,
            full_name AS "fullName",
            email,
            role,
            is_active AS "isActive",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM public.users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  return rows[0] ?? null;
}

export async function listUsers({ page, limit, search }) {
  const searchPattern = search ? `%${search}%` : null;
  const offset = (page - 1) * limit;
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM public.users
     WHERE ($1::text IS NULL
       OR full_name ILIKE $1
       OR email ILIKE $1)`,
    [searchPattern]
  );
  const { rows } = await pool.query(
    `SELECT id,
            full_name AS "fullName",
            email,
            role,
            is_active AS "isActive",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
     FROM public.users
     WHERE ($1::text IS NULL
       OR full_name ILIKE $1
       OR email ILIKE $1)
     ORDER BY id ASC
     LIMIT $2 OFFSET $3`,
    [searchPattern, limit, offset]
  );

  return {
    users: rows,
    total: countResult.rows[0].total
  };
}

export async function updateUserProfile({ id, fullName, email }) {
  const { rows } = await pool.query(
    `UPDATE public.users
     SET full_name = $2,
         email = $3,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id,
               full_name AS "fullName",
               email,
               role,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [id, fullName, email]
  );

  return rows[0] ?? null;
}

export async function updateUserRole(id, role) {
  const storedRole = await resolveRoleValue(role);
  const { rows } = await pool.query(
    `UPDATE public.users
     SET role = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id,
               full_name AS "fullName",
               email,
               role,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [id, storedRole]
  );

  return rows[0] ?? null;
}

export async function updateUserStatus(id, isActive) {
  const { rows } = await pool.query(
    `UPDATE public.users
     SET is_active = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id,
               full_name AS "fullName",
               email,
               role,
               is_active AS "isActive",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [id, isActive]
  );

  return rows[0] ?? null;
}

import express from 'express';
import { pool } from '../config/database.js';

const router = express.Router();

router.get('/', async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    return response.status(200).json({
      status: 'ok',
      database: 'connected'
    });
  } catch (error) {
    console.error('Health check database query failed:', {
      code: error.code || null,
      name: error.name || 'Error',
      message: error.message || 'Unknown error'
    });
    return response.status(503).json({
      status: 'error',
      database: 'unavailable'
    });
  }
});

export default router;

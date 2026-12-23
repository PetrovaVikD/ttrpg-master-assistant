import { Router } from 'express';
import pool from '../db.js';

const router = Router();

// GET /api/game-systems - Получение списка игровых систем
router.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT id, name FROM game_systems ORDER BY name');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
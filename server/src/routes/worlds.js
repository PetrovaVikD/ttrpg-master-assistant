import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();

router.use(authMiddleware);

// GET /api/worlds - Получение списка игровых миров
router.get('/', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT w.*, gs.name as game_system_name 
       FROM worlds w
       LEFT JOIN game_systems gs ON w.game_system_id = gs.id
       ORDER BY w.created_at DESC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/worlds/:id - Получение данных игрового мира
router.get('/:id', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT w.*, gs.name as game_system_name, gs.character_sheet_schema
       FROM worlds w
       LEFT JOIN game_systems gs ON w.game_system_id = gs.id
       WHERE w.id = $1`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'World not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/worlds - Создание игрового мира
router.post('/', async (req, res) => {
    if (req.user.role !== 'master') {
        return res.status(403).json({ error: 'Only masters can create worlds' });
    }

    const { name, description, game_system_id } = req.body;

    if (!name) {
        return res.status(400).json({ error: 'Name is required' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO worlds (owner_id, name, description, game_system_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
            [req.user.id, name, description || null, game_system_id || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/worlds/:id - Изменение данных игрового мира
router.put('/:id', async (req, res) => {
    const { name, description, game_system_id } = req.body;

    try {
        const result = await queryAsUser(
            req.user.id,
            `UPDATE worlds 
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           game_system_id = COALESCE($3, game_system_id)
       WHERE id = $4
       RETURNING *`,
            [name, description, game_system_id, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'World not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/worlds/:id - Удаление игрового мира
router.delete('/:id', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            'DELETE FROM worlds WHERE id = $1 RETURNING id',
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'World not found' });
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
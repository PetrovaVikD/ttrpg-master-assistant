import { Router } from 'express';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';
import pool from '../db.js';
import crypto from 'crypto';

const router = Router();

router.use(authMiddleware);

// GET / — список кампаний (с фильтром по world_id)
router.get('/', async (req, res) => {
    try {
        let query = `SELECT c.*, w.name as world_name, w.owner_id as world_owner_id 
                 FROM campaigns c 
                 JOIN worlds w ON w.id = c.world_id`;
        const params = [];

        if (req.query.world_id) {
            query += ` WHERE c.world_id = $1`;
            params.push(req.query.world_id);
        }

        query += ` ORDER BY c.created_at DESC`;

        const result = await queryAsUser(req.user.id, query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /join — подключение к кампании по коду (ДОЛЖЕН БЫТЬ ВЫШЕ /:id!)
// Использует SECURITY DEFINER функцию fn_join_campaign_by_code,
// чтобы обойти RLS для публичной операции поиска по коду
router.post('/join', async (req, res) => {
    const { access_code } = req.body;

    if (access_code === undefined || access_code === null || access_code === '') {
        return res.status(400).json({ error: 'access_code is required' });
    }

    const code = String(access_code).replace(/\D/g, '').slice(0, 6);

    if (code.length !== 6) {
        return res.status(400).json({ error: 'Код должен содержать 6 цифр' });
    }

    try {
        const result = await pool.query(
            `SELECT * FROM fn_join_campaign_by_code($1, $2)`,
            [code, req.user.id]
        );

        const row = result.rows[0];

        if (!row.success) {
            const status = row.message.includes('Неверный') ? 404
                : row.message.includes('уже') ? 409
                    : 400;
            return res.status(status).json({ error: row.message });
        }

        res.json({
            success: true,
            campaign_id: row.campaign_id,
            campaign_name: row.campaign_name,
            message: row.message
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /:id — одна кампания (после /join!)
router.get('/:id', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT c.*, w.name as world_name, w.owner_id as world_owner_id
       FROM campaigns c
       JOIN worlds w ON w.id = c.world_id
       WHERE c.id = $1`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST / — создать кампанию (только мастер)
router.post('/', masterOnly, async (req, res) => {
    const { world_id, name, description } = req.body;

    if (!world_id || !name) {
        return res.status(400).json({ error: 'world_id and name are required' });
    }

    // Генерируем 6-значный код доступа как строку
    const access_code = crypto.randomInt(100000, 999999).toString();

    try {
        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO campaigns (world_id, name, description, access_code)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
            [world_id, name, description || null, access_code]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /:id — обновить кампанию (только мастер)
router.put('/:id', masterOnly, async (req, res) => {
    const { name, description } = req.body;

    try {
        const result = await queryAsUser(
            req.user.id,
            `UPDATE campaigns 
       SET name = COALESCE($1, name),
           description = COALESCE($2, description)
       WHERE id = $3
       RETURNING *`,
            [name, description, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /:id — удалить кампанию (только мастер)
router.delete('/:id', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            'DELETE FROM campaigns WHERE id = $1 RETURNING id',
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /:id/participants — участники кампании (только мастер)
router.get('/:id/participants', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT cp.*, u.email, u.role
       FROM campaign_participants cp
       JOIN users u ON u.id = cp.user_id
       WHERE cp.campaign_id = $1
       ORDER BY cp.joined_at DESC`,
            [req.params.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /:id/participants/:user_id — одобрить/отклонить участника (только мастер)
router.put('/:id/participants/:user_id', masterOnly, async (req, res) => {
    const { status } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Status must be "approved" or "rejected"' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `UPDATE campaign_participants 
       SET status = $1
       WHERE campaign_id = $2 AND user_id = $3
       RETURNING *`,
            [status, req.params.id, req.params.user_id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Participant not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
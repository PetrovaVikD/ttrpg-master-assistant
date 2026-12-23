import { Router } from 'express';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';
import pool from '../db.js';
import crypto from 'crypto';

const router = Router();
router.use(authMiddleware);


// GET /api/campaigns/:campaignId/all-participants - Получение списка участников кампании со статусами заявок
router.get('/:campaignId/all-participants', masterOnly, async (req, res) => {
    try {
        const query = `
            SELECT 
                cp.user_id, 
                u.email, 
                cp.status, 
                cp.joined_at
            FROM campaign_participants cp
            INNER JOIN users u ON cp.user_id = u.id
            WHERE cp.campaign_id = $1
            ORDER BY cp.joined_at DESC
        `;
        const result = await queryAsUser(req.user.id, query, [req.params.campaignId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns/:campaignId/participants - Получение списка одобренных участников кампании
router.get('/:campaignId/participants', async (req, res) => {
    try {
        const query = `
            SELECT 
                cp.user_id, 
                u.email, 
                cp.status, 
                cp.joined_at
            FROM campaign_participants cp
            INNER JOIN users u ON cp.user_id = u.id
            WHERE cp.campaign_id = $1 AND cp.status = 'approved'
            ORDER BY u.email ASC
        `;
        const result = await queryAsUser(req.user.id, query, [req.params.campaignId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// POST /api/campaigns/join - Подача заявки на участие в кампании по коду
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
        const result = await pool.query(`SELECT * FROM fn_join_campaign_by_code($1, $2)`, [code, req.user.id]);
        const row = result.rows[0];
        if (!row.success) {
            const status = row.message.includes('Неверный') ? 404 : row.message.includes('уже') ? 409 : 400;
            return res.status(status).json({ error: row.message });
        }
        res.json({ success: true, campaign_id: row.campaign_id, campaign_name: row.campaign_name, message: row.message });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns - Получение списка доступных кампаний
router.get('/', async (req, res) => {
    try {
        let query = `SELECT c.*, w.name as world_name, w.owner_id as world_owner_id FROM campaigns c JOIN worlds w ON w.id = c.world_id`;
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

// GET /api/campaigns/:id - Получение сведений о кампании
router.get('/:id', async (req, res) => {
    try {
        const result = await queryAsUser(req.user.id, `SELECT c.*, w.name as world_name, w.owner_id as world_owner_id FROM campaigns c JOIN worlds w ON w.id = c.world_id WHERE c.id = $1`, [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Campaign not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// POST /api/campaigns - Создание кампании в игровом мире
router.post('/', masterOnly, async (req, res) => {
    const { world_id, name, description } = req.body;

    if (!world_id || !name) {
        return res.status(400).json({
            error: 'world_id and name are required'
        });
    }

    const access_code = crypto
        .randomInt(100000, 999999)
        .toString();

    try {
        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO campaigns
                (world_id, name, description, access_code)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                world_id,
                name,
                description || null,
                access_code
            ]
        );

        res.status(201).json(result.rows[0]);

    } catch (err) {
        if (err.code === '42501') {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        console.error('Campaign creation error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});


// PUT /api/campaigns/:id - Изменение данных кампании
router.put('/:id', masterOnly, async (req, res) => {
    const { name, description } = req.body;
    try {
        const result = await queryAsUser(req.user.id, `UPDATE campaigns SET name = COALESCE($1, name), description = COALESCE($2, description) WHERE id = $3 RETURNING *`, [name, description, req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Campaign not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/campaigns/:id - Удаление кампании
router.delete('/:id', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(req.user.id, 'DELETE FROM campaigns WHERE id = $1 RETURNING id', [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Campaign not found' });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns/:id/participants - Получение списка участников кампании для мастера по дате присоединения
router.get('/:id/participants', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(req.user.id, `SELECT cp.*, u.email, u.role FROM campaign_participants cp JOIN users u ON u.id = cp.user_id WHERE cp.campaign_id = $1 ORDER BY cp.joined_at DESC`, [req.params.id]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/campaigns/:id/participants/:user_id - Одобрение или отклонение заявки игрока
router.put('/:id/participants/:user_id', masterOnly, async (req, res) => {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Status must be "approved" or "rejected"' });
    try {
        const result = await queryAsUser(req.user.id, `UPDATE campaign_participants SET status = $1 WHERE campaign_id = $2 AND user_id = $3 RETURNING *`, [status, req.params.id, req.params.user_id]);
        if (result.rows.length === 0) return res.status(404).json({ error: 'Participant not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/campaigns/:id/session - Запуск или завершение игровой сессии
router.patch('/:id/session', async (req, res) => {
    const { is_active } = req.body;

    if (typeof is_active !== 'boolean') {
        return res.status(400).json({ error: 'is_active must be boolean' });
    }

    try {
        const campaignCheck = await queryAsUser(
            req.user.id,
            `SELECT c.id, c.world_id, w.owner_id
             FROM campaigns c
             JOIN worlds w ON w.id = c.world_id
             WHERE c.id = $1`,
            [parseInt(req.params.id, 10)]
        );

        if (campaignCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }
        if (campaignCheck.rows[0].owner_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied: master only' });
        }

        if (is_active) {
            const mapCheck = await queryAsUser(
                req.user.id,
                `SELECT id FROM maps WHERE campaign_id = $1 AND is_active = TRUE`,
                [parseInt(req.params.id, 10)]
            );
            if (mapCheck.rows.length === 0) {
                return res.status(400).json({
                    error: 'Нельзя запустить сессию без активной карты. Сначала активируйте карту на вкладке "Карты".'
                });
            }
        }

        await queryAsUser(
            req.user.id,
            `UPDATE campaigns SET is_session_active = $1 WHERE id = $2`,
            [is_active, parseInt(req.params.id, 10)]
        );

        res.json({ success: true, is_session_active: is_active });
    } catch (err) {
        console.error('Error toggling session:', err);
        res.status(500).json({ error: err.message });
    }
});

export default router;
import { validateStats } from '../../../shared/validateStats.mjs';
import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url'; 
import {authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);

const ALL_FIELDS = `id, world_id, type, name, race, class, level, linked_npc_id, stats, image_path, created_at, updated_at`;

// GET /api/worlds/:worldId/characters - Получение списка персонажей мира
router.get('/worlds/:worldId/characters', masterOnly, async (req, res) => {
    try {
        const typeFilter = req.query.type ? 'AND c.type = $2' : '';
        const params = [req.params.worldId];

        if (req.query.type) {
            params.push(req.query.type);
        }

        const query = `
            SELECT ${ALL_FIELDS} 
            FROM characters c
            WHERE c.world_id = $1 ${typeFilter}
            ORDER BY c.name ASC
        `;

        const result = await queryAsUser(req.user.id, query, params);

        const characters = result.rows;
        for (let char of characters) {
            if (char.linked_npc_id && req.query.type === 'mpc') {
                const npcRes = await queryAsUser(req.user.id, `SELECT id, name FROM npcs WHERE id = $1`, [char.linked_npc_id]);
                if (npcRes.rows.length > 0) char.linked_npc = npcRes.rows[0];
            }
            if (char.type === 'pc' && char.user_id) {
                const userRes = await queryAsUser(req.user.id, `SELECT email FROM users WHERE id = $1`, [char.user_id]);
                if (userRes.rows.length > 0) char.player_email = userRes.rows[0].email;
            }
        }

        res.json(characters);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/characters/:id - Получение данных персонажа
router.get('/characters/:id', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT 
                c.id, c.world_id, c.type, c.name, c.race, c.class, c.level, 
                c.linked_npc_id, c.stats, c.image_path, c.created_at, c.updated_at,
                ca.user_id, 
                u.email as player_email
             FROM characters c
             LEFT JOIN LATERAL (
                 SELECT ca_inner.user_id 
                 FROM character_assignments ca_inner 
                 WHERE ca_inner.character_id = c.id 
                 LIMIT 1
             ) ca ON true
             LEFT JOIN users u ON u.id = ca.user_id
             WHERE c.id = $1`,
            [req.params.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Character not found' });

        const char = result.rows[0];
        if (char.linked_npc_id) {
            const npcRes = await queryAsUser(req.user.id, `SELECT id, name FROM npcs WHERE id = $1`, [char.linked_npc_id]);
            if (npcRes.rows.length > 0) char.linked_npc = npcRes.rows[0];
        }

        res.json(char);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/worlds/:worldId/characters - Создание персонажа в игровом мире
router.post('/worlds/:worldId/characters', masterOnly, async (req, res) => {
    const {
        type,
        name,
        race,
        class: charClass,
        level,
        linked_npc_id,
        stats,
        image_path
    } = req.body ?? {};

    if (!name || !type) {
        return res.status(400).json({
            error: 'name and type are required'
        });
    }

    if (!['pc', 'mpc'].includes(type)) {
        return res.status(400).json({
            error: 'Invalid character type'
        });
    }

    const error = validateStats(stats, 'character', level);
    if (error) return res.status(400).json({ error });

    try {
        let finalStats = stats;

        if (type === 'mpc' && linked_npc_id && !stats) {
            const npcRes = await queryAsUser(
                req.user.id,
                'SELECT stats FROM npcs WHERE id = $1',
                [linked_npc_id]
            );

            if (
                npcRes.rows.length > 0 &&
                npcRes.rows[0].stats
            ) {
                finalStats = npcRes.rows[0].stats;
                const statsError = validateStats(finalStats, 'character');
                if (statsError) return res.status(400).json({ error: statsError });
            }
        }

        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO characters (
                world_id,
                type,
                name,
                race,
                class,
                level,
                linked_npc_id,
                stats,
                image_path
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
             RETURNING ${ALL_FIELDS}`,
            [
                req.params.worldId,
                type,
                name,
                race,
                charClass,
                level ?? 1,
                linked_npc_id || null,
                finalStats ? JSON.stringify(finalStats) : null,
                image_path
            ]
        );

        res.status(201).json(result.rows[0]);

    } catch (err) {
        if (err.code === '42501') {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        console.error('Character creation error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});


// PUT /api/characters/:id - Изменение данных персонажа
router.put('/characters/:id', async (req, res) => {
    const { name, race, class: charClass, level, linked_npc_id, stats, image_path } = req.body ?? {};

    const error = validateStats(stats, 'character', level);
    if (error) return res.status(400).json({ error });

    try {
        const old = await queryAsUser(req.user.id, `SELECT image_path FROM characters WHERE id = $1`, [req.params.id]);
        const oldImagePath = old.rows[0]?.image_path;

        const result = await queryAsUser(
            req.user.id,
            `UPDATE characters
             SET name = COALESCE($1, name), race = COALESCE($2, race), class = COALESCE($3, class), 
                 level = COALESCE($4, level), linked_npc_id = COALESCE($5, linked_npc_id),
                 stats = COALESCE($6::jsonb, stats), image_path = COALESCE($7, image_path),
                 updated_at = NOW()
             WHERE id = $8
             RETURNING ${ALL_FIELDS}`,
            [name ?? null, race ?? null, charClass ?? null, level ?? null, linked_npc_id ?? null, stats ? JSON.stringify(stats) : null, image_path ?? null, req.params.id]
        );

        if (result.rows.length === 0) return res.status(404).json({ error: 'Character not found' });

        if (oldImagePath && oldImagePath !== image_path) {
            const filePath = path.resolve(__dirname, '..', 'uploads', oldImagePath.replace(/^\/uploads\//, ''));
            try { fs.unlinkSync(filePath); } catch (e) { console.warn('unlink:', e.message); }
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/characters/:id - Удаление персонажа
router.delete('/characters/:id', masterOnly, async (req, res) => {
    try {
        const char = await queryAsUser(req.user.id, `SELECT id, image_path FROM characters WHERE id = $1`, [req.params.id]);
        if (char.rows.length === 0) return res.status(404).json({ error: 'Character not found' });

        await queryAsUser(req.user.id, `DELETE FROM characters WHERE id = $1 RETURNING id`, [req.params.id]);

        if (char.rows[0].image_path) {
            const filePath = path.resolve(__dirname, '..', 'uploads', char.rows[0].image_path.replace(/^\/uploads\//, ''));
            try { fs.unlinkSync(filePath); } catch (e) { console.warn('unlink:', e.message); }
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
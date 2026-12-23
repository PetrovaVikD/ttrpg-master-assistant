import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);

const ALL_FIELDS = `id, world_id, name, gender, race, occupation, residence,
                    image_path, description, master_notes, is_visible_to_players,
                    linked_character_id, created_at, updated_at`;

// GET /api/worlds/:worldId/npcs - Получение списка неигровых персонажей мира
router.get('/worlds/:worldId/npcs', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT n.*, c.name as linked_character_name
             FROM npcs n
             LEFT JOIN characters c ON n.linked_character_id = c.id
             WHERE n.world_id = $1
             ORDER BY n.created_at ASC`,
            [req.params.worldId]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/npcs/:id - Получение данных неигрового персонажа
router.get('/npcs/:id', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ${ALL_FIELDS} FROM npcs WHERE id = $1`,
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'NPC not found' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


// PATCH /api/npcs/:id/visibility - Настройка видимости неигрового персонажа для игроков
router.patch(
    '/npcs/:id/visibility',
    masterOnly,
    async (req, res) => {
        const {
            visible_to_all,
            campaign_ids = []
        } = req.body ?? {};

        if (typeof visible_to_all !== 'boolean') {
            return res.status(400).json({
                error: 'visible_to_all must be boolean'
            });
        }

        if (!Array.isArray(campaign_ids)) {
            return res.status(400).json({
                error: 'campaign_ids must be an array'
            });
        }

        try {
            const npcResult = await queryAsUser(
                req.user.id,
                `SELECT n.id, n.world_id
                 FROM npcs n
                 INNER JOIN worlds w
                    ON w.id = n.world_id
                 WHERE n.id = $1
                   AND w.owner_id = $2`,
                [req.params.id, req.user.id]
            );

            if (npcResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'NPC not found'
                });
            }

            const npc = npcResult.rows[0];

            let campaignIds = [];

            if (!visible_to_all) {
                for (const value of campaign_ids) {
                    if (
                        typeof value !== 'number' &&
                        typeof value !== 'string'
                    ) {
                        return res.status(400).json({
                            error: 'Invalid campaign ID'
                        });
                    }

                    if (
                        typeof value === 'string' &&
                        !/^\d+$/.test(value)
                    ) {
                        return res.status(400).json({
                            error: 'Invalid campaign ID'
                        });
                    }

                    const id = Number(value);

                    if (
                        !Number.isSafeInteger(id) ||
                        id <= 0 ||
                        id > 2147483647
                    ) {
                        return res.status(400).json({
                            error: 'Invalid campaign ID'
                        });
                    }

                    campaignIds.push(id);
                }

                campaignIds = [...new Set(campaignIds)];

                if (campaignIds.length > 0) {
                    const campaigns = await queryAsUser(
                        req.user.id,
                        `SELECT id
                         FROM campaigns
                         WHERE id = ANY($1::integer[])
                           AND world_id = $2`,
                        [campaignIds, npc.world_id]
                    );

                    if (
                        campaigns.rows.length !==
                        campaignIds.length
                    ) {
                        return res.status(400).json({
                            error: 'Invalid campaign for this NPC'
                        });
                    }
                }
            }

            const updated = await queryAsUser(
                req.user.id,
                `UPDATE npcs
                 SET is_visible_to_players = $1
                 WHERE id = $2
                 RETURNING id`,
                [visible_to_all, npc.id]
            );

            if (updated.rows.length === 0) {
                return res.status(404).json({
                    error: 'NPC not found'
                });
            }

            await queryAsUser(
                req.user.id,
                `DELETE FROM campaign_visible_npcs
                 WHERE npc_id = $1`,
                [npc.id]
            );

            if (!visible_to_all) {
                for (const cid of campaignIds) {
                    await queryAsUser(
                        req.user.id,
                        `INSERT INTO campaign_visible_npcs (
                            campaign_id,
                            npc_id
                         )
                         VALUES ($1, $2)
                         ON CONFLICT DO NOTHING`,
                        [cid, npc.id]
                    );
                }
            }

            res.json({ success: true });

        } catch (err) {
            if (err.code === '42501') {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            if (
                err.code === '22P02' ||
                err.code === '22003' ||
                err.code === '23503'
            ) {
                return res.status(400).json({
                    error: 'Invalid identifier'
                });
            }

            console.error('NPC visibility error:', err);

            res.status(500).json({
                error: 'Internal server error'
            });
        }
    }
);


// POST /api/worlds/:worldId/npcs - Создание неигрового персонажа
router.post('/worlds/:worldId/npcs', masterOnly, async (req, res) => {
    const { name, gender, race, occupation, residence, description,
        master_notes, is_visible_to_players, image_path, linked_character_id } = req.body;

    if (!name) {
        return res.status(400).json({ error: 'name is required' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO npcs (world_id, name, gender, race, occupation, residence,
                              description, master_notes, is_visible_to_players, image_path, linked_character_id)
             VALUES ($1, $2, $3::npc_gender, $4, $5, $6, $7, $8, $9, $10, $11)
             RETURNING ${ALL_FIELDS}`,
            [
                req.params.worldId, name,
                gender || null, race || null, occupation || null, residence || null,
                description || null, master_notes || null,
                is_visible_to_players ?? false, image_path || null,
                linked_character_id ? parseInt(linked_character_id, 10) : null
            ]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '42501') {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        console.error('Create NPC error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

// PUT /api/npcs/:id - Изменение данных неигрового персонажа
router.put('/npcs/:id', masterOnly, async (req, res) => {
    const { name, gender, race, occupation, residence, description,
        master_notes, is_visible_to_players, image_path, linked_character_id } = req.body;

    try {
        const old = await queryAsUser(
            req.user.id, `SELECT image_path FROM npcs WHERE id = $1`, [req.params.id]
        );
        const oldImagePath = old.rows[0]?.image_path;

        const result = await queryAsUser(
            req.user.id,
            `UPDATE npcs
             SET name = COALESCE($1, name),
                 gender = COALESCE($2::npc_gender, gender),
                 race = COALESCE($3, race),
                 occupation = COALESCE($4, occupation),
                 residence = COALESCE($5, residence),
                 description = COALESCE($6, description),
                 master_notes = COALESCE($7, master_notes),
                 is_visible_to_players = COALESCE($8, is_visible_to_players),
                 image_path = COALESCE($9, image_path),
                 linked_character_id = COALESCE($10, linked_character_id),
                 updated_at = NOW()
             WHERE id = $11
             RETURNING ${ALL_FIELDS}`,
            [
                name ?? null, gender ?? null, race ?? null, occupation ?? null,
                residence ?? null, description ?? null, master_notes ?? null,
                is_visible_to_players ?? null, image_path ?? null,
                linked_character_id ? parseInt(linked_character_id, 10) : null,
                req.params.id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'NPC not found' });
        }

        if (oldImagePath && oldImagePath !== image_path) {
            const filePath = path.resolve('uploads', oldImagePath.replace(/^\/uploads\//, ''));
            try { fs.unlinkSync(filePath); } catch (e) { console.warn('unlink:', e.message); }
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/npcs/:id - Удаление неигрового персонажа
router.delete('/npcs/:id', masterOnly, async (req, res) => {
    try {
        const old = await queryAsUser(
            req.user.id, `SELECT image_path FROM npcs WHERE id = $1`, [req.params.id]
        );

        const result = await queryAsUser(
            req.user.id,
            `DELETE FROM npcs WHERE id = $1 RETURNING id`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'NPC not found' });
        }

        if (old.rows[0]?.image_path) {
            const filePath = path.resolve('uploads', old.rows[0].image_path.replace(/^\/uploads\//, ''));
            try { fs.unlinkSync(filePath); } catch (e) { console.warn('unlink:', e.message); }
        }

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
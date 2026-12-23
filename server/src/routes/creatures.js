import { validateStats } from '../../../shared/validateStats.mjs';
import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);

const ALL_FIELDS = `id, world_id, owner_id, name, type, image_path, description, 
                    stats, is_builtin, created_at, updated_at`;

// GET /api/worlds/:worldId/creatures - Получение списка всех существ мира, отсортированных по имени
router.get('/worlds/:worldId/creatures', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ${ALL_FIELDS} 
             FROM creatures 
             WHERE world_id = $1 OR is_builtin = TRUE 
             ORDER BY is_builtin DESC, name ASC`,
            [req.params.worldId]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/creatures/:id - Получение данных существа
router.get('/creatures/:id', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ${ALL_FIELDS} FROM creatures WHERE id = $1`,
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Creature not found' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/worlds/:worldId/creatures - Добавление существа в бестиарий мира
router.post('/worlds/:worldId/creatures', masterOnly, async (req, res) => {
    const { name, type, description, stats, image_path } = req.body ?? {};

    if (!name) {
        return res.status(400).json({ error: 'name is required' });
    }

    const error = validateStats(stats, 'creature', req.body?.level);
    if (error) return res.status(400).json({ error });

    try {
        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO creatures (world_id, owner_id, name, type, description, stats, image_path, is_builtin)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, FALSE)
             RETURNING ${ALL_FIELDS}`,
            [
                req.params.worldId,
                req.user.id,
                name,
                type || null,
                description || null,
                stats ? JSON.stringify(stats) : null,
                image_path || null
            ]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '42501') {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        console.error('Create creature error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});


// PUT /api/creatures/:id - Изменение данных существа
router.put('/creatures/:id', masterOnly, async (req, res) => {
    const {
        name,
        type,
        description,
        stats,
        image_path
    } = req.body ?? {};

    const error = validateStats(stats, 'creature', req.body?.level);
    if (error) return res.status(400).json({ error });

    try {
        const old = await queryAsUser(
            req.user.id,
            `SELECT id, image_path, is_builtin
             FROM creatures
             WHERE id = $1`,
            [req.params.id]
        );

        if (old.rows.length === 0) {
            return res.status(404).json({
                error: 'Creature not found'
            });
        }

        if (old.rows[0].is_builtin) {
            return res.status(403).json({
                error: 'Встроенных существ изменять нельзя'
            });
        }

        const oldImagePath = old.rows[0].image_path;

        const result = await queryAsUser(
            req.user.id,
            `UPDATE creatures
             SET name = COALESCE($1, name),
                 type = COALESCE($2, type),
                 description = COALESCE($3, description),
                 stats = COALESCE($4::jsonb, stats),
                 image_path = COALESCE($5, image_path),
                 updated_at = NOW()
             WHERE id = $6
               AND is_builtin = FALSE
             RETURNING ${ALL_FIELDS}`,
            [
                name ?? null,
                type ?? null,
                description ?? null,
                stats ? JSON.stringify(stats) : null,
                image_path ?? null,
                req.params.id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Creature not found'
            });
        }

        const newImagePath = result.rows[0].image_path;

        if (
            oldImagePath &&
            oldImagePath !== newImagePath
        ) {
            const filePath = path.resolve(
                'uploads',
                oldImagePath.replace(/^\/uploads\//, '')
            );

            try {
                fs.unlinkSync(filePath);
            } catch (e) {
                console.warn(
                    `Не удалось удалить старый файл ${filePath}:`,
                    e.message
                );
            }
        }

        res.json(result.rows[0]);

    } catch (err) {
        if (err.code === '42501') {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        console.error('Update creature error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});


// DELETE /api/creatures/:id - Удаление существа из бестиария
router.delete('/creatures/:id', masterOnly, async (req, res) => {
    try {
        const creature = await queryAsUser(
            req.user.id,
            `SELECT id, image_path, is_builtin
             FROM creatures
             WHERE id = $1`,
            [req.params.id]
        );

        if (creature.rows.length === 0) {
            return res.status(404).json({
                error: 'Creature not found'
            });
        }

        if (creature.rows[0].is_builtin) {
            return res.status(403).json({
                error: 'Встроенных существ удалять нельзя'
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `DELETE FROM creatures
             WHERE id = $1
               AND is_builtin = FALSE
             RETURNING id, image_path`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Creature not found'
            });
        }

        const imagePath = result.rows[0].image_path;

        if (imagePath) {
            const filePath = path.resolve(
                'uploads',
                imagePath.replace(/^\/uploads\//, '')
            );

            try {
                fs.unlinkSync(filePath);
            } catch (e) {
                console.warn(
                    `Не удалось удалить файл ${filePath}:`,
                    e.message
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

        console.error('Delete creature error:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});


export default router;
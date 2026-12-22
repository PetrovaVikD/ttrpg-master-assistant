
import { Router } from 'express';
import fs from 'fs';
import path from 'path';

import {
    authMiddleware,
    masterOnly
} from '../middleware/auth.js';

import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);

const ALL_FIELDS = `
    id, world_id, owner_id, name, rarity,
    image_path, description,
    is_visible_to_players, properties,
    is_builtin, created_at, updated_at
`;

function parsePositiveId(value) {
    if (
        typeof value !== 'number' &&
        (
            typeof value !== 'string' ||
            !/^\d+$/.test(value)
        )
    ) {
        return null;
    }

    const number = Number(value);

    if (
        !Number.isSafeInteger(number) ||
        number <= 0 ||
        number > 2147483647
    ) {
        return null;
    }

    return number;
}

function handleItemError(res, err) {
    if (err.code === '42501') {
        return res.status(403).json({
            error: 'Access denied'
        });
    }

    if (
        ['22P02', '22003', '22001', '23503']
            .includes(err.code)
    ) {
        return res.status(400).json({
            error: 'Invalid item data'
        });
    }

    console.error('Item error:', err);

    return res.status(500).json({
        error: 'Internal server error'
    });
}

function removeImage(imagePath) {
    if (
        typeof imagePath !== 'string' ||
        !imagePath.startsWith('/uploads/')
    ) {
        return;
    }

    const uploadsDir = path.resolve('uploads');

    const filePath = path.resolve(
        uploadsDir,
        imagePath.replace(/^\/uploads\//, '')
    );

    const relative = path.relative(
        uploadsDir,
        filePath
    );

    if (
        !relative ||
        relative === '..' ||
        relative.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relative)
    ) {
        return;
    }

    try {
        fs.unlinkSync(filePath);
    } catch (err) {
        console.warn('unlink:', err.message);
    }
}

// GET /api/worlds/:worldId/items - Получение списка всех предметов мира + встроенных
router.get('/worlds/:worldId/items', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT i.*,
                    COALESCE(
                        array_agg(cvi.campaign_id)
                        FILTER (
                            WHERE cvi.campaign_id IS NOT NULL
                        ),
                        '{}'
                    ) AS visible_campaign_ids
             FROM items i
             LEFT JOIN campaign_visible_items cvi
                 ON cvi.item_id = i.id
             WHERE i.world_id = $1
                OR i.is_builtin = TRUE
             GROUP BY i.id
             ORDER BY i.is_builtin DESC, i.name ASC`,
            [req.params.worldId]
        );

        res.json(result.rows);

    } catch (err) {
        return handleItemError(res, err);
    }
});

// GET /api/items/:id - Получение данных одного предмета по ID
router.get('/items/:id', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ${ALL_FIELDS}
             FROM items
             WHERE id = $1`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Item not found'
            });
        }

        res.json(result.rows[0]);

    } catch (err) {
        return handleItemError(res, err);
    }
});


// PATCH /api/items/:id/visibility - Изменение видимости предмета
router.patch(
    '/items/:id/visibility',
    masterOnly,
    async (req, res) => {
        const {
            visible_to_all,
            campaign_ids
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
            const itemResult = await queryAsUser(
                req.user.id,
                `SELECT id, world_id, owner_id, is_builtin
                 FROM items
                 WHERE id = $1`,
                [req.params.id]
            );

            if (itemResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Item not found'
                });
            }

            const item = itemResult.rows[0];

            if (item.is_builtin) {
                return res.status(403).json({
                    error: 'Встроенные предметы изменять нельзя'
                });
            }

            if (item.owner_id !== req.user.id) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            const parsedIds = campaign_ids.map(
                parsePositiveId
            );

            if (parsedIds.some(id => id === null)) {
                return res.status(400).json({
                    error: 'Invalid campaign ID'
                });
            }

            const uniqueIds = [...new Set(parsedIds)];

            if (uniqueIds.length > 0) {
                const campaigns = await queryAsUser(
                    req.user.id,
                    `SELECT id
                     FROM campaigns
                     WHERE world_id = $1
                       AND id = ANY($2::integer[])`,
                    [item.world_id, uniqueIds]
                );

                if (
                    campaigns.rows.length !==
                    uniqueIds.length
                ) {
                    return res.status(400).json({
                        error: 'Invalid campaign selection'
                    });
                }
            }

            const updated = await queryAsUser(
                req.user.id,
                `UPDATE items
                 SET is_visible_to_players = $1
                 WHERE id = $2
                   AND owner_id = $3
                   AND is_builtin = FALSE
                 RETURNING id`,
                [
                    visible_to_all,
                    item.id,
                    req.user.id
                ]
            );

            if (updated.rows.length === 0) {
                return res.status(404).json({
                    error: 'Item not found'
                });
            }

            await queryAsUser(
                req.user.id,
                `DELETE FROM campaign_visible_items
                 WHERE item_id = $1`,
                [item.id]
            );

            if (!visible_to_all) {
                for (const campaignId of uniqueIds) {
                    await queryAsUser(
                        req.user.id,
                        `INSERT INTO campaign_visible_items (
                            campaign_id,
                            item_id
                         )
                         VALUES ($1, $2)
                         ON CONFLICT DO NOTHING`,
                        [campaignId, item.id]
                    );
                }
            }

            res.json({ success: true });

        } catch (err) {
            return handleItemError(res, err);
        }
    }
);


// POST /api/worlds/:worldId/items - Создание нового предмета
router.post(
    '/worlds/:worldId/items',
    masterOnly,
    async (req, res) => {
        const {
            name,
            rarity,
            description,
            properties,
            image_path,
            is_visible_to_players
        } = req.body ?? {};

        if (
            typeof name !== 'string' ||
            !name.trim() ||
            typeof rarity !== 'string' ||
            !rarity.trim()
        ) {
            return res.status(400).json({
                error: 'name and rarity are required'
            });
        }

        if (
            is_visible_to_players != null &&
            typeof is_visible_to_players !== 'boolean'
        ) {
            return res.status(400).json({
                error: 'Invalid visibility value'
            });
        }

        try {
            const result = await queryAsUser(
                req.user.id,
                `INSERT INTO items (
                    world_id,
                    owner_id,
                    name,
                    rarity,
                    description,
                    properties,
                    image_path,
                    is_visible_to_players,
                    is_builtin
                 )
                 VALUES (
                    $1, $2, $3, $4, $5,
                    $6::jsonb, $7, $8, FALSE
                 )
                 RETURNING ${ALL_FIELDS}`,
                [
                    req.params.worldId,
                    req.user.id,
                    name.trim(),
                    rarity.trim(),
                    description || null,
                    properties
                        ? JSON.stringify(properties)
                        : null,
                    image_path || null,
                    is_visible_to_players ?? false
                ]
            );

            res.status(201).json(result.rows[0]);

        } catch (err) {
            return handleItemError(res, err);
        }
    }
);


// PUT /api/items/:id - Обновление данных предмета
router.put(
    '/items/:id',
    masterOnly,
    async (req, res) => {
        const {
            name,
            rarity,
            description,
            properties,
            image_path,
            is_visible_to_players
        } = req.body ?? {};

        if (
            name != null &&
            (
                typeof name !== 'string' ||
                !name.trim()
            )
        ) {
            return res.status(400).json({
                error: 'Invalid name'
            });
        }

        if (
            rarity != null &&
            (
                typeof rarity !== 'string' ||
                !rarity.trim()
            )
        ) {
            return res.status(400).json({
                error: 'Invalid rarity'
            });
        }

        if (
            is_visible_to_players != null &&
            typeof is_visible_to_players !== 'boolean'
        ) {
            return res.status(400).json({
                error: 'Invalid visibility value'
            });
        }

        try {
            const old = await queryAsUser(
                req.user.id,
                `SELECT id, owner_id, image_path, is_builtin
                 FROM items
                 WHERE id = $1`,
                [req.params.id]
            );

            if (old.rows.length === 0) {
                return res.status(404).json({
                    error: 'Item not found'
                });
            }

            const item = old.rows[0];

            if (item.is_builtin) {
                return res.status(403).json({
                    error: 'Встроенные предметы изменять нельзя'
                });
            }

            if (item.owner_id !== req.user.id) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `UPDATE items
                 SET name = COALESCE($1, name),
                     rarity = COALESCE($2, rarity),
                     description = COALESCE($3, description),
                     properties = COALESCE($4::jsonb, properties),
                     image_path = COALESCE($5, image_path),
                     is_visible_to_players =
                         COALESCE($6, is_visible_to_players),
                     updated_at = NOW()
                 WHERE id = $7
                   AND owner_id = $8
                   AND is_builtin = FALSE
                 RETURNING ${ALL_FIELDS}`,
                [
                    name == null ? null : name.trim(),
                    rarity == null ? null : rarity.trim(),
                    description ?? null,
                    properties
                        ? JSON.stringify(properties)
                        : null,
                    image_path ?? null,
                    is_visible_to_players ?? null,
                    req.params.id,
                    req.user.id
                ]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Item not found'
                });
            }

            const newImagePath = result.rows[0].image_path;

            if (
                item.image_path &&
                item.image_path !== newImagePath
            ) {
                removeImage(item.image_path);
            }

            res.json(result.rows[0]);

        } catch (err) {
            return handleItemError(res, err);
        }
    }
);


// DELETE /api/items/:id - Удаление предмета (встроенные удалять нельзя)
router.delete(
    '/items/:id',
    masterOnly,
    async (req, res) => {
        try {
            const itemResult = await queryAsUser(
                req.user.id,
                `SELECT id, owner_id, image_path, is_builtin
                 FROM items
                 WHERE id = $1`,
                [req.params.id]
            );

            if (itemResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Item not found'
                });
            }

            const item = itemResult.rows[0];

            if (item.is_builtin) {
                return res.status(403).json({
                    error: 'Встроенные предметы удалять нельзя'
                });
            }

            if (item.owner_id !== req.user.id) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `DELETE FROM items
                 WHERE id = $1
                   AND owner_id = $2
                   AND is_builtin = FALSE
                 RETURNING id, image_path`,
                [req.params.id, req.user.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Item not found'
                });
            }

            removeImage(result.rows[0].image_path);

            res.json({ success: true });

        } catch (err) {
            return handleItemError(res, err);
        }
    }
);

export default router;


import { Router } from 'express';

import {
    authMiddleware,
    masterOnly
} from '../middleware/auth.js';

import pool, { queryAsUser } from '../db.js';

const router = Router();

router.use(authMiddleware);

// ============================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================

function parseId(value) {
    if (
        typeof value !== 'string' ||
        !/^\d+$/.test(value)
    ) {
        return null;
    }

    const id = Number(value);

    if (
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        id > 2147483647
    ) {
        return null;
    }

    return id;
}

function isValidName(name) {
    return (
        typeof name === 'string' &&
        name.trim().length > 0 &&
        name.trim().length <= 100
    );
}

function isValidImagePath(imagePath) {
    return (
        typeof imagePath === 'string' &&
        imagePath.length <= 255 &&
        /^\/uploads\/maps\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp|gif|bmp|avif)$/i
            .test(imagePath)
    );
}

function handleError(res, err) {
    console.error('Maps API error:', err);

    if (err.code === '23505') {
        return res.status(409).json({
            error: 'Конфликт состояния карты'
        });
    }

    return res.status(500).json({
        error: 'Внутренняя ошибка сервера'
    });
}

// ============================================
// ПРОВЕРКА ДОСТУПА К КАМПАНИИ
// ============================================

async function campaignAccess(req, res, next) {
    try {
        const campaignId = parseId(
            req.params.campaignId
        );

        if (!campaignId) {
            return res.status(400).json({
                error: 'Некорректный ID кампании'
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `SELECT
                c.id,
                c.world_id,
                w.owner_id
             FROM campaigns c
             JOIN worlds w
                ON w.id = c.world_id
             WHERE c.id = $1`,
            [campaignId]
        );

        const campaign = result.rows[0];

        if (!campaign) {
            return res.status(404).json({
                error: 'Кампания не найдена'
            });
        }

        if (
            req.user.role !== 'master' ||
            Number(campaign.owner_id) !== req.user.id
        ) {
            return res.status(403).json({
                error: 'Нет доступа к кампании'
            });
        }

        req.campaign = campaign;
        req.campaignId = campaignId;

        next();

    } catch (err) {
        return handleError(res, err);
    }
}

// ============================================
// ПРОВЕРКА ДОСТУПА К КАРТЕ
// ============================================

async function mapAccess(req, res, next) {
    try {
        const mapId = parseId(req.params.mapId);

        if (!mapId) {
            return res.status(400).json({
                error: 'Некорректный ID карты'
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `SELECT *
             FROM maps
             WHERE id = $1
               AND campaign_id = $2`,
            [mapId, req.campaignId]
        );

        const map = result.rows[0];

        if (!map) {
            return res.status(404).json({
                error: 'Карта не найдена'
            });
        }

        req.map = map;
        req.mapId = mapId;

        next();

    } catch (err) {
        return handleError(res, err);
    }
}

// ============================================
// ТРАНЗАКЦИЯ ДЛЯ ИЗМЕНЕНИЯ СОСТОЯНИЯ КАРТ
// ============================================

async function withMapTransaction(req, callback) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        await client.query(
            `SELECT set_config(
                'app.user_id',
                $1,
                true
            )`,
            [String(req.user.id)]
        );

        await client.query(
            `SELECT pg_advisory_xact_lock(
                $1::integer,
                $2::integer
            )`,
            [42001, req.campaignId]
        );

        const access = await client.query(
            `SELECT c.id
             FROM campaigns c
             JOIN worlds w
                ON w.id = c.world_id
             WHERE c.id = $1
               AND w.owner_id = $2`,
            [req.campaignId, req.user.id]
        );

        if (!access.rows.length) {
            const error = new Error(
                'Нет доступа к кампании'
            );

            error.status = 403;
            throw error;
        }

        const result = await callback(client);

        await client.query('COMMIT');

        return result;

    } catch (err) {
        await client.query('ROLLBACK');
        throw err;

    } finally {
        client.release();
    }
}

function handleTransactionError(res, err) {
    if (err.status === 403 || err.status === 404) {
        return res.status(err.status).json({
            error: err.message
        });
    }

    return handleError(res, err);
}

// ============================================
// GET: СПИСОК КАРТ КАМПАНИИ
// ============================================

router.get(
    '/:campaignId/maps',
    masterOnly,
    campaignAccess,
    async (req, res) => {
        try {
            const result = await queryAsUser(
                req.user.id,
                `SELECT
                    id,
                    campaign_id,
                    name,
                    background_image_path,
                    master_layer,
                    drawing_layer,
                    fog_of_war,
                    is_active,
                    created_at,
                    updated_at,
                    version
                 FROM maps
                 WHERE campaign_id = $1
                 ORDER BY
                    is_active DESC,
                    created_at ASC,
                    id ASC`,
                [req.campaignId]
            );

            return res.json(result.rows);

        } catch (err) {
            return handleError(res, err);
        }
    }
);

// ============================================
// GET: ПОЛУЧЕНИЕ ОДНОЙ КАРТЫ
// ============================================

router.get(
    '/:campaignId/maps/:mapId',
    masterOnly,
    campaignAccess,
    mapAccess,
    (req, res) => {
        return res.json(req.map);
    }
);

// ============================================
// POST: СОЗДАНИЕ КАРТЫ
// ============================================

router.post(
    '/:campaignId/maps',
    masterOnly,
    campaignAccess,
    async (req, res) => {
        try {
            const {
                name,
                background_image_path,
                is_active
            } = req.body || {};

            if (!isValidName(name)) {
                return res.status(400).json({
                    error: 'Название карты должно содержать от 1 до 100 символов'
                });
            }

            if (!isValidImagePath(background_image_path)) {
                return res.status(400).json({
                    error: 'Некорректный путь к изображению карты'
                });
            }

            if (
                is_active !== undefined &&
                typeof is_active !== 'boolean'
            ) {
                return res.status(400).json({
                    error: 'Некорректное состояние активности карты'
                });
            }

            // Новая карта ВСЕГДА создаётся скрытой.
            // Публикация выполняется отдельным действием мастера.
            const map = await withMapTransaction(
                req,
                async (client) => {
                    const result = await client.query(
                        `INSERT INTO maps (
                            campaign_id,
                            name,
                            background_image_path,
                            master_layer,
                            drawing_layer,
                            fog_of_war,
                            is_active
                         )
                         VALUES (
                            $1,
                            $2,
                            $3,
                            $4::jsonb,
                            $5::jsonb,
                            $6::jsonb,
                            FALSE
                         )
                         RETURNING *`,
                        [
                            req.campaignId,
                            name.trim(),
                            background_image_path,
                            JSON.stringify([]),
                            JSON.stringify([]),
                            JSON.stringify([])
                        ]
                    );

                    return result.rows[0];
                }
            );

            return res.status(201).json(map);

        } catch (err) {
            return handleTransactionError(res, err);
        }
    }
);

// ============================================
// PATCH: СОХРАНЕНИЕ СЛОЁВ РИСОВАНИЯ И ТУМАНА
// ============================================

router.patch(
    '/:campaignId/maps/:mapId/layers',
    masterOnly,
    campaignAccess,
    mapAccess,
    async (req, res) => {
        try {
            const body = req.body || {};
            const fields = ['drawing_layer', 'master_layer', 'fog_of_war'];
            for (const field of fields) {
                if (!Array.isArray(body[field])) {
                    return res.status(400).json({ error: `Поле ${field} должно быть массивом` });
                }
                if (body[field].length > 5000) {
                    return res.status(413).json({ error: `Слишком много объектов в поле ${field}` });
                }
            }
            const serialized = JSON.stringify({
                drawing_layer: body.drawing_layer,
                master_layer: body.master_layer,
                fog_of_war: body.fog_of_war
            });
            if (Buffer.byteLength(serialized, 'utf8') > 4 * 1024 * 1024) {
                return res.status(413).json({ error: 'Слои карты слишком велики' });
            }
            const updated = await withMapTransaction(req, async client => {
                const result = await client.query(
                    `UPDATE maps
                     SET drawing_layer = $1::jsonb,
                         master_layer = $2::jsonb,
                         fog_of_war = $3::jsonb,
                         updated_at = CURRENT_TIMESTAMP,
                         version = version + 1
                     WHERE id = $4 AND campaign_id = $5
                     RETURNING *`,
                    [JSON.stringify(body.drawing_layer), JSON.stringify(body.master_layer), JSON.stringify(body.fog_of_war), req.mapId, req.campaignId]
                );
                return result.rows[0];
            });
            return res.json(updated);
        } catch (err) {
            return handleTransactionError(res, err);
        }
    }
);

// ============================================
// PATCH: ИЗМЕНЕНИЕ КАРТЫ
// ============================================

router.patch(
    '/:campaignId/maps/:mapId',
    masterOnly,
    campaignAccess,
    mapAccess,
    async (req, res) => {
        try {
            const body = req.body || {};

            const updates = [];
            const values = [];

            const allowedFields = [
                'name',
                'background_image_path'
            ];

            const unknownFields = Object.keys(body)
                .filter(key => !allowedFields.includes(key));

            if (unknownFields.length > 0) {
                return res.status(400).json({
                    error: 'Переданы недопустимые поля',
                    fields: unknownFields
                });
            }

            if (body.name !== undefined) {
                if (!isValidName(body.name)) {
                    return res.status(400).json({
                        error: 'Некорректное название карты'
                    });
                }

                values.push(body.name.trim());

                updates.push(
                    `name = $${values.length}`
                );
            }

            if (body.background_image_path !== undefined) {
                if (
                    !isValidImagePath(
                        body.background_image_path
                    )
                ) {
                    return res.status(400).json({
                        error: 'Некорректный путь к изображению'
                    });
                }

                values.push(body.background_image_path);

                updates.push(
                    `background_image_path = $${values.length}`
                );
            }

            if (!updates.length) {
                return res.status(400).json({
                    error: 'Нет данных для обновления'
                });
            }

            updates.push(
                'updated_at = CURRENT_TIMESTAMP'
            );

            values.push(req.mapId);

            const mapIdIndex = values.length;

            values.push(req.campaignId);

            const campaignIdIndex = values.length;

            const result = await queryAsUser(
                req.user.id,
                `UPDATE maps
                 SET ${updates.join(', ')}
                 WHERE id = $${mapIdIndex}
                   AND campaign_id = $${campaignIdIndex}
                 RETURNING *`,
                values
            );

            if (!result.rows.length) {
                return res.status(404).json({
                    error: 'Карта не найдена'
                });
            }

            return res.json(result.rows[0]);

        } catch (err) {
            return handleError(res, err);
        }
    }
);

// ============================================
// PATCH: АКТИВАЦИЯ И ДЕАКТИВАЦИЯ КАРТЫ
// ============================================

// PATCH /api/campaigns/:campaignId/maps/:mapId/activate
//
// { "is_active": true }  — показать карту игрокам
// { "is_active": false } — скрыть карту от игроков
//
// Если is_active не передан, старый клиент
// по-прежнему сможет активировать карту.

router.patch(
    '/:campaignId/maps/:mapId/activate',
    masterOnly,
    campaignAccess,
    mapAccess,
    async (req, res) => {
        try {
            const body = req.body || {};

            const requestedActive =
                body.is_active === undefined
                    ? true
                    : body.is_active;

            if (typeof requestedActive !== 'boolean') {
                return res.status(400).json({
                    error: 'Поле is_active должно быть логическим значением'
                });
            }

            const unknownFields = Object.keys(body)
                .filter(key => key !== 'is_active');

            if (unknownFields.length > 0) {
                return res.status(400).json({
                    error: 'Переданы недопустимые поля',
                    fields: unknownFields
                });
            }

            const map = await withMapTransaction(
                req,
                async (client) => {
                    const current = await client.query(
                        `SELECT *
                         FROM maps
                         WHERE id = $1
                           AND campaign_id = $2
                         FOR UPDATE`,
                        [req.mapId, req.campaignId]
                    );

                    if (!current.rows.length) {
                        const error = new Error(
                            'Карта не найдена'
                        );

                        error.status = 404;
                        throw error;
                    }

                    if (!requestedActive) {
                        const result = await client.query(
                            `UPDATE maps
                             SET
                                is_active = FALSE,
                                updated_at = CURRENT_TIMESTAMP
                             WHERE id = $1
                               AND campaign_id = $2
                             RETURNING *`,
                            [req.mapId, req.campaignId]
                        );

                        return result.rows[0];
                    }

                    // Карта уже активна.
                    if (current.rows[0].is_active) {
                        return current.rows[0];
                    }

                    await client.query(
                        `UPDATE maps
                         SET
                            is_active = FALSE,
                            updated_at = CURRENT_TIMESTAMP
                         WHERE campaign_id = $1
                           AND is_active = TRUE`,
                        [req.campaignId]
                    );

                    const result = await client.query(
                        `UPDATE maps
                         SET
                            is_active = TRUE,
                            updated_at = CURRENT_TIMESTAMP
                         WHERE id = $1
                           AND campaign_id = $2
                         RETURNING *`,
                        [req.mapId, req.campaignId]
                    );

                    return result.rows[0];
                }
            );

            return res.json(map);

        } catch (err) {
            return handleTransactionError(res, err);
        }
    }
);

// ============================================
// DELETE: УДАЛЕНИЕ КАРТЫ
// ============================================

router.delete(
    '/:campaignId/maps/:mapId',
    masterOnly,
    campaignAccess,
    mapAccess,
    async (req, res) => {
        try {
            const result = await withMapTransaction(
                req,
                async (client) => {
                    const deleted = await client.query(
                        `DELETE FROM maps
                         WHERE id = $1
                           AND campaign_id = $2
                         RETURNING id, is_active`,
                        [req.mapId, req.campaignId]
                    );

                    if (!deleted.rows.length) {
                        const error = new Error(
                            'Карта не найдена'
                        );

                        error.status = 404;
                        throw error;
                    }

                    // Не активируем следующую карту автоматически.
                    // Если удалена активная карта, activeMapId будет null.
                    const active = await client.query(
                        `SELECT id
                         FROM maps
                         WHERE campaign_id = $1
                           AND is_active = TRUE
                         LIMIT 1`,
                        [req.campaignId]
                    );

                    const activeMapId =
                        active.rows[0]?.id ?? null;

                    return {
                        success: true,
                        deletedMapId: deleted.rows[0].id,
                        activeMapId
                    };
                }
            );

            return res.json(result);

        } catch (err) {
            return handleTransactionError(res, err);
        }
    }
);

export default router;

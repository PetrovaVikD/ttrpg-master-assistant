import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();

router.use(authMiddleware);

// ============================================
// ПРОВЕРКА ПРАВ МАСТЕРА
// ============================================

function requireMaster(req, res, next) {
    if (req.user?.role !== 'master') {
        return res.status(403).json({
            error: 'Доступ разрешён только мастеру'
        });
    }

    next();
}

router.use(requireMaster);

// ============================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================

function parseId(value) {
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0
        ? id
        : null;
}

function isNumber(value, min, max) {
    return typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= min &&
        value <= max;
}

async function getOwnedMap(userId, mapId) {
    const result = await queryAsUser(
        userId,
        `
        SELECT
            m.id,
            m.campaign_id,
            c.world_id

        FROM maps m

        JOIN campaigns c
            ON c.id = m.campaign_id

        JOIN worlds w
            ON w.id = c.world_id

        WHERE m.id = $1
          AND w.owner_id = $2

        LIMIT 1
        `,
        [mapId, userId],
        'master'
    );

    return result.rows[0] ?? null;
}

async function validateTokenReferences(
    userId,
    worldId,
    references
) {
    const fields = [
        ['character_id', 'characters'],
        ['npc_id', 'npcs'],
        ['creature_id', 'creatures']
    ];

    const selected = fields.filter(
        ([field]) => references[field] != null
    );

    if (selected.length > 1) {
        return 'Токен может ссылаться только на один объект';
    }

    for (const [field, table] of selected) {
        const id = parseId(references[field]);

        if (!id) {
            return `Некорректный ${field}`;
        }

        const result = await queryAsUser(
            userId,
            `
            SELECT id
            FROM ${table}
            WHERE id = $1
              AND (
                    world_id = $2
                    ${table === 'creatures' ? "OR (world_id IS NULL AND is_builtin = TRUE)" : ''}
              )
            LIMIT 1
            `,
            [id, worldId],
            'master'
        );

        if (!result.rows.length) {
            return 'Связанный объект не найден в мире карты';
        }
    }

    return null;
}

const TOKEN_FIELDS = [
    'x',
    'y',
    'size',
    'rotation',
    'label',
    'image_path',
    'character_id',
    'npc_id',
    'creature_id',
    'is_visible_to_players'
];

const TOKEN_SELECT = `
    id,
    map_id,
    character_id,
    npc_id,
    creature_id,
    label,
    image_path,
    x,
    y,
    size,
    rotation,
    is_visible_to_players,
    version,
    created_at,
    updated_at
`;

// ============================================
// GET: ПОЛУЧЕНИЕ ТОКЕНОВ КАРТЫ
// GET /api/maps/:mapId/tokens
// ============================================

router.get('/maps/:mapId/tokens', async (req, res) => {
    try {
        const mapId = parseId(req.params.mapId);

        if (!mapId) {
            return res.status(400).json({
                error: 'Некорректный ID карты'
            });
        }

        const map = await getOwnedMap(
            req.user.id,
            mapId
        );

        if (!map) {
            return res.status(404).json({
                error: 'Карта не найдена'
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `
            SELECT ${TOKEN_SELECT}
            FROM map_tokens
            WHERE map_id = $1
            ORDER BY id
            `,
            [mapId],
            'master'
        );

        return res.json({
            tokens: result.rows
        });

    } catch (err) {
        console.error('Получение токенов — подробная ошибка:', {
            message: err.message,
            code: err.code,
            detail: err.detail,
            table: err.table,
            column: err.column,
            stack: err.stack
        });

        return res.status(500).json({
            error: 'Не удалось получить токены',
            debug: process.env.NODE_ENV !== 'production'
                ? {
                    message: err.message,
                    code: err.code,
                    detail: err.detail
                }
                : undefined
        });
    }
});

// ============================================
// POST: СОЗДАНИЕ ТОКЕНА
// POST /api/maps/:mapId/tokens
// ============================================

router.post('/maps/:mapId/tokens', async (req, res) => {
    try {
        const mapId = parseId(req.params.mapId);

        if (!mapId) {
            return res.status(400).json({
                error: 'Некорректный ID карты'
            });
        }

        const map = await getOwnedMap(
            req.user.id,
            mapId
        );

        if (!map) {
            return res.status(404).json({
                error: 'Карта не найдена'
            });
        }

        const body = req.body ?? {};

        const x = body.x ?? 50;
        const y = body.y ?? 50;
        const size = body.size ?? 40;
        const rotation = body.rotation ?? 0;

        const label = body.label ?? null;
        const imagePath = body.image_path ?? null;

        const characterId = body.character_id ?? null;
        const npcId = body.npc_id ?? null;
        const creatureId = body.creature_id ?? null;

        const visible = body.is_visible_to_players ?? false;

        if (
            !isNumber(x, 0, 100) ||
            !isNumber(y, 0, 100) ||
            !isNumber(size, 1, 500) ||
            !isNumber(rotation, -360, 360)
        ) {
            return res.status(400).json({
                error: 'Некорректные координаты, размер или поворот токена'
            });
        }

        if (
            label !== null &&
            (typeof label !== 'string' || label.length > 100)
        ) {
            return res.status(400).json({
                error: 'Название токена должно содержать не более 100 символов'
            });
        }

        if (
            imagePath !== null &&
            (typeof imagePath !== 'string' || imagePath.length > 255)
        ) {
            return res.status(400).json({
                error: 'Некорректный путь изображения'
            });
        }

        if (typeof visible !== 'boolean') {
            return res.status(400).json({
                error: 'Некорректное значение видимости'
            });
        }

        const references = {
            character_id: characterId,
            npc_id: npcId,
            creature_id: creatureId
        };

        const referenceError = await validateTokenReferences(
            req.user.id,
            map.world_id,
            references
        );

        if (referenceError) {
            return res.status(400).json({
                error: referenceError
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `
            INSERT INTO map_tokens (
                map_id,
                x,
                y,
                size,
                rotation,
                label,
                image_path,
                character_id,
                npc_id,
                creature_id,
                is_visible_to_players
            )
            VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8, $9, $10, $11
            )
            RETURNING ${TOKEN_SELECT}
            `,
            [
                mapId,
                x,
                y,
                size,
                rotation,
                label,
                imagePath,
                characterId,
                npcId,
                creatureId,
                visible
            ],
            'master'
        );

        return res.status(201).json({
            token: result.rows[0]
        });

    } catch (err) {
        console.error('Создание токена:', err);

        return res.status(500).json({
            error: 'Не удалось создать токен'
        });
    }
});

// ============================================
// PATCH: ИЗМЕНЕНИЕ ТОКЕНА
// PATCH /api/maps/:mapId/tokens/:tokenId
// ============================================

router.patch(
    '/maps/:mapId/tokens/:tokenId',
    async (req, res) => {
        try {
            const mapId = parseId(req.params.mapId);
            const tokenId = parseId(req.params.tokenId);

            if (!mapId || !tokenId) {
                return res.status(400).json({
                    error: 'Некорректный ID карты или токена'
                });
            }

            const map = await getOwnedMap(
                req.user.id,
                mapId
            );

            if (!map) {
                return res.status(404).json({
                    error: 'Карта не найдена'
                });
            }

            const body = req.body ?? {};
            const expectedVersion = parseId(body.version);

            if (!expectedVersion) {
                return res.status(400).json({
                    error: 'Необходимо передать текущую версию токена'
                });
            }

            const currentResult = await queryAsUser(
                req.user.id,
                `
                SELECT ${TOKEN_SELECT}
                FROM map_tokens
                WHERE id = $1
                  AND map_id = $2
                LIMIT 1
                `,
                [tokenId, mapId],
                'master'
            );

            const current = currentResult.rows[0];

            if (!current) {
                return res.status(404).json({
                    error: 'Токен не найден'
                });
            }

            if (Number(current.version) !== expectedVersion) {
                return res.status(409).json({
                    error: 'Токен уже изменён другим пользователем',
                    current: current
                });
            }

            const updates = {};
            const errors = [];

            const numericRules = {
                x: [0, 100],
                y: [0, 100],
                size: [1, 500],
                rotation: [-360, 360]
            };

            for (const [field, range] of Object.entries(numericRules)) {
                if (body[field] === undefined) continue;

                if (!isNumber(body[field], ...range)) {
                    errors.push(`Некорректное значение ${field}`);
                } else {
                    updates[field] = body[field];
                }
            }

            for (const field of [
                'character_id',
                'npc_id',
                'creature_id'
            ]) {
                if (body[field] === undefined) continue;

                if (body[field] !== null && !parseId(body[field])) {
                    errors.push(`Некорректное значение ${field}`);
                } else {
                    updates[field] = body[field] === null
                        ? null
                        : parseId(body[field]);
                }
            }

            if (body.label !== undefined) {
                if (
                    body.label !== null &&
                    (
                        typeof body.label !== 'string' ||
                        body.label.length > 100
                    )
                ) {
                    errors.push('Некорректная метка');
                } else {
                    updates.label = body.label;
                }
            }

            if (body.image_path !== undefined) {
                if (
                    body.image_path !== null &&
                    (
                        typeof body.image_path !== 'string' ||
                        body.image_path.length > 255
                    )
                ) {
                    errors.push('Некорректный путь изображения');
                } else {
                    updates.image_path = body.image_path;
                }
            }

            if (body.is_visible_to_players !== undefined) {
                if (typeof body.is_visible_to_players !== 'boolean') {
                    errors.push('Некорректное значение видимости');
                } else {
                    updates.is_visible_to_players =
                        body.is_visible_to_players;
                }
            }

            if (errors.length) {
                return res.status(400).json({
                    error: errors.join('; ')
                });
            }

            if (!Object.keys(updates).length) {
                return res.status(400).json({
                    error: 'Нет полей для изменения'
                });
            }

            const references = {
                character_id: updates.character_id !== undefined
                    ? updates.character_id
                    : current.character_id,

                npc_id: updates.npc_id !== undefined
                    ? updates.npc_id
                    : current.npc_id,

                creature_id: updates.creature_id !== undefined
                    ? updates.creature_id
                    : current.creature_id
            };

            const referenceError = await validateTokenReferences(
                req.user.id,
                map.world_id,
                references
            );

            if (referenceError) {
                return res.status(400).json({
                    error: referenceError
                });
            }

            const fields = Object.keys(updates);

            const values = fields.map(field => updates[field]);

            const assignments = fields.map(
                (field, index) => `${field} = $${index + 1}`
            );

            values.push(tokenId, mapId, expectedVersion);

            const result = await queryAsUser(
                req.user.id,
                `
                UPDATE map_tokens
                SET
                    ${assignments.join(', ')},
                    updated_at = NOW()

                WHERE id = $${values.length - 2}
                  AND map_id = $${values.length - 1}
                  AND version = $${values.length}

                RETURNING ${TOKEN_SELECT}
                `,
                values,
                'master'
            );

            if (!result.rows.length) {
                return res.status(409).json({
                    error: 'Токен был изменён. Обнови данные и попробуй снова.'
                });
            }

            return res.json({
                token: result.rows[0]
            });

        } catch (err) {
            console.error('Изменение токена:', { message: err?.message, code: err?.code, detail: err?.detail, constraint: err?.constraint, table: err?.table });

            return res.status(500).json({
                error: 'Не удалось изменить токен'
            });
        }
    }
);

// ============================================
// DELETE: УДАЛЕНИЕ ТОКЕНА
// DELETE /api/maps/:mapId/tokens/:tokenId
// ============================================

router.delete(
    '/maps/:mapId/tokens/:tokenId',
    async (req, res) => {
        try {
            const mapId = parseId(req.params.mapId);
            const tokenId = parseId(req.params.tokenId);
            const expectedVersion = parseId(req.body?.version);

            if (!mapId || !tokenId || !expectedVersion) {
                return res.status(400).json({
                    error: 'Необходимо передать ID карты, токена и его версию'
                });
            }

            const map = await getOwnedMap(
                req.user.id,
                mapId
            );

            if (!map) {
                return res.status(404).json({
                    error: 'Карта не найдена'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `
                DELETE FROM map_tokens

                WHERE id = $1
                  AND map_id = $2
                  AND version = $3

                RETURNING id
                `,
                [tokenId, mapId, expectedVersion],
                'master'
            );

            if (!result.rows.length) {
                return res.status(409).json({
                    error: 'Токен не найден или уже был изменён'
                });
            }

            return res.json({
                success: true,
                deletedId: tokenId
            });

        } catch (err) {
            console.error('Удаление токена:', err);

            return res.status(500).json({
                error: 'Не удалось удалить токен'
            });
        }
    }
);

export default router;
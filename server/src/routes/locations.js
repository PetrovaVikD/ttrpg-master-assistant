
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);

const LEVELS = {
    country: 1,
    region: 2,
    city: 3,
    location: 4
};

const ALL_FIELDS = `id, world_id, parent_id, level, name, description,
                    is_visible_to_players, image_path, created_at, updated_at`;

// Проверка идентификатора
function parsePositiveId(value) {
    if (
        typeof value !== 'number' &&
        (typeof value !== 'string' || !/^\d+$/.test(value))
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

// Проверка уровня локации
function isValidLevel(level) {
    return typeof level === 'string' &&
        Object.hasOwn(LEVELS, level);
}

// Проверка родительской локации
async function validateParent(userId, worldId, level, parentId, locationId = null) {
    if (level === 'country' || parentId === '' || parentId == null) {
        return null;
    }

    const parsedId = parsePositiveId(parentId);

    if (parsedId === null) {
        throw new RangeError('Invalid parent ID');
    }

    if (parsedId === locationId) {
        throw new RangeError('Location cannot be its own parent');
    }

    const parent = await queryAsUser(
        userId,
        `SELECT id, world_id, level
         FROM locations
         WHERE id = $1 AND world_id = $2`,
        [parsedId, worldId]
    );

    if (parent.rows.length === 0) {
        throw new RangeError('Invalid parent location');
    }

    if (LEVELS[parent.rows[0].level] > LEVELS[level]) {
        throw new RangeError('Invalid parent level');
    }

    if (locationId !== null) {
        const descendants = await queryAsUser(
            userId,
            `WITH RECURSIVE tree AS (
                SELECT id FROM locations
                WHERE id = $1 AND world_id = $2
                UNION
                SELECT l.id FROM locations l
                JOIN tree t ON l.parent_id = t.id
                WHERE l.world_id = $2
             )
             SELECT id FROM tree WHERE id = $3`,
            [locationId, worldId, parsedId]
        );

        if (descendants.rows.length > 0) {
            throw new RangeError('Cyclic location hierarchy');
        }
    }

    return parsedId;
}

// Проверка уровня существующих дочерних локаций
async function validateChildren(userId, locationId, worldId, level) {
    const children = await queryAsUser(
        userId,
        `SELECT level FROM locations
         WHERE parent_id = $1 AND world_id = $2`,
        [locationId, worldId]
    );

    if (children.rows.some(child =>
        child.level === 'country' ||
        LEVELS[child.level] < LEVELS[level]
    )) {
        throw new RangeError('Invalid level for existing child locations');
    }
}

// Обработка ошибок
function handleLocationError(res, err) {
    if (err instanceof RangeError) {
        return res.status(400).json({ error: err.message });
    }

    if (err.code === '42501') {
        return res.status(403).json({ error: 'Access denied' });
    }

    if (['22P02', '22003', '22001', '23503', '23514'].includes(err.code)) {
        return res.status(400).json({ error: 'Invalid location data' });
    }

    console.error('Location error:', err);

    return res.status(500).json({ error: 'Internal server error' });
}

// Удаление изображения из папки uploads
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

    const relative = path.relative(uploadsDir, filePath);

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
        console.warn(`Не удалось удалить файл ${filePath}:`, err.message);
    }
}

// GET /api/worlds/:worldId/locations - Получение списка локаций мира
router.get('/worlds/:worldId/locations', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ${ALL_FIELDS}
             FROM locations
             WHERE world_id = $1
             ORDER BY
                 CASE level
                    WHEN 'country' THEN 1
                    WHEN 'region' THEN 2
                    WHEN 'city' THEN 3
                    WHEN 'location' THEN 4
                 END,
                 created_at ASC`,
            [req.params.worldId]
        );

        res.json(result.rows);
    } catch (err) {
        return handleLocationError(res, err);
    }
});

// GET /api/locations/:id - Получение данных локации
router.get('/locations/:id', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ${ALL_FIELDS}
             FROM locations WHERE id = $1`,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handleLocationError(res, err);
    }
});

// PATCH /api/locations/:id/visibility - Настройка видимости локации для игроков
router.patch('/locations/:id/visibility', masterOnly, async (req, res) => {
    const { visible_to_all, campaign_ids } = req.body ?? {};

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
        const locationResult = await queryAsUser(
            req.user.id,
            `SELECT l.id, l.world_id
             FROM locations l
             JOIN worlds w ON w.id = l.world_id
             WHERE l.id = $1 AND w.owner_id = $2`,
            [req.params.id, req.user.id]
        );

        if (locationResult.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        const location = locationResult.rows[0];

        const parsedIds = campaign_ids.map(parsePositiveId);

        if (parsedIds.some(id => id === null)) {
            return res.status(400).json({ error: 'Invalid campaign ID' });
        }

        const uniqueIds = [...new Set(parsedIds)];

        if (uniqueIds.length > 0) {
            const campaigns = await queryAsUser(
                req.user.id,
                `SELECT id FROM campaigns
                 WHERE world_id = $1
                   AND id = ANY($2::integer[])`,
                [location.world_id, uniqueIds]
            );

            if (campaigns.rows.length !== uniqueIds.length) {
                return res.status(400).json({
                    error: 'Invalid campaign selection'
                });
            }
        }

        const updated = await queryAsUser(
            req.user.id,
            `UPDATE locations
             SET is_visible_to_players = $1
             WHERE id = $2
             RETURNING id`,
            [visible_to_all, location.id]
        );

        if (updated.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        await queryAsUser(
            req.user.id,
            `DELETE FROM campaign_visible_locations
             WHERE location_id = $1`,
            [location.id]
        );

        if (!visible_to_all) {
            for (const campaignId of uniqueIds) {
                await queryAsUser(
                    req.user.id,
                    `INSERT INTO campaign_visible_locations (
                        campaign_id, location_id
                     )
                     VALUES ($1, $2)
                     ON CONFLICT DO NOTHING`,
                    [campaignId, location.id]
                );
            }
        }

        res.json({ success: true });
    } catch (err) {
        return handleLocationError(res, err);
    }
});

// POST /api/worlds/:worldId/locations - Создание локации в игровом мире
router.post('/worlds/:worldId/locations', masterOnly, async (req, res) => {
    const {
        name, level, parent_id, description,
        is_visible_to_players, image_path
    } = req.body ?? {};

    if (typeof name !== 'string' || !name.trim() || !level) {
        return res.status(400).json({ error: 'name and level are required' });
    }

    if (!isValidLevel(level)) {
        return res.status(400).json({ error: 'Invalid location level' });
    }

    if (
        is_visible_to_players != null &&
        typeof is_visible_to_players !== 'boolean'
    ) {
        return res.status(400).json({ error: 'Invalid visibility value' });
    }

    const worldId = parsePositiveId(req.params.worldId);

    if (worldId === null) {
        return res.status(400).json({ error: 'Invalid world ID' });
    }

    try {
        const world = await queryAsUser(
            req.user.id,
            `SELECT id FROM worlds
             WHERE id = $1 AND owner_id = $2`,
            [worldId, req.user.id]
        );

        if (world.rows.length === 0) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const parentId = await validateParent(
            req.user.id, worldId, level, parent_id
        );

        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO locations (
                world_id, parent_id, level, name, description,
                is_visible_to_players, image_path
             )
             VALUES ($1, $2, $3::location_level, $4, $5, $6, $7)
             RETURNING ${ALL_FIELDS}`,
            [
                worldId, parentId, level, name.trim(),
                description || null,
                is_visible_to_players ?? false,
                image_path || null
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        return handleLocationError(res, err);
    }
});

// PUT /api/locations/:id - Изменение данных локации
router.put('/locations/:id', masterOnly, async (req, res) => {
    const {
        name, level, parent_id, description,
        is_visible_to_players, image_path
    } = req.body ?? {};

    if (
        name != null &&
        (typeof name !== 'string' || !name.trim())
    ) {
        return res.status(400).json({ error: 'Invalid name' });
    }

    if (level != null && !isValidLevel(level)) {
        return res.status(400).json({ error: 'Invalid location level' });
    }

    if (
        is_visible_to_players != null &&
        typeof is_visible_to_players !== 'boolean'
    ) {
        return res.status(400).json({ error: 'Invalid visibility value' });
    }

    try {
        const oldLocation = await queryAsUser(
            req.user.id,
            `SELECT l.id, l.world_id, l.level,
                    l.parent_id, l.image_path
             FROM locations l
             JOIN worlds w ON w.id = l.world_id
             WHERE l.id = $1 AND w.owner_id = $2`,
            [req.params.id, req.user.id]
        );

        if (oldLocation.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        const location = oldLocation.rows[0];

        const newLevel = level ?? location.level;

        const requestedParent = parent_id === undefined
            ? location.parent_id
            : parent_id;

        const parentId = await validateParent(
            req.user.id,
            location.world_id,
            newLevel,
            requestedParent,
            location.id
        );

        if (newLevel !== location.level) {
            await validateChildren(
                req.user.id,
                location.id,
                location.world_id,
                newLevel
            );
        }

        const result = await queryAsUser(
            req.user.id,
            `UPDATE locations
             SET name = COALESCE($1, name),
                 level = $2::location_level,
                 parent_id = $3,
                 description = COALESCE($4, description),
                 is_visible_to_players = COALESCE($5, is_visible_to_players),
                 image_path = COALESCE($6, image_path),
                 updated_at = NOW()
             WHERE id = $7 AND world_id = $8
             RETURNING ${ALL_FIELDS}`,
            [
                name == null ? null : name.trim(),
                newLevel,
                parentId,
                description ?? null,
                is_visible_to_players ?? null,
                image_path ?? null,
                location.id,
                location.world_id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        if (
            location.image_path &&
            location.image_path !== result.rows[0].image_path
        ) {
            removeImage(location.image_path);
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handleLocationError(res, err);
    }
});

// DELETE /api/locations/:id - Удаление локации
router.delete('/locations/:id', masterOnly, async (req, res) => {
    try {
        const locationResult = await queryAsUser(
            req.user.id,
            `SELECT l.id, l.world_id
             FROM locations l
             JOIN worlds w ON w.id = l.world_id
             WHERE l.id = $1 AND w.owner_id = $2`,
            [req.params.id, req.user.id]
        );

        if (locationResult.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        const location = locationResult.rows[0];

        const result = await queryAsUser(
            req.user.id,
            `WITH RECURSIVE tree AS (
                SELECT id FROM locations
                WHERE id = $1 AND world_id = $2
                UNION
                SELECT l.id FROM locations l
                JOIN tree t ON l.parent_id = t.id
                WHERE l.world_id = $2
             )
             DELETE FROM locations
             WHERE id IN (SELECT id FROM tree)
               AND world_id = $2
             RETURNING id, image_path`,
            [location.id, location.world_id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Location not found' });
        }

        const images = [...new Set(
            result.rows.map(row => row.image_path).filter(Boolean)
        )];

        for (const imagePath of images) {
            removeImage(imagePath);
        }

        res.json({
            success: true,
            deleted_count: result.rows.length
        });
    } catch (err) {
        return handleLocationError(res, err);
    }
});

export default router;

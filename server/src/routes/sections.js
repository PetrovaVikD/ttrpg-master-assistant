
import { Router } from 'express';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';
import { toContentJson } from '../services/noteService.js';

const router = Router();

router.use(authMiddleware);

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

// Проверка имени раздела
function isValidName(name) {
    return typeof name === 'string' &&
        name.trim().length > 0 &&
        [...name.trim()].length <= 100;
}

// Проверка заголовка заметки
function isValidTitle(title) {
    return typeof title === 'string' &&
        title.trim().length > 0 &&
        [...title.trim()].length <= 200;
}

// Проверка тегов
function isValidTags(tags) {
    return Array.isArray(tags) &&
        tags.every(tag => typeof tag === 'string');
}

// Проверка принадлежности кампании мастеру
async function getOwnedCampaign(userId, campaignId) {
    const result = await queryAsUser(
        userId,
        `SELECT c.id
         FROM campaigns c
         JOIN worlds w ON w.id = c.world_id
         WHERE c.id = $1 AND w.owner_id = $2`,
        [campaignId, userId]
    );

    return result.rows[0] ?? null;
}

// Проверка принадлежности раздела мастеру
async function getOwnedSection(userId, sectionId) {
    const result = await queryAsUser(
        userId,
        `SELECT ns.id, ns.campaign_id
         FROM note_sections ns
         JOIN campaigns c ON c.id = ns.campaign_id
         JOIN worlds w ON w.id = c.world_id
         WHERE ns.id = $1 AND w.owner_id = $2`,
        [sectionId, userId]
    );

    return result.rows[0] ?? null;
}

// Обработка ошибок
function handleSectionError(res, err) {
    if (err.code === '42501') {
        return res.status(403).json({ error: 'Access denied' });
    }

    if (['22P02', '22003', '22001', '23503', '23514'].includes(err.code)) {
        return res.status(400).json({ error: 'Invalid section data' });
    }

    console.error('Section error:', err);

    return res.status(500).json({ error: 'Internal server error' });
}

// GET /api/campaigns/:campaignId/sections - Получение списка разделов заметок мастера
router.get('/campaigns/:campaignId/sections', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT ns.id, ns.name, ns.sort_order, ns.created_at, ns.visibility,
                    ns.tags AS first_note_tags,
                    (SELECT COUNT(*) FROM master_notes WHERE section_id = ns.id) AS notes_count,
                    (SELECT CASE WHEN jsonb_typeof(content) = 'string' THEN content #>> '{}' ELSE content->>'text' END FROM master_notes WHERE section_id = ns.id ORDER BY created_at, id LIMIT 1) AS first_note_content,
                    (SELECT id FROM master_notes WHERE section_id = ns.id ORDER BY created_at, id LIMIT 1) AS first_note_id,
                    COALESCE(array_agg(ssa.user_id ORDER BY ssa.user_id) FILTER (WHERE ssa.user_id IS NOT NULL), '{}') AS visible_user_ids
             FROM note_sections ns
             LEFT JOIN shared_section_access ssa ON ssa.section_id = ns.id
             WHERE ns.campaign_id = $1
             GROUP BY ns.id
             ORDER BY ns.sort_order, ns.created_at DESC`,
            [req.params.campaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handleSectionError(res, err);
    }
});

// PATCH /api/sections/:sectionId/visibility - Настройка доступа игроков к разделу заметок
router.patch('/sections/:sectionId/visibility', masterOnly, async (req, res) => {
    const { visible_to_all, user_ids } = req.body ?? {};

    if (typeof visible_to_all !== 'boolean') {
        return res.status(400).json({
            error: 'visible_to_all must be boolean'
        });
    }

    if (!Array.isArray(user_ids)) {
        return res.status(400).json({
            error: 'user_ids must be an array'
        });
    }

    try {
        const section = await getOwnedSection(
            req.user.id,
            req.params.sectionId
        );

        if (!section) {
            return res.status(404).json({ error: 'Section not found' });
        }

        const parsedIds = user_ids.map(parsePositiveId);

        if (parsedIds.some(id => id === null)) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        const uniqueIds = [...new Set(parsedIds)];

        if (uniqueIds.length > 0) {
            const participants = await queryAsUser(
                req.user.id,
                `SELECT DISTINCT cp.user_id
                 FROM campaign_participants cp
                 JOIN users u ON u.id = cp.user_id
                 WHERE cp.campaign_id = $1
                   AND cp.status = 'approved'
                   AND u.role = 'player'
                   AND cp.user_id = ANY($2::integer[])`,
                [section.campaign_id, uniqueIds]
            );

            if (participants.rows.length !== uniqueIds.length) {
                return res.status(400).json({
                    error: 'Invalid participant selection'
                });
            }
        }

        const newVisibility = visible_to_all ? 'all_players' : 'private';

        const updated = await queryAsUser(
            req.user.id,
            `UPDATE note_sections
             SET visibility = $1
             WHERE id = $2
             RETURNING id`,
            [newVisibility, section.id]
        );

        if (updated.rows.length === 0) {
            return res.status(404).json({ error: 'Section not found' });
        }

        await queryAsUser(
            req.user.id,
            `DELETE FROM shared_section_access WHERE section_id = $1`,
            [section.id]
        );

        if (!visible_to_all) {
            for (const userId of uniqueIds) {
                await queryAsUser(
                    req.user.id,
                    `INSERT INTO shared_section_access (
                        section_id, user_id, granted_at
                     )
                     VALUES ($1, $2, NOW())
                     ON CONFLICT DO NOTHING`,
                    [section.id, userId]
                );
            }
        }

        res.json({ success: true });
    } catch (err) {
        return handleSectionError(res, err);
    }
});

// POST /api/campaigns/:campaignId/sections - Создание раздела заметок мастера
router.post('/campaigns/:campaignId/sections', masterOnly, async (req, res) => {
    const { name, content, tags } = req.body ?? {};

    if (!isValidName(name)) {
        return res.status(400).json({ error: 'Invalid section name' });
    }

    if (tags !== undefined && !isValidTags(tags)) {
        return res.status(400).json({ error: 'Invalid tags' });
    }

    const campaignId = parsePositiveId(req.params.campaignId);

    if (campaignId === null) {
        return res.status(400).json({ error: 'Invalid campaign ID' });
    }

    try {
        const campaign = await getOwnedCampaign(
            req.user.id,
            campaignId
        );

        if (!campaign) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const sectionResult = await queryAsUser(
            req.user.id,
            `INSERT INTO note_sections (
                campaign_id, name, sort_order, tags, visibility
             )
             VALUES (
                $1, $2,
                (SELECT COALESCE(MAX(sort_order), 0) + 1
                 FROM note_sections WHERE campaign_id = $1),
                $3::jsonb, 'private'
             )
             RETURNING *`,
            [
                campaign.id,
                name.trim(),
                JSON.stringify(tags ?? [])
            ]
        );

        const section = sectionResult.rows[0];

        const noteResult = await queryAsUser(
            req.user.id,
            `INSERT INTO master_notes (section_id, title, content)
             VALUES ($1, $2, $3::jsonb)
             RETURNING *`,
            [
                section.id,
                name.trim(),
                JSON.stringify({ text: content || '' })
            ]
        );

        res.status(201).json({
            section,
            first_note: noteResult.rows[0]
        });
    } catch (err) {
        return handleSectionError(res, err);
    }
});

// GET /api/sections/:sectionId - Получение данных раздела заметок
router.get('/sections/:sectionId', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT * FROM note_sections WHERE id = $1`,
            [req.params.sectionId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Section not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handleSectionError(res, err);
    }
});

// GET /api/sections/:sectionId/notes - Получение заметок выбранного раздела
router.get('/sections/:sectionId/notes', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT * FROM master_notes
             WHERE section_id = $1
             ORDER BY created_at ASC, id ASC`,
            [req.params.sectionId]
        );

        res.json(result.rows);
    } catch (err) {
        return handleSectionError(res, err);
    }
});


// POST /api/sections/:sectionId/notes - Добавление заметки в раздел мастера
router.post('/sections/:sectionId/notes', masterOnly, async (req, res) => {
    const { title, content } = req.body ?? {};

    if (!isValidTitle(title)) {
        return res.status(400).json({ error: 'Invalid note title' });
    }

    const sectionId = parsePositiveId(req.params.sectionId);

    if (sectionId === null) {
        return res.status(400).json({ error: 'Invalid section ID' });
    }

    try {
        const section = await getOwnedSection(
            req.user.id,
            sectionId
        );

        if (!section) {
            return res.status(404).json({ error: 'Section not found' });
        }

        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO master_notes (section_id, title, content)
             VALUES ($1, $2, $3::jsonb)
             RETURNING *`,
            [
                section.id,
                title.trim(),
                toContentJson(content)
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        return handleSectionError(res, err);
    }
});


// PUT /api/sections/:sectionId - Изменение данных раздела заметок
router.put('/sections/:sectionId', masterOnly, async (req, res) => {
    const { name, tags } = req.body ?? {};

    if (!isValidName(name)) {
        return res.status(400).json({ error: 'Invalid section name' });
    }

    if (tags !== undefined && !isValidTags(tags)) {
        return res.status(400).json({ error: 'Invalid tags' });
    }

    try {
        const section = await getOwnedSection(
            req.user.id,
            req.params.sectionId
        );

        if (!section) {
            return res.status(404).json({ error: 'Section not found' });
        }

        const result = await queryAsUser(
            req.user.id,
            `UPDATE note_sections
             SET name = $1,
                 tags = COALESCE($2::jsonb, tags)
             WHERE id = $3
             RETURNING *`,
            [
                name.trim(),
                tags !== undefined ? JSON.stringify(tags) : null,
                section.id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Section not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handleSectionError(res, err);
    }
});

// DELETE /api/sections/:sectionId - Удаление раздела мастера вместе с заметками
router.delete('/sections/:sectionId', masterOnly, async (req, res) => {
    try {
        const section = await getOwnedSection(
            req.user.id,
            req.params.sectionId
        );

        if (!section) {
            return res.status(404).json({ error: 'Section not found' });
        }

        await queryAsUser(
            req.user.id,
            'DELETE FROM master_notes WHERE section_id = $1',
            [section.id]
        );

        await queryAsUser(
            req.user.id,
            'DELETE FROM shared_section_access WHERE section_id = $1',
            [section.id]
        );

        const result = await queryAsUser(
            req.user.id,
            'DELETE FROM note_sections WHERE id = $1 RETURNING id',
            [section.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Section not found' });
        }

        res.json({ success: true });
    } catch (err) {
        return handleSectionError(res, err);
    }
});

export default router;

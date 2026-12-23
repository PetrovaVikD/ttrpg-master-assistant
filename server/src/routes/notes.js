
import { Router } from 'express';
import { authMiddleware, masterOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';
import { toContentJson, ensureSection } from '../services/noteService.js';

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

// Проверка заголовка заметки
function isValidTitle(title) {
    return typeof title === 'string' &&
        title.trim().length > 0 &&
        [...title.trim()].length <= 200;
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
function handleNoteError(res, err) {
    if (err.code === '42501') {
        return res.status(403).json({ error: 'Access denied' });
    }

    if (['22P02', '22003', '22001', '23503', '23514'].includes(err.code)) {
        return res.status(400).json({ error: 'Invalid note data' });
    }

    console.error('Note error:', err);

    return res.status(500).json({ error: 'Internal server error' });
}

// GET /api/campaigns/:campaignId/notes - Получение заметок мастера в кампании
router.get('/campaigns/:campaignId/notes', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT mn.id, mn.title, mn.content,
                    mn.created_at, mn.updated_at,
                    ns.id AS section_id, ns.name AS section_name
             FROM master_notes mn
             JOIN note_sections ns ON ns.id = mn.section_id
             WHERE ns.campaign_id = $1
             ORDER BY ns.sort_order, mn.created_at DESC, mn.id DESC`,
            [req.params.campaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handleNoteError(res, err);
    }
});

// POST /api/campaigns/:campaignId/notes - Создание заметки мастера в кампании
router.post('/campaigns/:campaignId/notes', masterOnly, async (req, res) => {
    const { title, content, section_id } = req.body ?? {};

    if (!isValidTitle(title)) {
        return res.status(400).json({ error: 'Invalid note title' });
    }

    const campaignId = parsePositiveId(req.params.campaignId);

    if (campaignId === null) {
        return res.status(400).json({ error: 'Invalid campaign ID' });
    }

    let sectionId = null;

    if (section_id !== undefined && section_id !== null) {
        sectionId = parsePositiveId(section_id);

        if (sectionId === null) {
            return res.status(400).json({ error: 'Invalid section ID' });
        }
    }

    try {
        const campaign = await getOwnedCampaign(
            req.user.id,
            campaignId
        );

        if (!campaign) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        if (sectionId !== null) {
            const section = await getOwnedSection(
                req.user.id,
                sectionId
            );

            if (!section) {
                return res.status(404).json({ error: 'Section not found' });
            }

            if (section.campaign_id !== campaignId) {
                return res.status(400).json({
                    error: 'Section belongs to another campaign'
                });
            }
        }

        const resolvedSection = await ensureSection(
            req.user.id,
            campaignId,
            sectionId
        );

        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO master_notes (section_id, title, content)
             VALUES ($1, $2, $3::jsonb)
             RETURNING *`,
            [
                resolvedSection,
                title.trim(),
                toContentJson(content)
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        return handleNoteError(res, err);
    }
});

// PUT /api/notes/:noteId - Редактирование заметки мастера
router.put('/notes/:noteId', masterOnly, async (req, res) => {
    const { title, content } = req.body ?? {};

    if (title !== undefined && !isValidTitle(title)) {
        return res.status(400).json({ error: 'Invalid note title' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `UPDATE master_notes
             SET title      = COALESCE($1, title),
                 content    = COALESCE($2::jsonb, content),
                 updated_at = NOW()
             WHERE id = $3
             RETURNING *`,
            [
                title !== undefined ? title.trim() : null,
                content !== undefined ? toContentJson(content) : null,
                req.params.noteId
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Note not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handleNoteError(res, err);
    }
});

// DELETE /api/notes/:noteId - Удаление заметки мастера
router.delete('/notes/:noteId', masterOnly, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            'DELETE FROM master_notes WHERE id = $1 RETURNING id',
            [req.params.noteId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Note not found' });
        }

        res.json({ success: true });
    } catch (err) {
        return handleNoteError(res, err);
    }
});

export default router;

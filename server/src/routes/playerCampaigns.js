import { validateStats } from '../../../shared/validateStats.mjs';
import { Router } from 'express';
import { authMiddleware, playerOnly } from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);
router.use(playerOnly);


// Строгая проверка идентификаторов PostgreSQL integer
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

// Проверка необязательного числового поля smallint
function parseOptionalSmallInt(value, fieldName) {
    if (value == null || value === '') return null;
    const error = validateStats({ [fieldName]: value }, 'party');
    if (error) throw new RangeError(error);
    return Number(value);
}

// Проверка участия игрока в кампании
async function isApprovedParticipant(userId, campaignId) {
    const result = await queryAsUser(
        userId,
        `SELECT 1
         FROM campaign_participants
         WHERE campaign_id = $1
           AND user_id = $2
           AND status = 'approved'`,
        [campaignId, userId]
    );

    return result.rows.length > 0;
}


// Проверка имени раздела и заголовка заметки
function isValidNoteText(value, maxLength) {
    return typeof value === 'string' &&
        value.trim().length > 0 &&
        [...value.trim()].length <= maxLength;
}

// Проверка порядка сортировки
function parseNoteSortOrder(value) {
    if (value === undefined || value === null) {
        return 0;
    }

    if (
        typeof value !== 'number' &&
        (typeof value !== 'string' || !/^-?\d+$/.test(value))
    ) {
        return null;
    }

    const number = Number(value);

    if (
        !Number.isInteger(number) ||
        number < -32768 ||
        number > 32767
    ) {
        return null;
    }

    return number;
}

// Сериализация содержимого групповой заметки
function serializePartyContent(content) {
    return content === undefined || content === null
        ? null
        : JSON.stringify(content);
}

// Обработка ошибок групповых заметок
function handlePartyNoteError(res, err) {
    if (err.code === '42501') {
        return res.status(403).json({ error: 'Access denied' });
    }

    if (['22P02', '22003', '22001', '23503', '23514'].includes(err.code)) {
        return res.status(400).json({ error: 'Invalid note data' });
    }

    console.error('Party note error:', err);

    return res.status(500).json({ error: 'Internal server error' });
}

// Проверка доступа к групповым заметкам кампании
async function partyNoteAccess(req, res, next) {
    const campaignId = parsePositiveId(req.params.id);

    if (campaignId === null) {
        return res.status(400).json({ error: 'Invalid campaign ID' });
    }

    try {
        const approved = await isApprovedParticipant(
            req.user.id,
            campaignId
        );

        if (!approved) {
            return res.status(403).json({ error: 'Access denied' });
        }

        req.partyCampaignId = campaignId;

        next();
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
}

// Находим или создаём раздел "Общее"
async function ensurePartySection(userId, campaignId) {
    const existing = await queryAsUser(
        userId,
        `SELECT id
         FROM party_note_sections
         WHERE campaign_id = $1 AND name = 'Общее'
         ORDER BY id
         LIMIT 1`,
        [campaignId]
    );

    if (existing.rows.length > 0) {
        return existing.rows[0].id;
    }

    const created = await queryAsUser(
        userId,
        `INSERT INTO party_note_sections (
            campaign_id, name, sort_order
         )
         VALUES ($1, 'Общее', 0)
         RETURNING id`,
        [campaignId]
    );

    return created.rows[0].id;
}

// Создание групповой заметки
async function insertPartyNote(userId, sectionId, title, content) {
    const result = await queryAsUser(
        userId,
        `INSERT INTO party_notes (
            section_id, author_id, title, content
         )
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id, title, content, author_id, created_at, updated_at`,
        [
            sectionId,
            userId,
            title.trim(),
            serializePartyContent(content)
        ]
    );

    return result.rows[0];
}


// Обработка ошибок группового бестиария
function handlePartyCreatureError(res, err) {
    if (err instanceof RangeError) {
        return res.status(400).json({
            error: err.message
        });
    }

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
            error: 'Invalid creature data'
        });
    }

    console.error('Party creature error:', err);

    return res.status(500).json({
        error: 'Internal server error'
    });
}


// GET /api/player/campaigns - Получение списка кампаний игрока
router.get('/campaigns', async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT c.id, c.world_id, c.name, c.description, c.is_session_active, w.name AS world_name
             FROM campaigns c
             JOIN worlds w ON w.id = c.world_id
             JOIN campaign_participants cp ON cp.campaign_id = c.id
             WHERE cp.user_id = $1 AND cp.status = 'approved'
             ORDER BY c.name ASC`,
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error('player/campaigns:', err);
        res.status(500).json({ error: err.message });
    }
});


// GET /api/player/campaigns/:id/session-status - Проверка состояния игровой сессии
router.get('/campaigns/:id/session-status', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT c.id AS campaign_id,
                    c.name AS campaign_name,
                    c.world_id,
                    c.is_session_active
             FROM campaigns c
             JOIN campaign_participants cp ON cp.campaign_id = c.id
             WHERE c.id = $1
               AND cp.user_id = $2
               AND cp.status = 'approved'`,
            [req.partyCampaignId, req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Campaign not found or access denied'
            });
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// GET /api/player/campaigns/:id/characters - Получение списка персонажей, назначенных игроку
router.get('/campaigns/:id/characters', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT DISTINCT c.id, c.name, c.stats, c.image_path
             FROM characters c
             JOIN character_assignments ca ON ca.character_id = c.id
             JOIN campaigns camp ON camp.id = ca.campaign_id
             WHERE ca.campaign_id = $1
               AND ca.user_id = $2
               AND c.type = 'pc'
               AND c.world_id = camp.world_id
             ORDER BY c.name ASC`,
            [req.partyCampaignId, req.user.id]
        );

        res.json(result.rows);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// GET /api/player/campaigns/:id/npcs - Получение доступных игроку неигровых персонажей
router.get('/campaigns/:id/npcs', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT n.id, n.name, n.gender, n.race,
                    n.occupation, n.residence,
                    n.image_path, n.description
             FROM npcs n
             JOIN campaigns c ON c.world_id = n.world_id
             WHERE c.id = $1
               AND (
                   n.is_visible_to_players = TRUE
                   OR EXISTS (
                       SELECT 1
                       FROM campaign_visible_npcs cvn
                       WHERE cvn.npc_id = n.id
                         AND cvn.campaign_id = c.id
                   )
               )
             ORDER BY n.name ASC`,
            [req.partyCampaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// GET /api/player/campaigns/:id/locations - Получение доступных игроку локаций
router.get('/campaigns/:id/locations', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT l.id, l.parent_id, l.level,
                l.name, l.description, l.image_path
             FROM locations l
             JOIN campaigns c ON c.world_id = l.world_id
             WHERE c.id = $1
               AND (
                   l.is_visible_to_players = TRUE
                   OR EXISTS (
                       SELECT 1
                       FROM campaign_visible_locations cvl
                       WHERE cvl.location_id = l.id
                         AND cvl.campaign_id = c.id
                   )
               )
             ORDER BY l.name ASC`,
            [req.partyCampaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// GET /api/player/campaigns/:id/items - Получение доступных игроку предметов
router.get('/campaigns/:id/items', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT i.id, i.name, i.rarity,
                    i.image_path, i.description, i.properties
             FROM items i
             JOIN campaigns c ON c.world_id = i.world_id
             WHERE c.id = $1
               AND (
                   i.is_visible_to_players = TRUE
                   OR EXISTS (
                       SELECT 1
                       FROM campaign_visible_items cvi
                       WHERE cvi.item_id = i.id
                         AND cvi.campaign_id = c.id
                   )
               )
             ORDER BY i.name ASC`,
            [req.partyCampaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});


// GET /api/player/campaigns/:id/party-creatures - Получение списка существ группового бестиария
router.get('/campaigns/:id/party-creatures', async (req, res) => {
    const campaignId = parsePositiveId(req.params.id);

    if (campaignId === null) {
        return res.status(400).json({
            error: 'Invalid campaign ID'
        });
    }

    try {
        if (
            !await isApprovedParticipant(
                req.user.id,
                campaignId
            )
        ) {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `SELECT id, name, type, hp, ac,
                    vulnerabilities, resistances, description
             FROM party_creatures
             WHERE campaign_id = $1
             ORDER BY name ASC`,
            [campaignId]
        );

        res.json(result.rows);

    } catch (err) {
        return handlePartyCreatureError(res, err);
    }
});

// POST /api/player/campaigns/:id/party-creatures - Добавление существа в групповой бестиарий
router.post('/campaigns/:id/party-creatures', async (req, res) => {
    const campaignId = parsePositiveId(req.params.id);

    if (campaignId === null) {
        return res.status(400).json({
            error: 'Invalid campaign ID'
        });
    }

    const {
        name,
        type,
        hp,
        ac,
        vulnerabilities,
        resistances,
        description
    } = req.body ?? {};

    if (
        typeof name !== 'string' ||
        name.trim().length === 0
    ) {
        return res.status(400).json({
            error: 'name is required'
        });
    }

    try {
        if (
            !await isApprovedParticipant(
                req.user.id,
                campaignId
            )
        ) {
            return res.status(403).json({
                error: 'Access denied'
            });
        }

        const parsedHp = parseOptionalSmallInt(hp, 'hp');
        const parsedAc = parseOptionalSmallInt(ac, 'ac');

        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO party_creatures (
                campaign_id,
                name,
                type,
                hp,
                ac,
                vulnerabilities,
                resistances,
                description
             )
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             RETURNING id, name, type, hp, ac,
                       vulnerabilities, resistances, description`,
            [
                campaignId,
                name.trim(),
                type || null,
                parsedHp,
                parsedAc,
                vulnerabilities || null,
                resistances || null,
                description || null
            ]
        );

        res.status(201).json(result.rows[0]);

    } catch (err) {
        return handlePartyCreatureError(res, err);
    }
});

// PATCH /api/player/campaigns/:id/party-creatures/:creatureId - Изменение записи группового бестиария
router.patch(
    '/campaigns/:id/party-creatures/:creatureId',
    async (req, res) => {
        const campaignId = parsePositiveId(req.params.id);
        const creatureId = parsePositiveId(
            req.params.creatureId
        );

        if (
            campaignId === null ||
            creatureId === null
        ) {
            return res.status(400).json({
                error: 'Invalid identifier'
            });
        }

        const {
            name,
            type,
            hp,
            ac,
            vulnerabilities,
            resistances,
            description
        } = req.body ?? {};

        if (
            name !== undefined &&
            name !== null &&
            (
                typeof name !== 'string' ||
                name.trim().length === 0
            )
        ) {
            return res.status(400).json({
                error: 'Invalid name'
            });
        }

        try {
            if (
                !await isApprovedParticipant(
                    req.user.id,
                    campaignId
                )
            ) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            const parsedHp = parseOptionalSmallInt(hp, 'hp');
            const parsedAc = parseOptionalSmallInt(ac, 'ac');

            const result = await queryAsUser(
                req.user.id,
                `UPDATE party_creatures
                 SET name = COALESCE($1, name),
                     type = COALESCE($2, type),
                     hp = COALESCE($3, hp),
                     ac = COALESCE($4, ac),
                     vulnerabilities = COALESCE($5, vulnerabilities),
                     resistances = COALESCE($6, resistances),
                     description = COALESCE($7, description)
                 WHERE id = $8
                   AND campaign_id = $9
                 RETURNING id, name, type, hp, ac,
                           vulnerabilities, resistances, description`,
                [
                    name == null ? null : name.trim(),
                    type ?? null,
                    parsedHp,
                    parsedAc,
                    vulnerabilities ?? null,
                    resistances ?? null,
                    description ?? null,
                    creatureId,
                    campaignId
                ]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Creature not found'
                });
            }

            res.json(result.rows[0]);

        } catch (err) {
            return handlePartyCreatureError(res, err);
        }
    }
);

// DELETE /api/player/campaigns/:id/party-creatures/:creatureId - Удаление существа из группового бестиария
router.delete(
    '/campaigns/:id/party-creatures/:creatureId',
    async (req, res) => {
        const campaignId = parsePositiveId(req.params.id);
        const creatureId = parsePositiveId(
            req.params.creatureId
        );

        if (
            campaignId === null ||
            creatureId === null
        ) {
            return res.status(400).json({
                error: 'Invalid identifier'
            });
        }

        try {
            if (
                !await isApprovedParticipant(
                    req.user.id,
                    campaignId
                )
            ) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `DELETE FROM party_creatures
                 WHERE id = $1
                   AND campaign_id = $2
                 RETURNING id`,
                [creatureId, campaignId]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    error: 'Creature not found'
                });
            }

            res.json({ success: true });

        } catch (err) {
            return handlePartyCreatureError(res, err);
        }
    }
);



// GET /api/player/campaigns/:id/notes - Получение групповых заметок и доступных игроку заметок мастера
router.get('/campaigns/:id/notes', partyNoteAccess, async (req, res) => {
    try {
        const campId = req.partyCampaignId;

        const partyNotes = await queryAsUser(
            req.user.id,
            `SELECT
                pn.id, pn.title, pn.content, pn.author_id,
                pn.author_id = $2 AS can_edit,
                pn.created_at, pn.updated_at,
                u.email AS author_email,
                pns.id AS section_id,
                pns.name AS section_name,
                'party' AS source
             FROM party_notes pn
             JOIN party_note_sections pns ON pns.id = pn.section_id
             LEFT JOIN users u ON u.id = pn.author_id
             WHERE pns.campaign_id = $1
             ORDER BY pns.sort_order, pn.created_at DESC, pn.id DESC`,
            [campId, req.user.id]
        );


        const masterNotes = await queryAsUser(
            req.user.id,
            `SELECT
        mn.id, mn.title, mn.content,
        mn.created_at, mn.updated_at,
        ns.id AS section_id,
        ns.name AS section_name,
        'master' AS source
     FROM master_notes mn
     JOIN note_sections ns ON ns.id = mn.section_id
     WHERE ns.campaign_id = $1
       AND (
           ns.visibility = 'all_players'
           OR EXISTS (
               SELECT 1
               FROM shared_section_access ssa
               WHERE ssa.section_id = ns.id
                 AND ssa.user_id = $2
           )
       )
     ORDER BY ns.sort_order, mn.created_at DESC, mn.id DESC`,
            [campId, req.user.id]
        );


        res.json({
            party_notes: partyNotes.rows,
            master_notes: masterNotes.rows
        });
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});


// GET /api/player/campaigns/:id/party-notes - Получение списка групповых заметок
router.get('/campaigns/:id/party-notes', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT pn.id, pn.title, pn.content, pn.author_id,
                    pn.created_at, pn.updated_at,
                    u.email AS author_email
             FROM party_notes pn
             JOIN party_note_sections pns ON pns.id = pn.section_id
             LEFT JOIN users u ON u.id = pn.author_id
             WHERE pns.campaign_id = $1
             ORDER BY pn.created_at DESC, pn.id DESC`,
            [req.partyCampaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});


// GET /api/player/campaigns/:id/party-note-sections - Получение разделов групповых заметок в порядке отображения
router.get('/campaigns/:id/party-note-sections', partyNoteAccess, async (req, res) => {
    try {
        const result = await queryAsUser(
            req.user.id,
            `SELECT id, campaign_id, name, sort_order, created_at
             FROM party_note_sections
             WHERE campaign_id = $1
             ORDER BY sort_order, created_at ASC, id ASC`,
            [req.partyCampaignId]
        );

        res.json(result.rows);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// POST /api/player/campaigns/:id/party-note-sections - Создание раздела групповых заметок
router.post('/campaigns/:id/party-note-sections', partyNoteAccess, async (req, res) => {
    const { name, sort_order } = req.body ?? {};

    if (!isValidNoteText(name, 100)) {
        return res.status(400).json({ error: 'Invalid section name' });
    }

    const sortOrder = parseNoteSortOrder(sort_order);

    if (sortOrder === null) {
        return res.status(400).json({ error: 'Invalid sort order' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `INSERT INTO party_note_sections (
                campaign_id, name, sort_order
             )
             VALUES ($1, $2, $3)
             RETURNING id, campaign_id, name, sort_order, created_at`,
            [
                req.partyCampaignId,
                name.trim(),
                sortOrder
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// PATCH /api/player/campaigns/:id/party-note-sections/:sectionId - Переименование раздела групповых заметок
router.patch('/campaigns/:id/party-note-sections/:sectionId', partyNoteAccess, async (req, res) => {
    const sectionId = parsePositiveId(req.params.sectionId);
    const name = req.body?.name;
    if (!sectionId || !isValidNoteText(name, 100)) {
        return res.status(400).json({ error: 'Укажите раздел и название длиной до 100 символов' });
    }

    try {
        const { rows } = await queryAsUser(req.user.id,
            `UPDATE party_note_sections SET name = $1
             WHERE id = $2 AND campaign_id = $3
             RETURNING id, campaign_id, name, sort_order, created_at`,
            [name.trim(), sectionId, req.partyCampaignId]
        );
        if (!rows.length) return res.status(404).json({ error: 'Раздел не найден' });
        res.json(rows[0]);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});

// DELETE /api/player/campaigns/:id/party-note-sections/:sectionId - Удаление пустого раздела групповых заметок
router.delete('/campaigns/:id/party-note-sections/:sectionId', partyNoteAccess, async (req, res) => {
    const sectionId = parsePositiveId(req.params.sectionId);
    if (!sectionId) return res.status(400).json({ error: 'Некорректный номер раздела' });

    try {
        const { rows } = await queryAsUser(req.user.id,
            `DELETE FROM party_note_sections s
             WHERE s.id = $1 AND s.campaign_id = $2
               AND NOT EXISTS (SELECT 1 FROM party_notes WHERE section_id = s.id)
             RETURNING s.id`,
            [sectionId, req.partyCampaignId]
        );
        if (!rows.length) {
            return res.status(409).json({ error: 'Раздел недоступен или содержит заметки. Обновите список.' });
        }
        res.sendStatus(204);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});

// POST /api/player/campaigns/:id/party-notes - Создание групповой заметки в разделе «Общее»
router.post('/campaigns/:id/party-notes', partyNoteAccess, async (req, res) => {
    const { title, content } = req.body ?? {};

    if (!isValidNoteText(title, 200)) {
        return res.status(400).json({ error: 'Invalid note title' });
    }

    try {
        const sectionId = await ensurePartySection(
            req.user.id,
            req.partyCampaignId
        );

        const note = await insertPartyNote(
            req.user.id,
            sectionId,
            title,
            content
        );

        res.status(201).json(note);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});


// POST /api/player/campaigns/:id/notes - Создание групповой заметки в выбранном разделе или разделе «Общее»
router.post('/campaigns/:id/notes', partyNoteAccess, async (req, res) => {
    const { title, content, section_id } = req.body ?? {};

    if (!isValidNoteText(title, 200)) {
        return res.status(400).json({ error: 'Invalid note title' });
    }

    let sectionId = null;

    if (section_id !== undefined && section_id !== null) {
        sectionId = parsePositiveId(section_id);

        if (sectionId === null) {
            return res.status(400).json({ error: 'Invalid section ID' });
        }
    }

    try {
        const campId = req.partyCampaignId;

        if (sectionId !== null) {
            const section = await queryAsUser(
                req.user.id,
                `SELECT id, campaign_id
                 FROM party_note_sections
                 WHERE id = $1`,
                [sectionId]
            );

            if (section.rows.length === 0) {
                return res.status(404).json({
                    error: 'Section not found'
                });
            }

            if (section.rows[0].campaign_id !== campId) {
                return res.status(400).json({
                    error: 'Section belongs to another campaign'
                });
            }
        } else {
            sectionId = await ensurePartySection(
                req.user.id,
                campId
            );
        }

        const note = await insertPartyNote(
            req.user.id,
            sectionId,
            title,
            content
        );

        res.status(201).json(note);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// PATCH /api/player/campaigns/:id/notes/:noteId - Редактирование собственной заметки и перенос между разделами группы
router.patch('/campaigns/:id/notes/:noteId', partyNoteAccess, async (req, res) => {
    const { title, content, target_section_id } = req.body ?? {};
    const targetId = parsePositiveId(target_section_id);
    if (target_section_id !== undefined && !targetId) {
        return res.status(400).json({ error: 'Некорректный номер раздела' });
    }

    const noteId = parsePositiveId(req.params.noteId);

    if (noteId === null) {
        return res.status(400).json({ error: 'Invalid note ID' });
    }

    if (title !== undefined && !isValidNoteText(title, 200)) {
        return res.status(400).json({ error: 'Invalid note title' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `UPDATE party_notes AS pn
             SET title = COALESCE($1, pn.title),
                 section_id = COALESCE($7::integer, pn.section_id),
                 content = CASE
                     WHEN $2::boolean THEN $3::jsonb
                     ELSE pn.content
                 END,
                 updated_at = NOW()
             FROM party_note_sections pns
             WHERE pn.id = $4
               AND pn.author_id = $5
               AND pn.section_id = pns.id
               AND pns.campaign_id = $6
               AND ($7::integer IS NULL OR EXISTS (
                   SELECT 1 FROM party_note_sections WHERE id = $7 AND campaign_id = $6
               ))
             RETURNING pn.id, pn.title, pn.content,
                       pn.author_id, pn.updated_at`,
            [
                title !== undefined ? title.trim() : null,
                content !== undefined,
                serializePartyContent(content),
                noteId,
                req.user.id,
                req.partyCampaignId,
                targetId
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Note not found' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// GET /api/player/campaigns/:id/notes/:sectionId - Просмотр доступного игроку раздела заметок мастера
router.get('/campaigns/:id/notes/:sectionId', partyNoteAccess, async (req, res) => {
    const sectionId = parsePositiveId(req.params.sectionId);

    if (sectionId === null) {
        return res.status(400).json({
            error: 'Invalid section ID'
        });
    }

    try {
        const campId = req.partyCampaignId;

        const sectionRes = await queryAsUser(
            req.user.id,
            `SELECT ns.id, ns.name, ns.visibility
             FROM note_sections ns
             WHERE ns.campaign_id = $1
               AND ns.id = $3
               AND (
                   ns.visibility = 'all_players'
                   OR EXISTS (
                       SELECT 1
                       FROM shared_section_access ssa
                       WHERE ssa.section_id = ns.id
                         AND ssa.user_id = $2
                   )
               )`,
            [campId, req.user.id, sectionId]
        );

        if (sectionRes.rows.length === 0) {
            return res.status(404).json({
                error: 'Section not found or access denied'
            });
        }

        const notesRes = await queryAsUser(
            req.user.id,
            `SELECT id, title, content, created_at, updated_at
             FROM master_notes
             WHERE section_id = $1
             ORDER BY created_at ASC, id ASC`,
            [sectionId]
        );

        res.json({
            section: sectionRes.rows[0],
            notes: notesRes.rows
        });
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});



// DELETE /api/player/campaigns/:id/party-notes/:noteId - Удаление собственной групповой заметки
router.delete('/campaigns/:id/party-notes/:noteId', partyNoteAccess, async (req, res) => {
    const noteId = parsePositiveId(req.params.noteId);

    if (noteId === null) {
        return res.status(400).json({ error: 'Invalid note ID' });
    }

    try {
        const result = await queryAsUser(
            req.user.id,
            `DELETE FROM party_notes AS pn
             USING party_note_sections pns
             WHERE pn.id = $1
               AND pn.author_id = $2
               AND pn.section_id = pns.id
               AND pns.campaign_id = $3
             RETURNING pn.id`,
            [
                noteId,
                req.user.id,
                req.partyCampaignId
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Note not found' });
        }

        res.json({ success: true });
    } catch (err) {
        return handlePartyNoteError(res, err);
    }
});


// GET /api/player/campaigns/:id/map - Получение опубликованной карты кампании
router.get('/campaigns/:id/map', partyNoteAccess, async (req, res) => {
    try {
        const campaignId = req.partyCampaignId;

        const mapResult = await queryAsUser(
            req.user.id,
            `
                SELECT
                    id,
                    campaign_id,
                    name,
                    background_image_path,
                    drawing_layer,
                    fog_of_war,
                    version
                FROM v_player_active_map
                WHERE campaign_id = $1
                LIMIT 1
            `,
            [campaignId]
        );

        if (mapResult.rows.length === 0) {
            return res.json({
                map: null,
                tokens: []
            });
        }

        const map = mapResult.rows[0];

        const tokensResult = await queryAsUser(
            req.user.id,
            `
                SELECT
                    id,
                    map_id,
                    x,
                    y,
                    size,
                    rotation,
                    image_path,
                    label,
                    character_id,
                    npc_id,
                    creature_id,
                    version
                FROM v_player_map_tokens
                WHERE map_id = $1
                ORDER BY id
            `,
            [map.id]
        );

        return res.json({
            map,
            tokens: tokensResult.rows
        });

    } catch (err) {
        console.error(
            'Ошибка получения карты игрока:',
            err
        );

        if (err.code === '42501') {
            return res.status(403).json({
                error: 'Нет доступа к карте'
            });
        }

        return res.status(500).json({
            error: 'Не удалось загрузить карту'
        });
    }
});

// POST /api/player/campaigns/:id/maps/:mapId/drawing - Добавление штриха игрока на общий слой рисунка
router.post(
    '/campaigns/:id/maps/:mapId/drawing',
    partyNoteAccess,
    async (req, res) => {
        try {
            const campaignId = req.partyCampaignId;
            const mapId = parsePositiveId(req.params.mapId);
            const input = req.body?.stroke;

            if (!campaignId || !mapId || !input || typeof input !== 'object') {
                return res.status(400).json({ error: 'Некорректные данные рисунка' });
            }

            const points = input.points;
            const width = Number(input.width);
            const mode = input.mode;
            const color = input.color;

            if (
                !Array.isArray(points) || points.length < 1 || points.length > 3000 ||
                !Number.isFinite(width) || width < 0.05 || width > 10 ||
                !['draw', 'erase'].includes(mode) ||
                typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) ||
                points.some(point =>
                    !point || !Number.isFinite(Number(point.x)) ||
                    !Number.isFinite(Number(point.y)) ||
                    Number(point.x) < 0 || Number(point.x) > 100 ||
                    Number(point.y) < 0 || Number(point.y) > 100
                )
            ) {
                return res.status(400).json({ error: 'Некорректный штрих' });
            }

            const stroke = {
                id: String(input.id || `${Date.now()}-${req.user.id}`).slice(0, 100),
                color,
                width,
                mode,
                points: points.map(point => ({ x: Number(point.x), y: Number(point.y) }))
            };

            const result = await queryAsUser(
                req.user.id,
                `UPDATE maps
                 SET drawing_layer = COALESCE(drawing_layer, '[]'::jsonb) || $1::jsonb,
                     version = COALESCE(version, 0) + 1
                 WHERE id = $2
                   AND campaign_id = $3
                   AND is_active = TRUE
                 RETURNING drawing_layer, version`,
                [JSON.stringify([stroke]), mapId, campaignId],
                'player'
            );

            if (!result.rows.length) {
                return res.status(404).json({ error: 'Опубликованная карта не найдена' });
            }

            return res.json({
                success: true,
                drawing_layer: result.rows[0].drawing_layer,
                version: result.rows[0].version
            });
        } catch (err) {
            console.error('Ошибка сохранения рисунка игрока:', err);
            if (err.code === '42501') {
                return res.status(403).json({ error: 'Недостаточно прав для рисования на этой карте' });
            }
            return res.status(500).json({ error: 'Не удалось сохранить рисунок' });
        }
    }
);

// PATCH /api/player/campaigns/:campaignId/maps/:mapId/tokens/:tokenId - Перемещение токена персонажа игрока на карте
router.patch(
    '/campaigns/:campaignId/maps/:mapId/tokens/:tokenId',
    authMiddleware,
    playerOnly,
    async (req, res) => {
        try {
            const campaignId = Number(req.params.campaignId);
            const mapId = Number(req.params.mapId);
            const tokenId = Number(req.params.tokenId);

            const { x, y, version } = req.body;

            if (
                ![campaignId, mapId, tokenId].every(
                    id => Number.isSafeInteger(id) && id > 0
                ) ||
                !Number.isInteger(version) ||
                !Number.isFinite(Number(x)) ||
                !Number.isFinite(Number(y)) ||
                Number(x) < 0 || Number(x) > 100 ||
                Number(y) < 0 || Number(y) > 100
            ) {
                return res.status(400).json({
                    error: 'Некорректные данные'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `
                    SELECT *
                    FROM fn_move_player_map_token(
                        $1, $2, $3, $4, $5, $6, $7
                    )
                `,
                [
                    tokenId,
                    mapId,
                    campaignId,
                    req.user.id,
                    Number(x),
                    Number(y),
                    version
                ],
                'player'
            );

            if (!result.rows.length) {
                return res.status(403).json({
                    error: 'Нет прав на перемещение этого токена'
                });
            }

            return res.json({
                token: result.rows[0]
            });

        } catch (err) {
            console.error('Перемещение токена игроком:', err);

            return res.status(500).json({
                error: 'Не удалось переместить токен'
            });
        }
    }
);


// GET /api/player/campaigns/:campaignId/characters/:characterId - Получение данных персонажа, назначенного игроку
router.get(
    '/campaigns/:campaignId/characters/:characterId',
    playerOnly,
    async (req, res) => {
        try {
            const campaignId = Number(req.params.campaignId);
            const characterId = Number(req.params.characterId);

            if (
                !Number.isSafeInteger(campaignId) ||
                campaignId <= 0 ||
                !Number.isSafeInteger(characterId) ||
                characterId <= 0
            ) {
                return res.status(400).json({
                    error: 'Некорректный ID'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `
                    SELECT
                        c.id,
                        c.world_id,
                        c.name,
                        c.type,
                        c.race,
                        c.class,
                        c.level,
                        c.image_path,
                        c.stats,
                        ca.user_id,
                        ca.campaign_id
                    FROM characters c
                    INNER JOIN character_assignments ca
                        ON ca.character_id = c.id
                    INNER JOIN campaign_participants cp
                        ON cp.campaign_id = ca.campaign_id
                       AND cp.user_id = ca.user_id
                    WHERE c.id = $1
                      AND ca.campaign_id = $2
                      AND ca.user_id = $3
                      AND c.type = 'pc'
                      AND cp.status = 'approved'
                `,
                [characterId, campaignId, req.user.id],
                'player'
            );

            if (!result.rows.length) {
                return res.status(404).json({
                    error: 'Персонаж не найден или недоступен'
                });
            }

            return res.json(result.rows[0]);

        } catch (err) {
            console.error('Get player character:', err);

            return res.status(
                err.code === '42501' ? 403 : 500
            ).json({
                error: 'Не удалось загрузить персонажа'
            });
        }
    }
);


// PUT /api/player/campaigns/:campaignId/characters/:characterId - Редактирование игроком своего персонажа
router.put(
    '/campaigns/:campaignId/characters/:characterId',
    playerOnly,
    async (req, res) => {
        try {
            const campaignId = Number(req.params.campaignId);
            const characterId = Number(req.params.characterId);

            if (
                !Number.isSafeInteger(campaignId) ||
                campaignId <= 0 ||
                !Number.isSafeInteger(characterId) ||
                characterId <= 0
            ) {
                return res.status(400).json({
                    error: 'Некорректный ID'
                });
            }

            const {
                name,
                race,
                class: characterClass,
                level,
                image_path,
                stats
            } = req.body ?? {};

            if (
                typeof name !== 'string' ||
                !name.trim() ||
                name.trim().length > 100
            ) {
                return res.status(400).json({
                    error: 'Некорректное имя персонажа'
                });
            }

            const error = validateStats(stats, 'character', level ?? null);
            if (error) return res.status(400).json({ error });

            if (
                stats === null ||
                typeof stats !== 'object' ||
                Array.isArray(stats)
            ) {
                return res.status(400).json({
                    error: 'Некорректные характеристики'
                });
            }

            const result = await queryAsUser(
                req.user.id,
                `
                    UPDATE characters c
                    SET
                        name = $1,
                        race = $2,
                        class = $3,
                        level = $4,
                        image_path = $5,
                        stats = $6::jsonb,
                        updated_at = NOW()
                    WHERE c.id = $7
                      AND c.type = 'pc'
                      AND EXISTS (
                          SELECT 1
                          FROM character_assignments ca
                          INNER JOIN campaign_participants cp
                              ON cp.campaign_id = ca.campaign_id
                             AND cp.user_id = ca.user_id
                          WHERE ca.character_id = c.id
                            AND ca.campaign_id = $8
                            AND ca.user_id = $9
                            AND cp.status = 'approved'
                      )
                    RETURNING
                        c.id,
                        c.world_id,
                        c.name,
                        c.type,
                        c.race,
                        c.class,
                        c.level,
                        c.image_path,
                        c.stats
                `,
                [
                    name.trim(),
                    race ?? null,
                    characterClass ?? null,
                    Number(level),
                    image_path || null,
                    JSON.stringify(stats),
                    characterId,
                    campaignId,
                    req.user.id
                ],
                'player'
            );

            if (!result.rows.length) {
                return res.status(404).json({
                    error: 'Персонаж не найден или недоступен'
                });
            }

            return res.json({
                success: true,
                character: result.rows[0]
            });

        } catch (err) {
            console.error('Update player character:', err);

            if (err.code === '42501') {
                return res.status(403).json({
                    error: 'Недостаточно прав для изменения персонажа'
                });
            }

            return res.status(500).json({
                error: 'Не удалось сохранить персонажа'
            });
        }
    }
);


export default router;

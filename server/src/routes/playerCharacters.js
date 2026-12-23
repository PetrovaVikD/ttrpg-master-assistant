
import { Router } from 'express';
import {
    authMiddleware,
    masterOnly
} from '../middleware/auth.js';
import { queryAsUser } from '../db.js';

const router = Router();
router.use(authMiddleware);

function parsePositiveId(value) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return null;
    }

    if (
        typeof value === 'string' &&
        !/^\d+$/.test(value)
    ) {
        return null;
    }

    const id = Number(value);

    return Number.isSafeInteger(id) &&
        id > 0 &&
        id <= 2147483647
        ? id
        : null;
}

// GET /api/campaigns/:campaignId/characters - Получение списка персонажей кампании
router.get('/campaigns/:campaignId/characters', async (req, res) => {
    try {
        const query = `
            SELECT
                c.id, c.world_id, c.name, c.race, c.class,
                c.level, c.image_path, c.stats,
                ca.user_id, ca.assigned_at,
                u.email as player_email
            FROM characters c
            INNER JOIN character_assignments ca
                ON c.id = ca.character_id
            LEFT JOIN users u ON ca.user_id = u.id
            WHERE ca.campaign_id = $1 AND c.type = 'pc'
            ORDER BY c.name ASC
        `;

        const result = await queryAsUser(
            req.user.id,
            query,
            [req.params.campaignId]
        );

        res.json(result.rows);

    } catch (err) {
        console.error('Error fetching campaign PC:', err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
});

// POST /api/campaigns/:campaignId/assign-character - Назначение персонажа игроку в кампании
router.post(
    '/campaigns/:campaignId/assign-character',
    masterOnly,
    async (req, res) => {
        const { character_id, user_id } = req.body ?? {};

        const campId = parsePositiveId(req.params.campaignId);
        const charId = parsePositiveId(character_id);
        const userId = parsePositiveId(user_id);

        if (
            campId === null ||
            charId === null ||
            userId === null
        ) {
            return res.status(400).json({
                error: 'Invalid campaign, character or user ID'
            });
        }

        try {
            const campaignResult = await queryAsUser(
                req.user.id,
                `SELECT c.id, c.world_id
                 FROM campaigns c
                 INNER JOIN worlds w ON w.id = c.world_id
                 WHERE c.id = $1 AND w.owner_id = $2`,
                [campId, req.user.id]
            );

            if (campaignResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Campaign not found'
                });
            }

            const campaign = campaignResult.rows[0];

            const characterResult = await queryAsUser(
                req.user.id,
                `SELECT id, world_id, type
                 FROM characters
                 WHERE id = $1`,
                [charId]
            );

            if (characterResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'Character not found'
                });
            }

            const character = characterResult.rows[0];

            if (character.world_id !== campaign.world_id) {
                return res.status(400).json({
                    error: 'Character belongs to another world'
                });
            }

            if (character.type !== 'pc') {
                return res.status(400).json({
                    error: 'Only player characters can be assigned'
                });
            }

            const userResult = await queryAsUser(
                req.user.id,
                `SELECT id, role
                 FROM users
                 WHERE id = $1`,
                [userId]
            );

            if (userResult.rows.length === 0) {
                return res.status(404).json({
                    error: 'User not found'
                });
            }

            if (userResult.rows[0].role !== 'player') {
                return res.status(400).json({
                    error: 'Character can only be assigned to a player'
                });
            }

            const participantResult = await queryAsUser(
                req.user.id,
                `SELECT user_id
                 FROM campaign_participants
                 WHERE campaign_id = $1
                   AND user_id = $2
                   AND status = 'approved'`,
                [campId, userId]
            );

            if (participantResult.rows.length === 0) {
                return res.status(403).json({
                    error: 'Player is not an approved participant'
                });
            }


            const existing = await queryAsUser(
                req.user.id,
                `SELECT character_id, campaign_id, user_id
     FROM character_assignments
     WHERE campaign_id = $1 AND character_id = $2`,
                [campId, charId]
            );

            if (existing.rows.length > 0) {
                const updated = await queryAsUser(
                    req.user.id,
                    `UPDATE character_assignments
         SET user_id = $1, assigned_at = NOW()
         WHERE campaign_id = $2 AND character_id = $3
         RETURNING campaign_id, character_id, user_id`,
                    [userId, campId, charId]
                );

                if (updated.rows.length === 0) {
                    return res.status(409).json({
                        error: 'Assignment could not be updated'
                    });
                }
            } else {
                await queryAsUser(
                    req.user.id,
                    `INSERT INTO character_assignments (
            campaign_id,
            character_id,
            user_id,
            assigned_at
         )
         VALUES ($1, $2, $3, NOW())`,
                    [campId, charId, userId]
                );
            }


            res.json({ success: true });

        } catch (err) {
            if (err.code === '42501') {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }

            if (err.code === '23503') {
                return res.status(400).json({
                    error: 'Invalid assignment reference'
                });
            }

            console.error('Assign PC error:', err);

            res.status(500).json({
                error: 'Internal server error'
            });
        }
    }
);

export default router;


import { Router } from 'express';
import { randomUUID } from 'node:crypto';

import {
    authMiddleware,
    masterOnly
} from '../middleware/auth.js';

import { queryAsUser } from '../db.js';

import {
    startCombat,
    endCombat,
    setInitiative,
    nextTurn,
    addTimer
} from '../services/combatService.js';

const router = Router();

const combatStates = new Map();

router.use(authMiddleware);

// Проверка доступа к кампании
async function campaignAccess(req, res, next) {
    try {
        const rawId = req.params.campaignId;
        const campaignId = Number(rawId);

        if (
            typeof rawId !== 'string' ||
            !/^\d+$/.test(rawId) ||
            !Number.isSafeInteger(campaignId) ||
            campaignId <= 0 ||
            campaignId > 2147483647
        ) {
            return res.status(400).json({
                error: 'Invalid campaign id'
            });
        }

        const result = await queryAsUser(
            req.user.id,
            `SELECT
                c.id,
                c.world_id,
                w.owner_id
             FROM campaigns c
             JOIN worlds w ON w.id = c.world_id
             WHERE c.id = $1`,
            [campaignId]
        );

        const campaign = result.rows[0];

        if (!campaign) {
            return res.status(404).json({
                error: 'Campaign not found'
            });
        }

        if (req.user.role === 'master') {
            if (Number(campaign.owner_id) !== req.user.id) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }
        } else {
            const membership = await queryAsUser(
                req.user.id,
                `SELECT user_id
                 FROM campaign_participants
                 WHERE campaign_id = $1
                   AND user_id = $2
                   AND status = 'approved'`,
                [campaignId, req.user.id]
            );

            if (!membership.rows.length) {
                return res.status(403).json({
                    error: 'Access denied'
                });
            }
        }

        req.campaign = campaign;
        req.campaignId = campaignId;

        next();
    } catch (err) {
        console.error(err);

        res.status(500).json({
            error: 'Internal server error'
        });
    }
}

// Получение состояния боя
function getState(campaignId) {
    return combatStates.get(campaignId)
        ?? endCombat();
}

// Получение доступных сущностей мира
async function getAvailableParticipants(req) {
    const worldId = req.campaign.world_id;

    const result = await queryAsUser(
        req.user.id,
        `SELECT id, name, image_path,
                'character' AS source_type
         FROM characters
         WHERE world_id = $1

         UNION ALL

         SELECT id, name, image_path,
                'npc' AS source_type
         FROM npcs
         WHERE world_id = $1

         UNION ALL

         SELECT id, name, image_path,
                'creature' AS source_type
         FROM creatures
         WHERE world_id = $1 OR is_builtin = TRUE

         ORDER BY name`,
        [worldId]
    );

    return result.rows.map(row => ({
        sourceId: Number(row.id),
        sourceType: row.source_type,
        name: row.name,
        image_path: row.image_path
    }));
}

function handleError(res, err) {
    if (err instanceof RangeError) {
        return res.status(400).json({
            error: err.message
        });
    }

    if (err.message === 'Combat is not active') {
        return res.status(409).json({
            error: err.message
        });
    }

    console.error(err);

    return res.status(500).json({
        error: 'Internal server error'
    });
}

// GET /api/campaigns/:campaignId/combat - Получение текущего состояния боя
router.get(
    '/:campaignId/combat',
    campaignAccess,
    (req, res) => {
        res.json(getState(req.campaignId));
    }
);

// GET /api/campaigns/:campaignId/combat/available-participants - Получение списка доступных участников боя
router.get(
    '/:campaignId/combat/available-participants',
    masterOnly,
    campaignAccess,
    async (req, res) => {
        try {
            res.json(
                await getAvailableParticipants(req)
            );
        } catch (err) {
            handleError(res, err);
        }
    }
);

// POST /api/campaigns/:campaignId/combat/start - Начало боя с выбранными участниками
router.post(
    '/:campaignId/combat/start',
    masterOnly,
    campaignAccess,
    async (req, res) => {
        try {
            const selected = req.body?.participants;

            if (
                !Array.isArray(selected) ||
                !selected.length
            ) {
                throw new RangeError(
                    'Combat requires participants'
                );
            }

            const available =
                await getAvailableParticipants(req);

            const participants = selected.map(item => {
                const source = available.find(entity =>
                    entity.sourceId === item?.sourceId &&
                    entity.sourceType === item?.sourceType
                );

                if (!source) {
                    throw new RangeError(
                        'Invalid participant source'
                    );
                }

                return {
                    ...source,
                    id: randomUUID(),
                    initiative: item.initiative ?? 0
                };
            });

            if (getState(req.campaignId).active) {
                return res.status(409).json({
                    error: 'Combat is already active'
                });
            }

            const state = startCombat(participants);

            combatStates.set(req.campaignId, state);

            res.status(201).json(state);
        } catch (err) {
            handleError(res, err);
        }
    }
);

// POST /api/campaigns/:campaignId/combat/end - Завершение боя
router.post(
    '/:campaignId/combat/end',
    masterOnly,
    campaignAccess,
    (req, res) => {
        combatStates.delete(req.campaignId);

        res.json(endCombat());
    }
);

// PATCH /api/campaigns/:campaignId/combat/initiative - Изменение инициативы участников боя
router.patch(
    '/:campaignId/combat/initiative',
    masterOnly,
    campaignAccess,
    (req, res) => {
        try {
            const {
                participantId,
                initiative
            } = req.body ?? {};

            const state = setInitiative(
                getState(req.campaignId),
                participantId,
                initiative
            );

            combatStates.set(req.campaignId, state);

            res.json(state);
        } catch (err) {
            handleError(res, err);
        }
    }
);

// POST /api/campaigns/:campaignId/combat/next-turn - Переход к следующему ходу в бою
router.post(
    '/:campaignId/combat/next-turn',
    masterOnly,
    campaignAccess,
    (req, res) => {
        try {
            const state = nextTurn(
                getState(req.campaignId)
            );

            combatStates.set(req.campaignId, state);

            res.json(state);
        } catch (err) {
            handleError(res, err);
        }
    }
);

// POST /api/campaigns/:campaignId/combat/timers - Добавление таймера с отсчётом ходов
router.post(
    '/:campaignId/combat/timers',
    masterOnly,
    campaignAccess,
    (req, res) => {
        try {
            const {
                name,
                color,
                remainingTurns
            } = req.body ?? {};

            const state = addTimer(
                getState(req.campaignId),
                {
                    id: randomUUID(),
                    name,
                    color,
                    remainingTurns
                }
            );

            combatStates.set(req.campaignId, state);

            res.status(201).json(state);
        } catch (err) {
            handleError(res, err);
        }
    }
);

export default router;

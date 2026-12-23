
import express from 'express';

import {
    authMiddleware
} from '../middleware/auth.js';

import {
    rollDice
} from '../services/diceService.js';

const router = express.Router();

// POST /api/dice/roll - Выполнение броска кубиков
router.post('/roll', authMiddleware, (req, res) => {
    try {
        const result = rollDice(req.body ?? {});

        return res.json(result);
    } catch (err) {
        if (err instanceof RangeError) {
            return res.status(400).json({
                error: err.message
            });
        }

        console.error('Dice roll error:', err);

        return res.status(500).json({
            error: 'Internal server error'
        });
    }
});

export default router;

import { expect, it, vi } from 'vitest';
import characters from '../../src/routes/characters.js';
import creatures from '../../src/routes/creatures.js';
import player from '../../src/routes/playerCampaigns.js';

vi.mock('../../src/middleware/auth.js', () => {
    const nextHandler = (req, res, next) => next();
    return { authMiddleware: nextHandler, masterOnly: nextHandler, playerOnly: nextHandler };
});

vi.mock('../../src/db.js', () => ({
    queryAsUser: async (_, sql) => {
        if (sql.includes('FROM campaign_participants')) return { rows: [{}] };
        throw new Error('Неожиданный запрос к БД');
    }
}));

it.each([
    ['POST', '/worlds/1/characters', characters, { level: 0 }],
    ['PUT', '/characters/1', characters, { stats: { current_hp: -1 } }],
    ['POST', '/worlds/1/creatures', creatures, { stats: { cr: '1/0' } }],
    ['PUT', '/creatures/1', creatures, { stats: { xp: 1.5 } }],
    ['PUT', '/campaigns/1/characters/1', player, { stats: { ac: -1 } }],
    ['POST', '/campaigns/1/party-creatures', player, { hp: -1 }],
    ['PATCH', '/campaigns/1/party-creatures/1', player, { ac: 1.5 }]
])('%s %s отклоняет неверные характеристики', async (method, url, router, fields) => {
    const req = {
        method, url, user: { id: 1 },
        body: { name: 'Тест', type: 'pc', level: 1, ...fields }
    };
    const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn()
    };
    await new Promise((resolve, reject) => {
        res.json.mockImplementation(() => resolve());
        router.handle(req, res, reject);
    });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringMatching(/[а-я]/i) });
});

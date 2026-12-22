
import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    vi
} from 'vitest';

import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import diceRouter from '../../src/routes/dice.js';

const TEST_SECRET = 'dice-test-secret';

const app = express();

app.use(express.json());
app.use('/api/dice', diceRouter);

function createToken(role) {
    return jwt.sign(
        { id: 1, role },
        TEST_SECRET,
        { expiresIn: '1h' }
    );
}

beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_SECRET);
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('IT-17. API бросков кубиков', () => {

    it.each([
        ['IT-17-01', 'master'],
        ['IT-17-02', 'player']
    ])('%s. Бросок от роли %s', async (id, role) => {
        const response = await request(app)
            .post('/api/dice/roll')
            .set(
                'Authorization',
                `Bearer ${createToken(role)}`
            )
            .send({
                sides: 6,
                count: 3
            });

        expect(response.status).toBe(200);
        expect(response.body.sides).toBe(6);
        expect(response.body.count).toBe(3);
        expect(response.body.mode).toBe('normal');
        expect(response.body.rolls).toHaveLength(3);

        for (const roll of response.body.rolls) {
            expect(Number.isInteger(roll)).toBe(true);
            expect(roll).toBeGreaterThanOrEqual(1);
            expect(roll).toBeLessThanOrEqual(6);
        }

        expect(response.body.total).toBe(
            response.body.rolls.reduce(
                (sum, roll) => sum + roll, 0
            )
        );
    });

    it('IT-17-03. Запрос без токена', async () => {
        const response = await request(app)
            .post('/api/dice/roll')
            .send({ sides: 20 });

        expect(response.status).toBe(401);
    });

    it('IT-17-04. Некорректный токен', async () => {
        const response = await request(app)
            .post('/api/dice/roll')
            .set('Authorization', 'Bearer invalid-token')
            .send({ sides: 20 });

        expect(response.status).toBe(401);
    });

    it.each([
        ['IT-17-05', 'advantage'],
        ['IT-17-06', 'disadvantage']
    ])('%s. Бросок в режиме %s', async (id, mode) => {
        const response = await request(app)
            .post('/api/dice/roll')
            .set(
                'Authorization',
                `Bearer ${createToken('player')}`
            )
            .send({
                sides: 20,
                count: 1,
                mode
            });

        expect(response.status).toBe(200);
        expect(response.body.mode).toBe(mode);
        expect(response.body.rolls).toHaveLength(2);

        for (const roll of response.body.rolls) {
            expect(Number.isInteger(roll)).toBe(true);
            expect(roll).toBeGreaterThanOrEqual(1);
            expect(roll).toBeLessThanOrEqual(20);
        }

        const expected = mode === 'advantage'
            ? Math.max(...response.body.rolls)
            : Math.min(...response.body.rolls);

        expect(response.body.total).toBe(expected);
    });

    it.each([
        [
            'IT-17-07',
            { sides: 7 },
            'Invalid dice type'
        ],
        [
            'IT-17-08',
            { sides: 6, count: 0 },
            'Invalid dice count'
        ],
        [
            'IT-17-09',
            { sides: 6, count: 11 },
            'Invalid dice count'
        ],
        [
            'IT-17-10',
            { sides: 20, mode: 'unknown' },
            'Invalid roll mode'
        ],
        [
            'IT-17-11',
            { sides: 6, mode: 'advantage' },
            'Advantage and disadvantage require one d20'
        ],
        [
            'IT-17-12',
            { sides: 20, count: 2, mode: 'disadvantage' },
            'Advantage and disadvantage require one d20'
        ],
        [
            'IT-17-13',
            {},
            'Invalid dice type'
        ]
    ])('%s. Некорректные параметры', async (
        id, body, expectedError
    ) => {
        const response = await request(app)
            .post('/api/dice/roll')
            .set(
                'Authorization',
                `Bearer ${createToken('master')}`
            )
            .send(body);

        expect(response.status).toBe(400);
        expect(response.body.error).toBe(expectedError);
    });
});

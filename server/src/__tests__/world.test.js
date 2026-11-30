import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import pool from '../db.js';

let authToken;
let worldId;

beforeAll(async () => {
    // Регистрируем тестового пользователя
    const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'test@test.ru', password: '123456', role: 'master' });

    // Получаем токен
    const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@test.ru', password: '123456' });

    authToken = loginRes.body.token;
});

afterAll(async () => {
    // Очищаем тестовые данные
    await pool.query('DELETE FROM worlds WHERE name LIKE $1', ['Test%']);
    await pool.query('DELETE FROM users WHERE email = $1', ['test@test.ru']);
    await pool.end();
});

describe('Worlds API', () => {
    it('should create a world', async () => {
        const res = await request(app)
            .post('/api/worlds')
            .set('Authorization', `Bearer ${authToken}`)
            .send({ name: 'Test World', description: 'Test description' });

        expect(res.status).toBe(201);
        expect(res.body.name).toBe('Test World');
        worldId = res.body.id;
    });

    it('should get world by id', async () => {
        const res = await request(app)
            .get(`/api/worlds/${worldId}`)
            .set('Authorization', `Bearer ${authToken}`);

        expect(res.status).toBe(200);
        expect(res.body.id).toBe(worldId);
    });

    it('should not create world without auth', async () => {
        const res = await request(app)
            .post('/api/worlds')
            .send({ name: 'Unauthorized World' });

        expect(res.status).toBe(401);
    });
});
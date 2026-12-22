
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../src/app.js';
import pool from '../../src/db.js';

describe('ENV — Проверка тестового окружения', () => {

    afterAll(async () => {
        await pool.end();
    });

    it('ENV-01: подключение к тестовой базе данных', async () => {
        const result = await pool.query(
            'SELECT current_database() AS database'
        );

        expect(result.rows[0].database).toBe('ttrpg_test');
    });

    it('ENV-02: доступность HTTP API', async () => {
        const response = await request(app)
            .get('/api/health');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            status: 'ok',
            db: 'connected'
        });
    });

    it('ENV-03: наличие необходимых ролей PostgreSQL', async () => {
        const result = await pool.query(`
            SELECT rolname
            FROM pg_roles
            WHERE rolname IN (
                'role_app_master',
                'role_app_player'
            )
        `);

        const roles = result.rows.map(row => row.rolname);

        expect(roles).toContain('role_app_master');
        expect(roles).toContain('role_app_player');
    });

    it('ENV-04: наличие основных таблиц приложения', async () => {
        const result = await pool.query(`
            SELECT tablename
            FROM pg_tables
            WHERE schemaname = 'public'
        `);

        const tables = result.rows.map(row => row.tablename);

        expect(tables).toEqual(expect.arrayContaining([
            'users',
            'game_systems',
            'worlds',
            'campaigns',
            'campaign_participants'
        ]));
    });
});

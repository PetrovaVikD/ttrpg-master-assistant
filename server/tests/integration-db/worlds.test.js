
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from 'vitest';

import request from 'supertest';
import { randomUUID } from 'node:crypto';

import app from '../../src/app.js';
import pool from '../../src/db.js';

import {
    createTestUser,
    deleteTestUsers
} from '../helpers/authHelper.js';

let master;
let otherMaster;
let player;
let gameSystemId;

const users = [];
const worldIds = [];

async function prepareUser(role) {
    const user = await createTestUser(role);
    users.push(user);
    return user;
}

function worldData(overrides = {}) {
    return {
        name: `Test world ${randomUUID()}`,
        description: 'Integration test description',
        game_system_id: gameSystemId,
        ...overrides
    };
}

async function createWorld(user, overrides = {}) {
    const response = await request(app)
        .post('/api/worlds')
        .set('Authorization', `Bearer ${user.token}`)
        .send(worldData(overrides));
    if (response.status >= 400) {
        console.log('CREATE WORLD RESPONSE:', {
            status: response.status,
            body: response.body
        });
    }
    if (response.status === 201) {
        worldIds.push(response.body.id);
    }

    return response;
}

async function prepareWorld(user) {
    const response = await createWorld(user);
    expect(response.status).toBe(201);
    return response.body;
}

function getWorld(user, id) {
    return request(app)
        .get(`/api/worlds/${id}`)
        .set('Authorization', `Bearer ${user.token}`);
}

function updateWorld(user, id, data) {
    return request(app)
        .put(`/api/worlds/${id}`)
        .set('Authorization', `Bearer ${user.token}`)
        .send(data);
}

function deleteWorld(user, id) {
    return request(app)
        .delete(`/api/worlds/${id}`)
        .set('Authorization', `Bearer ${user.token}`);
}

beforeAll(async () => {
    const result = await pool.query(
        'SELECT id FROM game_systems WHERE name = $1',
        ['D&D 5e']
    );

    if (result.rows.length === 0) {
        throw new Error('D&D 5e game system not found');
    }

    gameSystemId = result.rows[0].id;

    master = await prepareUser('master');
    otherMaster = await prepareUser('master');
    player = await prepareUser('player');
});

afterAll(async () => {
    try {
        const result = await pool.query(
            'SELECT current_database() AS database'
        );

        if (result.rows[0].database !== 'ttrpg_test') {
            throw new Error('Unsafe database cleanup');
        }

        for (const id of worldIds) {
            for (const user of users) {
                if (user.role === 'master') {
                    await deleteWorld(user, id);
                }
            }
        }

        await deleteTestUsers(
            users.map(user => user.email)
        );
    } finally {
        await pool.end();
    }
});

describe('IT-03 — Управление игровыми мирами', () => {

    it('IT-03-01: создание мира мастером', async () => {
        const response = await createWorld(master, {
            name: 'Test world creation'
        });

        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
            name: 'Test world creation',
            owner_id: master.id,
            game_system_id: gameSystemId,
            description: 'Integration test description'
        });

        expect(response.body.id).toBeDefined();

        const saved = await getWorld(
            master,
            response.body.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe('Test world creation');
    });

    it('IT-03-02: создание мира без описания', async () => {
        const response = await createWorld(master, {
            description: undefined
        });

        expect(response.status).toBe(201);
        expect(response.body.description).toBeNull();
    });

    it('IT-03-03: создание мира без названия', async () => {
        const response = await createWorld(master, {
            name: undefined
        });

        expect(response.status).toBe(400);
    });

    it('IT-03-04: создание мира игроком', async () => {
        const response = await createWorld(player);

        expect(response.status).toBe(403);
    });

    it('IT-03-05: создание без авторизации', async () => {
        const response = await request(app)
            .post('/api/worlds')
            .send(worldData());

        expect(response.status).toBe(401);
    });

    it('IT-03-06: получение списка своих миров', async () => {
        const first = await prepareWorld(master);
        const second = await prepareWorld(master);

        const response = await request(app)
            .get('/api/worlds')
            .set('Authorization', `Bearer ${master.token}`);

        expect(response.status).toBe(200);

        const ids = response.body.map(world => world.id);

        expect(ids).toContain(first.id);
        expect(ids).toContain(second.id);
    });

    it('IT-03-07: чужие миры отсутствуют в списке', async () => {
        const own = await prepareWorld(master);
        const foreign = await prepareWorld(otherMaster);

        const response = await request(app)
            .get('/api/worlds')
            .set('Authorization', `Bearer ${master.token}`);

        expect(response.status).toBe(200);

        const ids = response.body.map(world => world.id);

        expect(ids).toContain(own.id);
        expect(ids).not.toContain(foreign.id);
    });

    it('IT-03-08: получение мира по ID', async () => {
        const world = await prepareWorld(master);

        const response = await getWorld(master, world.id);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: world.id,
            name: world.name,
            owner_id: master.id,
            game_system_name: 'D&D 5e'
        });
    });

    it('IT-03-09: получение чужого мира', async () => {
        const world = await prepareWorld(otherMaster);

        const response = await getWorld(master, world.id);

        expect(response.status).toBe(404);
    });

    it('IT-03-10: получение несуществующего мира', async () => {
        const response = await getWorld(master, -1);

        expect(response.status).toBe(404);
    });

    it('IT-03-11: изменение своего мира', async () => {
        const world = await prepareWorld(master);

        const response = await updateWorld(
            master,
            world.id,
            {
                name: 'Updated test world',
                description: 'Updated description',
                game_system_id: gameSystemId
            }
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: world.id,
            name: 'Updated test world',
            description: 'Updated description'
        });

        const saved = await getWorld(master, world.id);

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe('Updated test world');
        expect(saved.body.description)
            .toBe('Updated description');
    });

    it('IT-03-12: частичное изменение мира', async () => {
        const world = await prepareWorld(master);

        const response = await updateWorld(
            master,
            world.id,
            { name: 'Partially updated world' }
        );

        expect(response.status).toBe(200);
        expect(response.body.name)
            .toBe('Partially updated world');
        expect(response.body.description)
            .toBe(world.description);
        expect(response.body.game_system_id)
            .toBe(world.game_system_id);
    });

    it('IT-03-13: изменение чужого мира', async () => {
        const world = await prepareWorld(otherMaster);

        const response = await updateWorld(
            master,
            world.id,
            { name: 'Unauthorized update' }
        );

        expect(response.status).toBe(404);

        const saved = await getWorld(otherMaster, world.id);

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe(world.name);
    });

    it('IT-03-14: удаление чужого мира', async () => {
        const world = await prepareWorld(otherMaster);

        const response = await deleteWorld(master, world.id);

        expect(response.status).toBe(404);

        const saved = await getWorld(otherMaster, world.id);

        expect(saved.status).toBe(200);
    });

    it('IT-03-15: удаление своего мира', async () => {
        const world = await prepareWorld(master);

        const response = await deleteWorld(master, world.id);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getWorld(master, world.id);

        expect(saved.status).toBe(404);
    });

    it('IT-03-16: повторное удаление мира', async () => {
        const world = await prepareWorld(master);

        const first = await deleteWorld(master, world.id);
        expect(first.status).toBe(200);

        const second = await deleteWorld(master, world.id);
        expect(second.status).toBe(404);
    });

    it('IT-03-17: получение списка без авторизации', async () => {
        const response = await request(app)
            .get('/api/worlds');

        expect(response.status).toBe(401);
    });
});

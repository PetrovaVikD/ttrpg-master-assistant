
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
    createTestEmail,
    registerUser,
    loginUser,
    deleteTestUsers
} from '../helpers/authHelper.js';

let master;
let otherMaster;
let player;
let world;
let foreignWorld;

const emails = [];
const worlds = [];

function api(user, method, path) {
    const req = request(app)[method](path);

    return user
        ? req.set('Authorization', `Bearer ${user.token}`)
        : req;
}

async function prepareUser(role) {
    const email = createTestEmail();
    emails.push(email);

    const registration = await registerUser(role, email);
    expect(registration.status).toBe(201);

    const login = await loginUser(email);
    expect(login.status).toBe(200);

    return {
        ...registration.body,
        token: login.body.token
    };
}

async function prepareWorld(user, gameSystemId) {
    const response = await api(
        user,
        'post',
        '/api/worlds'
    ).send({
        name: `Test world ${randomUUID()}`,
        game_system_id: gameSystemId
    });

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    worlds.push({
        id: response.body.id,
        owner: user
    });

    return response.body;
}

function characterData(overrides = {}) {
    return {
        type: 'pc',
        name: `Test character ${randomUUID()}`,
        race: 'Человек',
        class: 'Воин',
        level: 3,
        stats: {
            strength: 16,
            dexterity: 12,
            constitution: 14,
            intelligence: 10,
            wisdom: 10,
            charisma: 8
        },
        ...overrides
    };
}

function createCharacter(
    user,
    targetWorld = world,
    overrides = {}
) {
    return api(
        user,
        'post',
        `/api/worlds/${targetWorld.id}/characters`
    ).send(characterData(overrides));
}

async function prepareCharacter(
    user = master,
    targetWorld = world,
    overrides = {}
) {
    const response = await createCharacter(
        user,
        targetWorld,
        overrides
    );

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    return response.body;
}

function getCharacter(user, id) {
    return api(user, 'get', `/api/characters/${id}`);
}

function updateCharacter(user, id, data) {
    return api(user, 'put', `/api/characters/${id}`)
        .send(data);
}

function deleteCharacter(user, id) {
    return api(user, 'delete', `/api/characters/${id}`);
}

function listCharacters(user, targetWorld, type) {
    const req = api(
        user,
        'get',
        `/api/worlds/${targetWorld.id}/characters`
    );

    return type ? req.query({ type }) : req;
}

beforeAll(async () => {
    const result = await pool.query(
        'SELECT id FROM game_systems WHERE name = $1',
        ['D&D 5e']
    );

    expect(result.rows.length).toBeGreaterThan(0);

    const gameSystemId = result.rows[0].id;

    master = await prepareUser('master');
    otherMaster = await prepareUser('master');
    player = await prepareUser('player');

    world = await prepareWorld(master, gameSystemId);

    foreignWorld = await prepareWorld(
        otherMaster,
        gameSystemId
    );
});

afterAll(async () => {
    try {
        const result = await pool.query(
            'SELECT current_database() AS database'
        );

        if (result.rows[0].database !== 'ttrpg_test') {
            throw new Error('Unsafe database cleanup');
        }

        for (const item of worlds) {
            const response = await listCharacters(
                item.owner,
                item
            );

            expect(response.status).toBe(200);

            for (const character of response.body) {
                const deleted = await deleteCharacter(
                    item.owner,
                    character.id
                );

                expect(deleted.status).toBe(200);
            }

            const deletedWorld = await api(
                item.owner,
                'delete',
                `/api/worlds/${item.id}`
            );

            expect(deletedWorld.status).toBe(200);
        }

        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-06 — Управление персонажами', () => {

    it('IT-06-01: создание персонажа игрока', async () => {
        const response = await createCharacter(
            master,
            world,
            { name: 'Test PC' }
        );

        expect(response.status, JSON.stringify(response.body))
            .toBe(201);

        expect(response.body).toMatchObject({
            world_id: world.id,
            type: 'pc',
            name: 'Test PC',
            race: 'Человек',
            class: 'Воин',
            level: 3
        });

        expect(response.body.id).toBeDefined();
    });

    it('IT-06-02: создание персонажа мастера', async () => {
        const response = await createCharacter(
            master,
            world,
            { type: 'mpc', name: 'Test MPC' }
        );

        expect(response.status, JSON.stringify(response.body))
            .toBe(201);

        expect(response.body.type).toBe('mpc');
        expect(response.body.name).toBe('Test MPC');
    });

    it('IT-06-03: сохранение характеристик JSONB', async () => {
        const stats = {
            strength: 18,
            dexterity: 14,
            constitution: 16,
            intelligence: 8,
            wisdom: 12,
            charisma: 10,
            skills: ['athletics', 'perception'],
            extra: {
                armorClass: 16
            }
        };

        const character = await prepareCharacter(
            master,
            world,
            { stats }
        );

        const response = await getCharacter(
            master,
            character.id
        );

        expect(response.status).toBe(200);
        expect(response.body.stats).toEqual(stats);
    });

    it('IT-06-04: уровень по умолчанию', async () => {
        const response = await createCharacter(
            master,
            world,
            { level: undefined }
        );

        expect(response.status).toBe(201);
        expect(response.body.level).toBe(1);
    });

    it('IT-06-05: создание без необязательных полей', async () => {
        const response = await api(
            master,
            'post',
            `/api/worlds/${world.id}/characters`
        ).send({
            type: 'pc',
            name: 'Minimal character'
        });

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            name: 'Minimal character',
            level: 1,
            race: null,
            class: null,
            stats: null,
            linked_npc_id: null,
            image_path: null
        });
    });

    it('IT-06-06: создание без имени', async () => {
        const response = await createCharacter(
            master,
            world,
            { name: undefined }
        );

        expect(response.status).toBe(400);
    });

    it('IT-06-07: создание без типа', async () => {
        const response = await createCharacter(
            master,
            world,
            { type: undefined }
        );

        expect(response.status).toBe(400);
    });

    it('IT-06-08: недопустимый тип персонажа', async () => {
        const response = await createCharacter(
            master,
            world,
            { type: 'invalid' }
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(400);
    });

    it('IT-06-09: создание в чужом мире', async () => {
        const response = await createCharacter(
            master,
            foreignWorld
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
    });

    it('IT-06-10: создание персонажа игроком', async () => {
        const response = await createCharacter(
            player,
            world
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
    });

    it('IT-06-11: создание без авторизации', async () => {
        const response = await createCharacter(
            null,
            world
        );

        expect(response.status).toBe(401);
    });

    it('IT-06-12: получение списка персонажей мира', async () => {
        const first = await prepareCharacter();
        const second = await prepareCharacter();

        const foreign = await prepareCharacter(
            otherMaster,
            foreignWorld
        );

        const response = await listCharacters(
            master,
            world
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(first.id);
        expect(ids).toContain(second.id);
        expect(ids).not.toContain(foreign.id);

        expect(
            response.body.every(
                item => item.world_id === world.id
            )
        ).toBe(true);
    });

    it('IT-06-13: фильтрация персонажей pc', async () => {
        const pc = await prepareCharacter();

        const mpc = await prepareCharacter(
            master,
            world,
            { type: 'mpc' }
        );

        const response = await listCharacters(
            master,
            world,
            'pc'
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(pc.id);
        expect(ids).not.toContain(mpc.id);

        expect(
            response.body.every(item => item.type === 'pc')
        ).toBe(true);
    });

    it('IT-06-14: фильтрация персонажей mpc', async () => {
        const pc = await prepareCharacter();

        const mpc = await prepareCharacter(
            master,
            world,
            { type: 'mpc' }
        );

        const response = await listCharacters(
            master,
            world,
            'mpc'
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(mpc.id);
        expect(ids).not.toContain(pc.id);

        expect(
            response.body.every(item => item.type === 'mpc')
        ).toBe(true);
    });

    it('IT-06-15: сортировка по имени', async () => {
        const last = await prepareCharacter(
            master,
            world,
            { name: 'Sort C' }
        );

        const first = await prepareCharacter(
            master,
            world,
            { name: 'Sort A' }
        );

        const middle = await prepareCharacter(
            master,
            world,
            { name: 'Sort B' }
        );

        const response = await listCharacters(
            master,
            world
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(first.id);
        expect(ids).toContain(middle.id);
        expect(ids).toContain(last.id);

        expect(ids.indexOf(first.id))
            .toBeLessThan(ids.indexOf(middle.id));

        expect(ids.indexOf(middle.id))
            .toBeLessThan(ids.indexOf(last.id));
    });

    it('IT-06-16: получение персонажа по ID', async () => {
        const character = await prepareCharacter();

        const response = await getCharacter(
            master,
            character.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            id: character.id,
            world_id: world.id,
            name: character.name,
            type: character.type,
            stats: character.stats
        });
    });

    it('IT-06-17: получение чужого персонажа', async () => {
        const character = await prepareCharacter(
            otherMaster,
            foreignWorld
        );

        const response = await getCharacter(
            master,
            character.id
        );

        expect(response.status).toBe(404);
    });

    it('IT-06-18: получение несуществующего персонажа', async () => {
        const response = await getCharacter(master, -1);

        expect(response.status).toBe(404);
    });

    it('IT-06-19: изменение персонажа', async () => {
        const character = await prepareCharacter();

        const changes = {
            name: 'Updated character',
            race: 'Эльф',
            class: 'Маг',
            level: 5,
            stats: {
                strength: 8,
                intelligence: 18
            }
        };

        const response = await updateCharacter(
            master,
            character.id,
            changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        const saved = await getCharacter(
            master,
            character.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body).toMatchObject(changes);
        expect(saved.body.stats).toEqual(changes.stats);
    });

    it('IT-06-20: частичное изменение персонажа', async () => {
        const character = await prepareCharacter();

        const response = await updateCharacter(
            master,
            character.id,
            { name: 'Partially updated character' }
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            name: 'Partially updated character',
            race: character.race,
            class: character.class,
            level: character.level,
            type: character.type,
            stats: character.stats
        });
    });

    it('IT-06-21: изменение чужого персонажа', async () => {
        const character = await prepareCharacter(
            otherMaster,
            foreignWorld
        );

        const response = await updateCharacter(
            master,
            character.id,
            { name: 'Unauthorized update' }
        );

        expect(response.status).toBe(404);

        const saved = await getCharacter(
            otherMaster,
            character.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe(character.name);
    });

    it('IT-06-22: удаление чужого персонажа', async () => {
        const character = await prepareCharacter(
            otherMaster,
            foreignWorld
        );

        const response = await deleteCharacter(
            master,
            character.id
        );

        expect(response.status).toBe(404);

        const saved = await getCharacter(
            otherMaster,
            character.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-06-23: удаление своего персонажа', async () => {
        const character = await prepareCharacter();

        const response = await deleteCharacter(
            master,
            character.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getCharacter(
            master,
            character.id
        );

        expect(saved.status).toBe(404);
    });

    it('IT-06-24: повторное удаление персонажа', async () => {
        const character = await prepareCharacter();

        const first = await deleteCharacter(
            master,
            character.id
        );

        expect(first.status).toBe(200);

        const second = await deleteCharacter(
            master,
            character.id
        );

        expect(second.status).toBe(404);
    });
});

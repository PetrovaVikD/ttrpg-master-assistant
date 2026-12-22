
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

const emails = [];
const worlds = [];
const creatures = [];

let master;
let otherMaster;
let player;

let world;
let foreignWorld;

let builtinCreature;
let gameSystemId;

// ========================================
// Вспомогательные функции
// ========================================

function api(user, method, url) {
    const req = request(app)[method](url);

    if (user?.token) {
        req.set(
            'Authorization',
            `Bearer ${user.token}`
        );
    }

    return req;
}

async function prepareUser(role) {
    const email = createTestEmail();
    emails.push(email);

    const registration = await registerUser(role, email);

    expect(
        registration.status,
        JSON.stringify(registration.body)
    ).toBe(201);

    const login = await loginUser(email);

    expect(login.status).toBe(200);

    return {
        ...registration.body,
        token: login.body.token
    };
}

async function prepareWorld(owner) {
    const response = await api(
        owner,
        'post',
        '/api/worlds'
    ).send({
        name: `Test world ${randomUUID()}`,
        description: 'Bestiary integration testing',
        game_system_id: gameSystemId
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    worlds.push({
        id: response.body.id,
        owner
    });

    return response.body;
}

function creatureStats() {
    return {
        strength: 16,
        dexterity: 12,
        constitution: 14,
        intelligence: 8,
        wisdom: 10,
        charisma: 6,
        armor_class: 15,
        hit_points: 30,
        speed: {
            walk: 30,
            fly: 60
        },
        cr: '2',
        xp: 450,
        actions: [
            {
                name: 'Удар',
                description: 'Атака ближнего боя'
            },
            {
                name: 'Укус',
                description: 'Колющий урон'
            }
        ]
    };
}

function creatureData(overrides = {}) {
    return {
        name: `Test creature ${randomUUID()}`,
        type: 'Монстр',
        description: 'Тестовое описание существа',
        stats: creatureStats(),
        ...overrides
    };
}

async function createCreature(
    user,
    worldId,
    data,
    cleanupOwner = user
) {
    const response = await api(
        user,
        'post',
        `/api/worlds/${worldId}/creatures`
    ).send(data);

    if (response.status === 201) {
        creatures.push({
            id: response.body.id,
            owner: cleanupOwner
        });
    }

    return response;
}

async function prepareCreature(
    owner = master,
    targetWorld = world,
    overrides = {}
) {
    const response = await createCreature(
        owner,
        targetWorld.id,
        creatureData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getCreature(user, id) {
    return api(
        user,
        'get',
        `/api/creatures/${id}`
    );
}

function getCreatures(user, worldId) {
    return api(
        user,
        'get',
        `/api/worlds/${worldId}/creatures`
    );
}

function updateCreature(user, id, data) {
    return api(
        user,
        'put',
        `/api/creatures/${id}`
    ).send(data);
}

function deleteCreature(user, id) {
    return api(
        user,
        'delete',
        `/api/creatures/${id}`
    );
}

function requireBuiltinCreature() {
    expect(
        builtinCreature,
        'В тестовой БД отсутствуют встроенные существа'
    ).toBeDefined();

    return builtinCreature;
}


beforeAll(async () => {
    const system = await pool.query(
        `SELECT id
         FROM game_systems
         WHERE name = $1`,
        ['D&D 5e']
    );

    expect(system.rows.length).toBeGreaterThan(0);

    gameSystemId = system.rows[0].id;

    master = await prepareUser('master');
    otherMaster = await prepareUser('master');
    player = await prepareUser('player');

    world = await prepareWorld(master);
    foreignWorld = await prepareWorld(otherMaster);

    const response = await getCreatures(
        master,
        world.id
    );

    expect(response.status).toBe(200);

    builtinCreature = response.body.find(
        item => item.is_builtin === true
    );
});


afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const creature of creatures) {
            const response = await deleteCreature(
                creature.owner,
                creature.id
            );

            expect(
                [200, 404],
                JSON.stringify(response.body)
            ).toContain(response.status);
        }

        for (const item of worlds) {
            const response = await api(
                item.owner,
                'delete',
                `/api/worlds/${item.id}`
            );

            expect(
                [200, 404],
                JSON.stringify(response.body)
            ).toContain(response.status);
        }

        await deleteTestUsers(emails);

    } finally {
        await pool.end();
    }
});


describe('IT-09 — Управление бестиарием', () => {

    it('IT-09-01: создание существа мастером', async () => {
        const data = creatureData();

        const response = await createCreature(
            master,
            world.id,
            data
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(201);

        expect(response.body).toMatchObject({
            world_id: world.id,
            owner_id: master.id,
            is_builtin: false,
            ...data
        });

        const saved = await getCreature(
            master,
            response.body.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body).toMatchObject(data);
    });

    it('IT-09-02: минимальный набор полей', async () => {
        const name = `Minimal creature ${randomUUID()}`;

        const response = await createCreature(
            master,
            world.id,
            { name }
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            name,
            world_id: world.id,
            owner_id: master.id,
            type: null,
            description: null,
            stats: null,
            image_path: null,
            is_builtin: false
        });
    });

    it('IT-09-03: сохранение характеристик JSONB', async () => {
        const stats = creatureStats();

        const creature = await prepareCreature(
            master,
            world,
            { stats }
        );

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.stats).toEqual(stats);
    });

    it('IT-09-04: сохранение действий существа', async () => {
        const actions = [
            {
                name: 'Огненное дыхание',
                description: 'Урон огнём'
            },
            {
                name: 'Удар когтями',
                description: 'Рубящий урон'
            }
        ];

        const creature = await prepareCreature(
            master,
            world,
            {
                stats: {
                    ...creatureStats(),
                    actions
                }
            }
        );

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.stats.actions)
            .toEqual(actions);
    });

    it('IT-09-05: сохранение параметров скорости', async () => {
        const speed = {
            walk: 30,
            fly: 60,
            swim: 20,
            climb: 15,
            burrow: 10
        };

        const creature = await prepareCreature(
            master,
            world,
            {
                stats: {
                    ...creatureStats(),
                    speed
                }
            }
        );

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.stats.speed).toEqual(speed);
    });

    it('IT-09-06: сохранение опасности и опыта', async () => {
        const creature = await prepareCreature(
            master,
            world,
            {
                stats: {
                    ...creatureStats(),
                    cr: '1/2',
                    xp: 100
                }
            }
        );

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.stats.cr).toBe('1/2');
        expect(saved.body.stats.xp).toBe(100);
    });

    it('IT-09-07: создание без имени', async () => {
        const response = await createCreature(
            master,
            world.id,
            { type: 'Монстр' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-09-08: создание в чужом мире', async () => {
        const response = await createCreature(
            master,
            foreignWorld.id,
            creatureData(),
            otherMaster
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
    });

    it('IT-09-09: создание игроком', async () => {
        const response = await createCreature(
            player,
            world.id,
            creatureData(),
            master
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);
    });

    it('IT-09-10: создание без авторизации', async () => {
        const response = await createCreature(
            null,
            world.id,
            creatureData(),
            master
        );

        expect(response.status).toBe(401);
    });

    it('IT-09-11: получение списка существ', async () => {
        const first = await prepareCreature();
        const second = await prepareCreature();

        const response = await getCreatures(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: first.id
                }),
                expect.objectContaining({
                    id: second.id
                })
            ])
        );
    });

    it('IT-09-12: получение встроенного существа', async () => {
        const builtin = requireBuiltinCreature();

        const list = await getCreatures(
            master,
            world.id
        );

        expect(list.status).toBe(200);

        expect(list.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: builtin.id,
                    is_builtin: true
                })
            ])
        );

        const response = await getCreature(
            master,
            builtin.id
        );

        expect(response.status).toBe(200);
        expect(response.body.is_builtin).toBe(true);
    });

    it('IT-09-13: изоляция пользовательских существ', async () => {
        const own = await prepareCreature();

        const foreign = await prepareCreature(
            otherMaster,
            foreignWorld
        );

        const response = await getCreatures(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(own.id);
        expect(ids).not.toContain(foreign.id);

        const foreignList = await getCreatures(
            master,
            foreignWorld.id
        );

        expect(foreignList.status).toBe(200);

        expect(
            foreignList.body.some(
                item => item.id === foreign.id
            )
        ).toBe(false);
    });

    it('IT-09-14: получение существа по ID', async () => {
        const creature = await prepareCreature();

        const response = await getCreature(
            master,
            creature.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(creature);
    });

    it('IT-09-15: получение чужого существа', async () => {
        const creature = await prepareCreature(
            otherMaster,
            foreignWorld
        );

        const response = await getCreature(
            master,
            creature.id
        );

        expect(response.status).toBe(404);
    });

    it('IT-09-16: несуществующее существо', async () => {
        const response = await getCreature(
            master,
            -1
        );

        expect(response.status).toBe(404);
    });

    it('IT-09-17: обновление основных полей', async () => {
        const creature = await prepareCreature();

        const changes = {
            name: 'Updated creature',
            type: 'Зверь',
            description: 'Новое описание'
        };

        const response = await updateCreature(
            master,
            creature.id,
            changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.body).toMatchObject(changes);
    });

    it('IT-09-18: частичное обновление', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            master,
            creature.id,
            { name: 'Renamed creature' }
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            name: 'Renamed creature',
            world_id: creature.world_id,
            owner_id: creature.owner_id,
            type: creature.type,
            description: creature.description,
            stats: creature.stats,
            is_builtin: false
        });
    });

    it('IT-09-19: обновление характеристик JSONB', async () => {
        const creature = await prepareCreature();

        const stats = {
            ...creatureStats(),
            strength: 20,
            armor_class: 18,
            hit_points: 75,
            speed: {
                walk: 40
            },
            actions: [
                {
                    name: 'Новая атака',
                    description: 'Новое действие'
                }
            ]
        };

        const response = await updateCreature(
            master,
            creature.id,
            { stats }
        );

        expect(response.status).toBe(200);
        expect(response.body.stats).toEqual(stats);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.body.stats).toEqual(stats);
    });

    it('IT-09-20: обновление чужого существа', async () => {
        const creature = await prepareCreature(
            otherMaster,
            foreignWorld
        );

        const response = await updateCreature(
            master,
            creature.id,
            { name: 'Unauthorized change' }
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        const saved = await getCreature(
            otherMaster,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe(creature.name);
    });

    it('IT-09-21: обновление встроенного существа', async () => {
        const builtin = requireBuiltinCreature();

        const response = await updateCreature(
            master,
            builtin.id,
            {
                name: builtin.name,
                image_path: builtin.image_path
            }
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        const saved = await getCreature(
            master,
            builtin.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe(builtin.name);
    });

    it('IT-09-22: удаление чужого существа', async () => {
        const creature = await prepareCreature(
            otherMaster,
            foreignWorld
        );

        const response = await deleteCreature(
            master,
            creature.id
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        const saved = await getCreature(
            otherMaster,
            creature.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-09-23: удаление встроенного существа', async () => {
        const builtin = requireBuiltinCreature();

        const response = await deleteCreature(
            master,
            builtin.id
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);

        const saved = await getCreature(
            master,
            builtin.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.is_builtin).toBe(true);
    });

    it('IT-09-24: удаление собственного существа', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            master,
            creature.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(404);
    });

    it('IT-09-25: повторное удаление', async () => {
        const creature = await prepareCreature();

        const first = await deleteCreature(
            master,
            creature.id
        );

        expect(first.status).toBe(200);

        const second = await deleteCreature(
            master,
            creature.id
        );

        expect(second.status).toBe(404);
    });

    it('IT-09-26: получение списка без авторизации', async () => {
        const response = await getCreatures(
            null,
            world.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-09-27: обновление существа игроком', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            creature.id,
            { name: 'Unauthorized player change' }
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.body.name).toBe(creature.name);
    });

    it('IT-09-28: удаление существа игроком', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            player,
            creature.id
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-09-29: невозможность создать встроенное существо через API', async () => {
        const response = await createCreature(
            master,
            world.id,
            creatureData({
                is_builtin: true
            })
        );

        expect(response.status).toBe(201);
        expect(response.body.is_builtin).toBe(false);
    });

    it('IT-09-30: сортировка существ по имени', async () => {
        const first = await prepareCreature(
            master,
            world,
            { name: 'AAA Test creature' }
        );

        const second = await prepareCreature(
            master,
            world,
            { name: 'BBB Test creature' }
        );

        const third = await prepareCreature(
            master,
            world,
            { name: 'CCC Test creature' }
        );

        const response = await getCreatures(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const targetIds = [
            first.id,
            second.id,
            third.id
        ];

        const actualIds = response.body
            .filter(item => targetIds.includes(item.id))
            .map(item => item.id);

        expect(actualIds).toEqual(targetIds);
    });

    it('IT-09-31: встроенные существа расположены первыми', async () => {
        requireBuiltinCreature();

        await prepareCreature();

        const response = await getCreatures(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        let customFound = false;

        for (const creature of response.body) {
            if (!creature.is_builtin) {
                customFound = true;
            }

            if (creature.is_builtin) {
                expect(customFound).toBe(false);
            }
        }
    });
});


describe('IT-09 — Дополнительные проверки защиты', () => {

    it('IT-09-32: сохранение встроенного существа при запрещённом обновлении', async () => {
        const builtin = requireBuiltinCreature();

        const before = await getCreature(
            master,
            builtin.id
        );

        expect(before.status).toBe(200);

        const response = await updateCreature(
            master,
            builtin.id,
            {
                name: 'Unauthorized builtin change',
                description: 'Unauthorized description',
                stats: { strength: 999 }
            }
        );

        expect(response.status).toBe(403);

        const after = await getCreature(
            master,
            builtin.id
        );

        expect(after.status).toBe(200);
        expect(after.body).toEqual(before.body);
    });

    it('IT-09-33: запрет обновления встроенного существа игроком', async () => {
        const builtin = requireBuiltinCreature();

        const response = await updateCreature(
            player,
            builtin.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(403);
    });

    it('IT-09-34: запрет удаления встроенного существа игроком', async () => {
        const builtin = requireBuiltinCreature();

        const response = await deleteCreature(
            player,
            builtin.id
        );

        expect(response.status).toBe(403);

        const saved = await getCreature(
            master,
            builtin.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.is_builtin).toBe(true);
    });

    it('IT-09-35: невозможность подмены владельца при создании', async () => {
        const response = await createCreature(
            master,
            world.id,
            creatureData({
                owner_id: otherMaster.id
            })
        );

        expect(response.status).toBe(201);
        expect(response.body.owner_id).toBe(master.id);
    });

    it('IT-09-36: невозможность изменения владельца и мира', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            master,
            creature.id,
            {
                owner_id: otherMaster.id,
                world_id: foreignWorld.id
            }
        );

        expect(response.status).toBe(200);
        expect(response.body.owner_id).toBe(master.id);
        expect(response.body.world_id).toBe(world.id);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.owner_id).toBe(master.id);
        expect(saved.body.world_id).toBe(world.id);
    });

    it('IT-09-37: невозможность изменения признака встроенности', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            master,
            creature.id,
            { is_builtin: true }
        );

        expect(response.status).toBe(200);
        expect(response.body.is_builtin).toBe(false);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.is_builtin).toBe(false);
    });

    it('IT-09-38: обновление без авторизации', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            null,
            creature.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(401);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe(creature.name);
    });

    it('IT-09-39: удаление без авторизации', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            null,
            creature.id
        );

        expect(response.status).toBe(401);

        const saved = await getCreature(
            master,
            creature.id
        );

        expect(saved.status).toBe(200);
    });
});

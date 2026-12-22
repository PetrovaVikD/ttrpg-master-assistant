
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
import pool, { queryAsUser } from '../../src/db.js';

import {
    createTestEmail,
    registerUser,
    loginUser,
    deleteTestUsers
} from '../helpers/authHelper.js';

const emails = [];
const worlds = [];
const campaigns = [];
const characters = [];
const npcs = [];

let master;
let otherMaster;
let player;

let world;
let foreignWorld;

let campaign;
let secondCampaign;
let foreignCampaign;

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
        description: 'NPC integration testing',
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

async function prepareCampaign(owner, targetWorld) {
    const response = await api(
        owner,
        'post',
        '/api/campaigns'
    ).send({
        world_id: targetWorld.id,
        name: `Test campaign ${randomUUID()}`
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    campaigns.push({
        id: response.body.id,
        owner
    });

    return response.body;
}

async function prepareCharacter() {
    const response = await api(
        master,
        'post',
        `/api/worlds/${world.id}/characters`
    ).send({
        name: `Test MPC ${randomUUID()}`,
        type: 'mpc',
        level: 1,
        stats: {
            strength: 14,
            dexterity: 12
        }
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    characters.push({
        id: response.body.id,
        owner: master
    });

    return response.body;
}

function npcData(overrides = {}) {
    return {
        name: `Test NPC ${randomUUID()}`,
        race: 'Человек',
        occupation: 'Торговец',
        residence: 'Город',
        description: 'Описание НПС',
        master_notes: 'Секретные заметки мастера',
        is_visible_to_players: false,
        ...overrides
    };
}

async function createNpc(
    user,
    worldId,
    data,
    cleanupOwner = user
) {
    const response = await api(
        user,
        'post',
        `/api/worlds/${worldId}/npcs`
    ).send(data);

    if (response.status === 201) {
        npcs.push({
            id: response.body.id,
            owner: cleanupOwner
        });
    }

    return response;
}

async function prepareNpc(
    owner = master,
    targetWorld = world,
    overrides = {}
) {
    const response = await createNpc(
        owner,
        targetWorld.id,
        npcData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getNpc(user, id) {
    return api(user, 'get', `/api/npcs/${id}`);
}

function getNpcs(user, worldId) {
    return api(
        user,
        'get',
        `/api/worlds/${worldId}/npcs`
    );
}

function updateNpc(user, id, data) {
    return api(
        user,
        'put',
        `/api/npcs/${id}`
    ).send(data);
}

function deleteNpc(user, id) {
    return api(
        user,
        'delete',
        `/api/npcs/${id}`
    );
}

function setVisibility(user, id, visible, campaignIds = []) {
    return api(
        user,
        'patch',
        `/api/npcs/${id}/visibility`
    ).send({
        visible_to_all: visible,
        campaign_ids: campaignIds
    });
}

async function getVisibility(npcId) {
    const result = await queryAsUser(
        master.id,
        `SELECT campaign_id
         FROM campaign_visible_npcs
         WHERE npc_id = $1
         ORDER BY campaign_id`,
        [npcId]
    );

    return result.rows.map(row => row.campaign_id);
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

    campaign = await prepareCampaign(master, world);

    secondCampaign = await prepareCampaign(
        master,
        world
    );

    foreignCampaign = await prepareCampaign(
        otherMaster,
        foreignWorld
    );
});


afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const npc of npcs) {
            const response = await deleteNpc(
                npc.owner,
                npc.id
            );

            expect(
                [200, 404],
                JSON.stringify(response.body)
            ).toContain(response.status);
        }

        for (const character of characters) {
            const response = await api(
                character.owner,
                'delete',
                `/api/characters/${character.id}`
            );

            expect([200, 404]).toContain(
                response.status
            );
        }

        for (const item of campaigns) {
            const response = await api(
                item.owner,
                'delete',
                `/api/campaigns/${item.id}`
            );

            expect([200, 404]).toContain(
                response.status
            );
        }

        for (const item of worlds) {
            const response = await api(
                item.owner,
                'delete',
                `/api/worlds/${item.id}`
            );

            expect([200, 404]).toContain(
                response.status
            );
        }

        await deleteTestUsers(emails);

    } finally {
        await pool.end();
    }
});


describe('IT-08 — Управление НПС', () => {

    it('IT-08-01: создание НПС мастером', async () => {
        const data = npcData();

        const response = await createNpc(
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
            ...data
        });

        const saved = await getNpc(
            master,
            response.body.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body).toMatchObject(data);
    });

    it('IT-08-02: минимальный набор полей', async () => {
        const name = `Minimal NPC ${randomUUID()}`;

        const response = await createNpc(
            master,
            world.id,
            { name }
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            world_id: world.id,
            name,
            gender: null,
            race: null,
            occupation: null,
            residence: null,
            description: null,
            master_notes: null,
            image_path: null,
            linked_character_id: null,
            is_visible_to_players: false
        });
    });

    it('IT-08-03: связь НПС с MPC', async () => {
        const character = await prepareCharacter();

        const npc = await prepareNpc(
            master,
            world,
            {
                linked_character_id: character.id
            }
        );

        expect(npc.linked_character_id).toBe(
            character.id
        );

        const response = await getNpcs(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: npc.id,
                    linked_character_id: character.id,
                    linked_character_name: character.name
                })
            ])
        );
    });

    it('IT-08-04: создание без имени', async () => {
        const response = await createNpc(
            master,
            world.id,
            { race: 'Человек' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-08-05: создание в чужом мире', async () => {
        const response = await createNpc(
            master,
            foreignWorld.id,
            npcData(),
            otherMaster
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
    });

    it('IT-08-06: создание игроком', async () => {
        const response = await createNpc(
            player,
            world.id,
            npcData(),
            master
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);
    });

    it('IT-08-07: создание без авторизации', async () => {
        const response = await createNpc(
            null,
            world.id,
            npcData(),
            master
        );

        expect(response.status).toBe(401);
    });

    it('IT-08-08: получение списка НПС', async () => {
        const first = await prepareNpc();
        const second = await prepareNpc();

        const response = await getNpcs(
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

    it('IT-08-09: изоляция данных миров', async () => {
        const own = await prepareNpc();

        const foreign = await prepareNpc(
            otherMaster,
            foreignWorld
        );

        const response = await getNpcs(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(own.id);
        expect(ids).not.toContain(foreign.id);

        const foreignList = await getNpcs(
            master,
            foreignWorld.id
        );

        expect(foreignList.status).toBe(200);
        expect(foreignList.body).toHaveLength(0);
    });

    it('IT-08-10: получение НПС по ID', async () => {
        const npc = await prepareNpc();

        const response = await getNpc(
            master,
            npc.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(npc);
    });

    it('IT-08-11: получение чужого НПС', async () => {
        const npc = await prepareNpc(
            otherMaster,
            foreignWorld
        );

        const response = await getNpc(
            master,
            npc.id
        );

        expect(response.status).toBe(404);
    });

    it('IT-08-12: несуществующий НПС', async () => {
        const response = await getNpc(
            master,
            -1
        );

        expect(response.status).toBe(404);
    });

    it('IT-08-13: обновление основных полей', async () => {
        const npc = await prepareNpc();

        const changes = {
            name: 'Updated NPC',
            race: 'Эльф',
            occupation: 'Маг',
            residence: 'Башня',
            description: 'Новое описание',
            master_notes: 'Новые заметки',
            is_visible_to_players: true
        };

        const response = await updateNpc(
            master,
            npc.id,
            changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        const saved = await getNpc(master, npc.id);

        expect(saved.body).toMatchObject(changes);
    });

    it('IT-08-14: частичное обновление', async () => {
        const npc = await prepareNpc();

        const response = await updateNpc(
            master,
            npc.id,
            { name: 'Renamed NPC' }
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            name: 'Renamed NPC',
            race: npc.race,
            occupation: npc.occupation,
            residence: npc.residence,
            description: npc.description,
            master_notes: npc.master_notes,
            world_id: npc.world_id,
            is_visible_to_players:
                npc.is_visible_to_players
        });
    });

    it('IT-08-15: обновление чужого НПС', async () => {
        const npc = await prepareNpc(
            otherMaster,
            foreignWorld
        );

        const response = await updateNpc(
            master,
            npc.id,
            { name: 'Unauthorized change' }
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        const saved = await getNpc(
            otherMaster,
            npc.id
        );

        expect(saved.body.name).toBe(npc.name);
    });

    it('IT-08-16: удаление чужого НПС', async () => {
        const npc = await prepareNpc(
            otherMaster,
            foreignWorld
        );

        const response = await deleteNpc(
            master,
            npc.id
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        const saved = await getNpc(
            otherMaster,
            npc.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-08-17: удаление собственного НПС', async () => {
        const npc = await prepareNpc();

        const response = await deleteNpc(
            master,
            npc.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getNpc(master, npc.id);

        expect(saved.status).toBe(404);
    });

    it('IT-08-18: повторное удаление', async () => {
        const npc = await prepareNpc();

        const first = await deleteNpc(
            master,
            npc.id
        );

        expect(first.status).toBe(200);

        const second = await deleteNpc(
            master,
            npc.id
        );

        expect(second.status).toBe(404);
    });

    it('IT-08-19: глобальная видимость', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            true
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getNpc(master, npc.id);

        expect(saved.body.is_visible_to_players)
            .toBe(true);

        expect(await getVisibility(npc.id))
            .toHaveLength(0);
    });

    it('IT-08-20: видимость в одной кампании', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id]
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(200);

        const saved = await getNpc(master, npc.id);

        expect(saved.body.is_visible_to_players)
            .toBe(false);

        expect(await getVisibility(npc.id))
            .toEqual([campaign.id]);
    });

    it('IT-08-21: видимость в нескольких кампаниях', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id, secondCampaign.id]
        );

        expect(response.status).toBe(200);

        expect(await getVisibility(npc.id)).toEqual(
            [campaign.id, secondCampaign.id]
                .sort((a, b) => a - b)
        );
    });

    it('IT-08-22: полный отзыв видимости', async () => {
        const npc = await prepareNpc();

        const initial = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id, secondCampaign.id]
        );

        expect(initial.status).toBe(200);

        const response = await setVisibility(
            master,
            npc.id,
            false,
            []
        );

        expect(response.status).toBe(200);

        const saved = await getNpc(master, npc.id);

        expect(saved.body.is_visible_to_players)
            .toBe(false);

        expect(await getVisibility(npc.id))
            .toHaveLength(0);
    });

    it('IT-08-23: переход к глобальной видимости', async () => {
        const npc = await prepareNpc();

        const initial = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id]
        );

        expect(initial.status).toBe(200);

        const response = await setVisibility(
            master,
            npc.id,
            true
        );

        expect(response.status).toBe(200);

        const saved = await getNpc(master, npc.id);

        expect(saved.body.is_visible_to_players)
            .toBe(true);

        expect(await getVisibility(npc.id))
            .toHaveLength(0);
    });

    it('IT-08-24: изменение видимости чужого НПС', async () => {
        const npc = await prepareNpc(
            otherMaster,
            foreignWorld
        );

        const response = await setVisibility(
            master,
            npc.id,
            true
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        const saved = await getNpc(
            otherMaster,
            npc.id
        );

        expect(saved.body.is_visible_to_players)
            .toBe(false);
    });

    it('IT-08-25: изменение видимости игроком', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            player,
            npc.id,
            true
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);

        const saved = await getNpc(master, npc.id);

        expect(saved.body.is_visible_to_players)
            .toBe(false);
    });

    it('IT-08-26: изменение видимости без авторизации', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            null,
            npc.id,
            true
        );

        expect(response.status).toBe(401);
    });

    it('IT-08-27: список без авторизации', async () => {
        const response = await getNpcs(
            null,
            world.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-08-28: видимость несуществующего НПС', async () => {
        const response = await setVisibility(
            master,
            -1,
            true
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(404);
    });

    it('IT-08-29: видимость в кампании другого мира', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [foreignCampaign.id]
        );

        expect(
            [400, 403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        expect(await getVisibility(npc.id))
            .toHaveLength(0);
    });

    it('IT-08-30: отсутствие дубликатов в списке', async () => {
        const npc = await prepareNpc();

        const visibility = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id, secondCampaign.id]
        );

        expect(visibility.status).toBe(200);

        const response = await getNpcs(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const matches = response.body.filter(
            item => item.id === npc.id
        );

        expect(matches).toHaveLength(1);
    });
});


describe('IT-08 — Дополнительная валидация', () => {

    it.each([
        ['IT-08-31', 'true'],
        ['IT-08-32', 1],
        ['IT-08-33', null],
        ['IT-08-34', undefined]
    ])('%s: недопустимый флаг видимости', async (id, value) => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            value
        );

        expect(response.status).toBe(400);

        const saved = await getNpc(master, npc.id);

        expect(saved.status).toBe(200);
        expect(saved.body.is_visible_to_players)
            .toBe(false);
    });

    it('IT-08-35: campaign_ids не является массивом', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            String(campaign.id)
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-08-36', 0],
        ['IT-08-37', -1],
        ['IT-08-38', 1.5],
        ['IT-08-39', '15abc'],
        ['IT-08-40', true],
        ['IT-08-41', null],
        ['IT-08-42', [1]],
        ['IT-08-43', 2147483648]
    ])('%s: недопустимый ID кампании', async (id, value) => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [value]
        );

        expect(response.status).toBe(400);

        expect(await getVisibility(npc.id))
            .toHaveLength(0);
    });

    it('IT-08-44: повторяющиеся ID кампаний', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id, campaign.id, campaign.id]
        );

        expect(response.status).toBe(200);

        expect(await getVisibility(npc.id))
            .toEqual([campaign.id]);
    });

    it('IT-08-45: строковый ID кампании', async () => {
        const npc = await prepareNpc();

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [String(campaign.id)]
        );

        expect(response.status).toBe(200);

        expect(await getVisibility(npc.id))
            .toEqual([campaign.id]);
    });

    it('IT-08-46: сохранение прежних настроек при ошибке', async () => {
        const npc = await prepareNpc();

        const initial = await setVisibility(
            master,
            npc.id,
            false,
            [campaign.id]
        );

        expect(initial.status).toBe(200);

        expect(await getVisibility(npc.id))
            .toEqual([campaign.id]);

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [secondCampaign.id, foreignCampaign.id]
        );

        expect(response.status).toBe(400);

        expect(await getVisibility(npc.id))
            .toEqual([campaign.id]);

        const saved = await getNpc(master, npc.id);

        expect(saved.status).toBe(200);
        expect(saved.body.is_visible_to_players)
            .toBe(false);
    });

    it('IT-08-47: сохранение глобальной видимости при ошибке', async () => {
        const npc = await prepareNpc();

        const initial = await setVisibility(
            master,
            npc.id,
            true
        );

        expect(initial.status).toBe(200);

        const response = await setVisibility(
            master,
            npc.id,
            false,
            [foreignCampaign.id]
        );

        expect(response.status).toBe(400);

        const saved = await getNpc(master, npc.id);

        expect(saved.status).toBe(200);
        expect(saved.body.is_visible_to_players)
            .toBe(true);

        expect(await getVisibility(npc.id))
            .toHaveLength(0);
    });

    it('IT-08-48: повторное сохранение видимости', async () => {
        const npc = await prepareNpc();

        for (let i = 0; i < 2; i++) {
            const response = await setVisibility(
                master,
                npc.id,
                false,
                [campaign.id]
            );

            expect(response.status).toBe(200);
        }

        expect(await getVisibility(npc.id))
            .toEqual([campaign.id]);
    });
});

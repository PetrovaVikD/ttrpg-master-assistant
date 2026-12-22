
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

let master;
let otherMaster;
let player;

let world;
let foreignWorld;

let campaign;
let secondCampaign;
let foreignCampaign;

let builtinItem;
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
        game_system_id: gameSystemId
    });

    expect(response.status).toBe(201);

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

    expect(response.status).toBe(201);

    return response.body;
}

const itemProperties = {
    type: 'Оружие',
    rarity: 'Редкий',
    requires_attunement: true,
    weight: 3,
    cost: '150 зм',
    properties: [
        'Универсальное',
        'Магическое оружие'
    ]
};

function itemData(overrides = {}) {
    return {
        name: `Test item ${randomUUID()}`,
        rarity: 'Редкий',
        description: 'Описание тестового предмета',
        properties: itemProperties,
        ...overrides
    };
}

function createItem(user, worldId, data) {
    return api(
        user,
        'post',
        `/api/worlds/${worldId}/items`
    ).send(data);
}

async function prepareItem(
    owner = master,
    targetWorld = world,
    overrides = {}
) {
    const response = await createItem(
        owner,
        targetWorld.id,
        itemData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getItem(user, id) {
    return api(
        user,
        'get',
        `/api/items/${id}`
    );
}

function getItems(user, worldId) {
    return api(
        user,
        'get',
        `/api/worlds/${worldId}/items`
    );
}

function updateItem(user, id, data) {
    return api(
        user,
        'put',
        `/api/items/${id}`
    ).send(data);
}

function deleteItem(user, id) {
    return api(
        user,
        'delete',
        `/api/items/${id}`
    );
}

function setVisibility(user, id, data) {
    return api(
        user,
        'patch',
        `/api/items/${id}/visibility`
    ).send(data);
}

async function getSavedItem(
    id,
    owner = master,
    targetWorld = world
) {
    const response = await getItems(
        owner,
        targetWorld.id
    );

    expect(response.status).toBe(200);

    return response.body.find(x => x.id === id);
}

function expectDenied(response) {
    expect(
        [403, 404],
        JSON.stringify(response.body)
    ).toContain(response.status);
}

function requireBuiltinItem() {
    expect(
        builtinItem,
        'Не найден встроенный предмет'
    ).toBeDefined();

    return builtinItem;
}


beforeAll(async () => {
    const db = await pool.query(
        'SELECT current_database() AS name'
    );

    expect(db.rows[0].name).toBe('ttrpg_test');

    const system = await pool.query(
        `SELECT id FROM game_systems WHERE name = $1`,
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

    const response = await getItems(
        master,
        world.id
    );

    expect(response.status).toBe(200);

    builtinItem = response.body.find(
        item => item.is_builtin === true
    );

    requireBuiltinItem();
});


afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const entry of worlds) {
            const response = await api(
                entry.owner,
                'delete',
                `/api/worlds/${entry.id}`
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


describe('IT-11 — Предметы', () => {

    it('IT-11-01: создание предмета', async () => {
        const data = itemData();

        const response = await createItem(
            master,
            world.id,
            data
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            ...data,
            world_id: world.id,
            owner_id: master.id,
            is_builtin: false,
            is_visible_to_players: false
        });

        const saved = await getItem(
            master,
            response.body.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body).toEqual(response.body);
    });

    it('IT-11-02: минимальный набор полей', async () => {
        const response = await createItem(
            master,
            world.id,
            {
                name: 'Minimal item',
                rarity: 'Обычный'
            }
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            name: 'Minimal item',
            rarity: 'Обычный',
            description: null,
            properties: null,
            image_path: null,
            is_builtin: false,
            is_visible_to_players: false
        });
    });

    it('IT-11-03: сохранение JSONB-свойств', async () => {
        const item = await prepareItem();

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.status).toBe(200);

        expect(saved.body.properties)
            .toEqual(itemProperties);
    });

    it('IT-11-04: создание с глобальной видимостью', async () => {
        const item = await prepareItem(
            master,
            world,
            { is_visible_to_players: true }
        );

        expect(item.is_visible_to_players)
            .toBe(true);
    });

    it('IT-11-05: создание без имени', async () => {
        const response = await createItem(
            master,
            world.id,
            { rarity: 'Обычный' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-11-06: создание без редкости', async () => {
        const response = await createItem(
            master,
            world.id,
            { name: 'Test item' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-11-07: создание в чужом мире', async () => {
        const response = await createItem(
            master,
            foreignWorld.id,
            itemData()
        );

        expectDenied(response);
    });

    it('IT-11-08: создание предмета игроком', async () => {
        const response = await createItem(
            player,
            world.id,
            itemData()
        );

        expect(response.status).toBe(403);
    });

    it('IT-11-09: создание без авторизации', async () => {
        const response = await createItem(
            null,
            world.id,
            itemData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-11-10: получение списка предметов', async () => {
        const first = await prepareItem();
        const second = await prepareItem();

        const response = await getItems(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(x => x.id);

        expect(ids).toContain(first.id);
        expect(ids).toContain(second.id);
    });

    it('IT-11-11: получение встроенного предмета', async () => {
        const builtin = requireBuiltinItem();

        const response = await getItem(
            master,
            builtin.id
        );

        expect(response.status).toBe(200);
        expect(response.body.is_builtin).toBe(true);

        expect(
            await getSavedItem(builtin.id)
        ).toBeDefined();
    });

    it('IT-11-12: изоляция предметов разных миров', async () => {
        const own = await prepareItem();

        const foreign = await prepareItem(
            otherMaster,
            foreignWorld
        );

        const ownList = await getItems(
            master,
            world.id
        );

        const foreignList = await getItems(
            otherMaster,
            foreignWorld.id
        );

        expect(ownList.status).toBe(200);
        expect(foreignList.status).toBe(200);

        const ownIds = ownList.body.map(x => x.id);
        const foreignIds = foreignList.body.map(x => x.id);

        expect(ownIds).toContain(own.id);
        expect(ownIds).not.toContain(foreign.id);

        expect(foreignIds).toContain(foreign.id);
        expect(foreignIds).not.toContain(own.id);
    });

    it('IT-11-13: получение предмета по ID', async () => {
        const item = await prepareItem();

        const response = await getItem(
            master,
            item.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual(item);
    });

    it('IT-11-14: получение чужого предмета', async () => {
        const item = await prepareItem(
            otherMaster,
            foreignWorld
        );

        const response = await getItem(
            master,
            item.id
        );

        expect(response.status).toBe(404);
    });

    it('IT-11-15: получение несуществующего предмета', async () => {
        const response = await getItem(
            master,
            -1
        );

        expect(response.status).toBe(404);
    });

    it('IT-11-16: обновление основных полей', async () => {
        const item = await prepareItem();

        const changes = {
            name: 'Updated item',
            rarity: 'Легендарный',
            description: 'Новое описание',
            properties: {
                ...itemProperties,
                rarity: 'Легендарный',
                weight: 5
            }
        };

        const response = await updateItem(
            master,
            item.id,
            changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.body).toMatchObject(changes);
    });

    it('IT-11-17: частичное обновление', async () => {
        const item = await prepareItem();

        const response = await updateItem(
            master,
            item.id,
            { name: 'Renamed item' }
        );

        expect(response.status).toBe(200);

        const {
            updated_at,
            ...original
        } = item;

        expect(response.body).toMatchObject({
            ...original,
            name: 'Renamed item'
        });
    });

    it('IT-11-18: обновление чужого предмета', async () => {
        const item = await prepareItem(
            otherMaster,
            foreignWorld
        );

        const response = await updateItem(
            master,
            item.id,
            { name: 'Unauthorized change' }
        );

        expectDenied(response);

        const saved = await getItem(
            otherMaster,
            item.id
        );

        expect(saved.body).toEqual(item);
    });

    it('IT-11-19: запрет обновления встроенного предмета', async () => {
        const builtin = requireBuiltinItem();

        const before = await getItem(
            master,
            builtin.id
        );

        const response = await updateItem(
            master,
            builtin.id,
            {
                name: before.body.name,
                image_path: before.body.image_path
            }
        );

        expectDenied(response);

        const after = await getItem(
            master,
            builtin.id
        );

        expect(after.body).toEqual(before.body);
    });

    it('IT-11-20: обновление предмета игроком', async () => {
        const item = await prepareItem();

        const response = await updateItem(
            player,
            item.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(403);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.body).toEqual(item);
    });

    it('IT-11-21: удаление чужого предмета', async () => {
        const item = await prepareItem(
            otherMaster,
            foreignWorld
        );

        const response = await deleteItem(
            master,
            item.id
        );

        expectDenied(response);

        const saved = await getItem(
            otherMaster,
            item.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body).toEqual(item);
    });

    it('IT-11-22: запрет удаления встроенного предмета', async () => {
        const builtin = requireBuiltinItem();

        const response = await deleteItem(
            master,
            builtin.id
        );

        expect(response.status).toBe(403);

        const saved = await getItem(
            master,
            builtin.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-11-23: удаление собственного предмета', async () => {
        const item = await prepareItem();

        const response = await deleteItem(
            master,
            item.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.status).toBe(404);
    });

    it('IT-11-24: повторное удаление', async () => {
        const item = await prepareItem();

        const first = await deleteItem(
            master,
            item.id
        );

        expect(first.status).toBe(200);

        const second = await deleteItem(
            master,
            item.id
        );

        expect(second.status).toBe(404);
    });

    it('IT-11-25: удаление предмета игроком', async () => {
        const item = await prepareItem();

        const response = await deleteItem(
            player,
            item.id
        );

        expect(response.status).toBe(403);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-11-26: получение списка без авторизации', async () => {
        const response = await getItems(
            null,
            world.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-11-27: включение глобальной видимости', async () => {
        const item = await prepareItem();

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: true,
                campaign_ids: []
            }
        );

        expect(response.status).toBe(200);

        const saved = await getSavedItem(item.id);

        expect(saved.is_visible_to_players)
            .toBe(true);

        expect(saved.visible_campaign_ids)
            .toEqual([]);
    });

    it('IT-11-28: видимость для одной кампании', async () => {
        const item = await prepareItem();

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [campaign.id]
            }
        );

        expect(response.status).toBe(200);

        const saved = await getSavedItem(item.id);

        expect(saved.is_visible_to_players)
            .toBe(false);

        expect(saved.visible_campaign_ids)
            .toEqual([campaign.id]);
    });

    it('IT-11-29: видимость для нескольких кампаний', async () => {
        const item = await prepareItem();

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [
                    campaign.id,
                    secondCampaign.id
                ]
            }
        );

        expect(response.status).toBe(200);

        const saved = await getSavedItem(item.id);

        expect(saved.visible_campaign_ids)
            .toHaveLength(2);

        expect(saved.visible_campaign_ids)
            .toEqual(expect.arrayContaining([
                campaign.id,
                secondCampaign.id
            ]));
    });

    it('IT-11-30: полное отключение видимости', async () => {
        const item = await prepareItem();

        const first = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [campaign.id]
            }
        );

        expect(first.status).toBe(200);

        const second = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: []
            }
        );

        expect(second.status).toBe(200);

        const saved = await getSavedItem(item.id);

        expect(saved.is_visible_to_players)
            .toBe(false);

        expect(saved.visible_campaign_ids)
            .toEqual([]);
    });

    it('IT-11-31: глобальная видимость удаляет отдельные связи', async () => {
        const item = await prepareItem();

        const first = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [campaign.id]
            }
        );

        expect(first.status).toBe(200);

        const second = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: true,
                campaign_ids: []
            }
        );

        expect(second.status).toBe(200);

        const saved = await getSavedItem(item.id);

        expect(saved.is_visible_to_players)
            .toBe(true);

        expect(saved.visible_campaign_ids)
            .toEqual([]);
    });

    it('IT-11-32: изменение видимости чужого предмета', async () => {
        const item = await prepareItem(
            otherMaster,
            foreignWorld
        );

        const before = await getSavedItem(
            item.id,
            otherMaster,
            foreignWorld
        );

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: true,
                campaign_ids: []
            }
        );

        expectDenied(response);

        const after = await getSavedItem(
            item.id,
            otherMaster,
            foreignWorld
        );

        expect(after).toEqual(before);
    });

    it('IT-11-33: изменение видимости игроком', async () => {
        const item = await prepareItem();

        const before = await getSavedItem(item.id);

        const response = await setVisibility(
            player,
            item.id,
            {
                visible_to_all: true,
                campaign_ids: []
            }
        );

        expect(response.status).toBe(403);

        expect(
            await getSavedItem(item.id)
        ).toEqual(before);
    });

    it('IT-11-34: изменение видимости без авторизации', async () => {
        const item = await prepareItem();

        const response = await setVisibility(
            null,
            item.id,
            {
                visible_to_all: true,
                campaign_ids: []
            }
        );

        expect(response.status).toBe(401);
    });

    it('IT-11-35: изменение видимости несуществующего предмета', async () => {
        const response = await setVisibility(
            master,
            -1,
            {
                visible_to_all: true,
                campaign_ids: []
            }
        );

        expect(response.status).toBe(404);
    });

    it('IT-11-36: назначение видимости чужой кампании', async () => {
        const item = await prepareItem();

        const before = await getSavedItem(item.id);

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [foreignCampaign.id]
            }
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedItem(item.id)
        ).toEqual(before);
    });

    it('IT-11-37: отсутствие дублирования предметов в списке', async () => {
        const item = await prepareItem();

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [
                    campaign.id,
                    secondCampaign.id
                ]
            }
        );

        expect(response.status).toBe(200);

        const list = await getItems(
            master,
            world.id
        );

        expect(
            list.body.filter(x => x.id === item.id)
        ).toHaveLength(1);
    });

    it('IT-11-38: запрет изменения видимости встроенного предмета', async () => {
        const builtin = requireBuiltinItem();

        const before = await getSavedItem(builtin.id);

        const response = await setVisibility(
            master,
            builtin.id,
            {
                visible_to_all:
                    before.is_visible_to_players,
                campaign_ids:
                    before.visible_campaign_ids
            }
        );

        expectDenied(response);

        expect(
            await getSavedItem(builtin.id)
        ).toEqual(before);
    });

    it('IT-11-39: невозможность подмены признака встроенности', async () => {
        const item = await prepareItem(
            master,
            world,
            { is_builtin: true }
        );

        expect(item.is_builtin).toBe(false);
    });

    it('IT-11-40: невозможность подмены владельца', async () => {
        const item = await prepareItem(
            master,
            world,
            { owner_id: otherMaster.id }
        );

        expect(item.owner_id).toBe(master.id);
    });

    it('IT-11-41: невозможность переноса предмета в другой мир', async () => {
        const item = await prepareItem();

        const response = await updateItem(
            master,
            item.id,
            {
                world_id: foreignWorld.id,
                owner_id: otherMaster.id,
                is_builtin: true
            }
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            world_id: world.id,
            owner_id: master.id,
            is_builtin: false
        });
    });

    it('IT-11-42: сортировка пользовательских предметов', async () => {
        const first = await prepareItem(
            master,
            world,
            { name: 'AAA Test item' }
        );

        const second = await prepareItem(
            master,
            world,
            { name: 'BBB Test item' }
        );

        const third = await prepareItem(
            master,
            world,
            { name: 'CCC Test item' }
        );

        const response = await getItems(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const expected = [
            first.id,
            second.id,
            third.id
        ];

        const actual = response.body
            .filter(x => expected.includes(x.id))
            .map(x => x.id);

        expect(actual).toEqual(expected);
    });

    it('IT-11-43: встроенные предметы располагаются первыми', async () => {
        await prepareItem();

        const response = await getItems(
            master,
            world.id
        );

        expect(response.status).toBe(200);

        const flags = response.body.map(
            x => Number(x.is_builtin)
        );

        expect(flags).toContain(1);
        expect(flags).toContain(0);

        expect(flags).toEqual(
            [...flags].sort((a, b) => b - a)
        );
    });

    it('IT-11-44: обновление без авторизации', async () => {
        const item = await prepareItem();

        const response = await updateItem(
            null,
            item.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(401);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.body).toEqual(item);
    });

    it('IT-11-45: удаление без авторизации', async () => {
        const item = await prepareItem();

        const response = await deleteItem(
            null,
            item.id
        );

        expect(response.status).toBe(401);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-11-46: замена набора JSONB-свойств', async () => {
        const item = await prepareItem();

        const properties = {
            ...itemProperties,
            properties: []
        };

        const response = await updateItem(
            master,
            item.id,
            { properties }
        );

        expect(response.status).toBe(200);

        expect(response.body.properties)
            .toEqual(properties);

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.body.properties)
            .toEqual(properties);
    });

    it('IT-11-47: сохранение массива свойств встроенного формата', async () => {
        const properties = [
            'Первое свойство',
            'Второе свойство'
        ];

        const item = await prepareItem(
            master,
            world,
            { properties }
        );

        const saved = await getItem(
            master,
            item.id
        );

        expect(saved.body.properties)
            .toEqual(properties);
    });

    it('IT-11-48: повторное назначение одной кампании', async () => {
        const item = await prepareItem();

        const response = await setVisibility(
            master,
            item.id,
            {
                visible_to_all: false,
                campaign_ids: [
                    campaign.id,
                    campaign.id
                ]
            }
        );

        expect(response.status).toBe(200);

        const saved = await getSavedItem(item.id);

        expect(saved.visible_campaign_ids)
            .toEqual([campaign.id]);
    });
});


describe('IT-11 — Дополнительные проверки', () => {

    it.each([
        ['IT-11-49', 'true'],
        ['IT-11-50', 1],
        ['IT-11-51', null],
        ['IT-11-52', undefined]
    ])('%s: некорректное значение видимости', async (id, value) => {
        const item = await prepareItem();
        const before = await getSavedItem(item.id);

        const response = await setVisibility(master, item.id, {
            visible_to_all: value,
            campaign_ids: []
        });

        expect(response.status).toBe(400);
        expect(await getSavedItem(item.id)).toEqual(before);
    });

    it('IT-11-53: список кампаний не является массивом', async () => {
        const item = await prepareItem();

        const response = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: campaign.id
        });

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-11-54', 0],
        ['IT-11-55', -1],
        ['IT-11-56', 1.5],
        ['IT-11-57', '15abc'],
        ['IT-11-58', true],
        ['IT-11-59', null],
        ['IT-11-60', [1]],
        ['IT-11-61', 2147483648]
    ])('%s: некорректный ID кампании', async (id, campaignId) => {
        const item = await prepareItem();
        const before = await getSavedItem(item.id);

        const response = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: [campaignId]
        });

        expect(response.status).toBe(400);
        expect(await getSavedItem(item.id)).toEqual(before);
    });

    it('IT-11-62: строковый ID кампании', async () => {
        const item = await prepareItem();

        const response = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: [String(campaign.id)]
        });

        expect(response.status).toBe(200);

        const saved = await getSavedItem(item.id);
        expect(saved.visible_campaign_ids).toEqual([campaign.id]);
    });

    it('IT-11-63: одинаковые числовой и строковый ID', async () => {
        const item = await prepareItem();

        const response = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id, String(campaign.id)]
        });

        expect(response.status).toBe(200);

        const saved = await getSavedItem(item.id);
        expect(saved.visible_campaign_ids).toEqual([campaign.id]);
    });

    it('IT-11-64: сохранение прежних связей при выборе чужой кампании', async () => {
        const item = await prepareItem();

        const initial = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        });

        expect(initial.status).toBe(200);

        const before = await getSavedItem(item.id);

        const response = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: [secondCampaign.id, foreignCampaign.id]
        });

        expect(response.status).toBe(400);
        expect(await getSavedItem(item.id)).toEqual(before);
    });

    it('IT-11-65: сохранение глобальной видимости при ошибке', async () => {
        const item = await prepareItem(master, world, {
            is_visible_to_players: true
        });

        const before = await getSavedItem(item.id);

        const response = await setVisibility(master, item.id, {
            visible_to_all: false,
            campaign_ids: [foreignCampaign.id]
        });

        expect(response.status).toBe(400);
        expect(await getSavedItem(item.id)).toEqual(before);
    });

    it('IT-11-66: повторное назначение одинаковой видимости', async () => {
        const item = await prepareItem();

        const data = {
            visible_to_all: false,
            campaign_ids: [campaign.id]
        };

        const first = await setVisibility(master, item.id, data);
        expect(first.status).toBe(200);

        const before = await getSavedItem(item.id);

        const second = await setVisibility(master, item.id, data);
        expect(second.status).toBe(200);

        const after = await getSavedItem(item.id);

        expect(after.is_visible_to_players)
            .toBe(before.is_visible_to_players);

        expect(after.visible_campaign_ids)
            .toEqual(before.visible_campaign_ids);
    });

    it.each([
        ['IT-11-67', '   '],
        ['IT-11-68', 123],
        ['IT-11-69', true],
        ['IT-11-70', null]
    ])('%s: некорректное имя предмета', async (id, name) => {
        const response = await createItem(master, world.id,
            itemData({ name })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-11-71', '   '],
        ['IT-11-72', 123],
        ['IT-11-73', true],
        ['IT-11-74', null]
    ])('%s: некорректное значение редкости', async (id, rarity) => {
        const response = await createItem(master, world.id,
            itemData({ rarity })
        );

        expect(response.status).toBe(400);
    });

    it('IT-11-75: удаление пробелов по краям строк', async () => {
        const item = await prepareItem(master, world, {
            name: '  Test item  ',
            rarity: '  Редкий  '
        });

        expect(item.name).toBe('Test item');
        expect(item.rarity).toBe('Редкий');
    });

    it('IT-11-76: имя длиной 100 символов', async () => {
        const name = 'A'.repeat(100);
        const item = await prepareItem(master, world, { name });

        expect(item.name).toBe(name);
    });

    it('IT-11-77: имя длиной 101 символ', async () => {
        const response = await createItem(master, world.id,
            itemData({ name: 'A'.repeat(101) })
        );

        expect(response.status).toBe(400);
    });

    it('IT-11-78: редкость длиной 50 символов', async () => {
        const rarity = 'A'.repeat(50);
        const item = await prepareItem(master, world, { rarity });

        expect(item.rarity).toBe(rarity);
    });

    it('IT-11-79: редкость длиной 51 символ', async () => {
        const response = await createItem(master, world.id,
            itemData({ rarity: 'A'.repeat(51) })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-11-80', 'true'],
        ['IT-11-81', 1],
        ['IT-11-82', []]
    ])('%s: некорректная видимость при создании', async (id, value) => {
        const response = await createItem(master, world.id,
            itemData({ is_visible_to_players: value })
        );

        expect(response.status).toBe(400);
    });

    it('IT-11-83: обновление имени до пустого значения', async () => {
        const item = await prepareItem();

        const response = await updateItem(master, item.id, {
            name: '   '
        });

        expect(response.status).toBe(400);

        const saved = await getItem(master, item.id);
        expect(saved.body).toEqual(item);
    });

    it('IT-11-84: обновление редкости до пустого значения', async () => {
        const item = await prepareItem();

        const response = await updateItem(master, item.id, {
            rarity: '   '
        });

        expect(response.status).toBe(400);

        const saved = await getItem(master, item.id);
        expect(saved.body).toEqual(item);
    });

    it('IT-11-85: некорректная видимость при обновлении', async () => {
        const item = await prepareItem();

        const response = await updateItem(master, item.id, {
            is_visible_to_players: 'true'
        });

        expect(response.status).toBe(400);

        const saved = await getItem(master, item.id);
        expect(saved.body).toEqual(item);
    });

    it('IT-11-86: запрет обновления встроенного предмета игроком', async () => {
        const builtin = requireBuiltinItem();
        const before = await getItem(master, builtin.id);

        const response = await updateItem(player, builtin.id, {
            name: before.body.name
        });

        expect(response.status).toBe(403);

        const after = await getItem(master, builtin.id);
        expect(after.body).toEqual(before.body);
    });

    it('IT-11-87: запрет удаления встроенного предмета игроком', async () => {
        const builtin = requireBuiltinItem();
        const before = await getItem(master, builtin.id);

        const response = await deleteItem(player, builtin.id);

        expect(response.status).toBe(403);

        const after = await getItem(master, builtin.id);
        expect(after.body).toEqual(before.body);
    });

    it('IT-11-88: запрет изменения видимости встроенного предмета игроком', async () => {
        const builtin = requireBuiltinItem();
        const before = await getSavedItem(builtin.id);

        const response = await setVisibility(player, builtin.id, {
            visible_to_all: before.is_visible_to_players,
            campaign_ids: before.visible_campaign_ids
        });

        expect(response.status).toBe(403);
        expect(await getSavedItem(builtin.id)).toEqual(before);
    });
});

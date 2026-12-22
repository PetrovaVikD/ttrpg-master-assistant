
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
const campaigns = [];

let master;
let player;
let secondPlayer;
let pendingPlayer;
let rejectedPlayer;
let outsider;

let world;
let campaign;
let secondCampaign;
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

async function prepareCampaign() {
    const response = await api(
        master,
        'post',
        '/api/campaigns'
    ).send({
        world_id: world.id,
        name: `Test campaign ${randomUUID()}`,
        description: 'Party bestiary testing'
    });

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    campaigns.push(response.body.id);

    return response.body;
}

async function prepareParticipant(
    user,
    targetCampaign,
    status = 'approved'
) {
    const joined = await api(
        user,
        'post',
        '/api/campaigns/join'
    ).send({
        access_code: targetCampaign.access_code
    });

    expect(
        joined.status,
        JSON.stringify(joined.body)
    ).toBe(200);

    if (status !== 'pending') {
        const response = await api(
            master,
            'put',
            `/api/campaigns/${targetCampaign.id}/participants/${user.id}`
        ).send({ status });

        expect(response.status).toBe(200);
    }
}

function creatureData(overrides = {}) {
    return {
        name: `Test creature ${randomUUID()}`,
        type: 'Гуманоид',
        hp: 30,
        ac: 15,
        vulnerabilities: 'Огонь',
        resistances: 'Холод',
        description: 'Описание группового существа',
        ...overrides
    };
}

function creaturePath(campaignId) {
    return `/api/player/campaigns/${campaignId}/party-creatures`;
}

function createCreature(user, campaignId, data) {
    return api(
        user,
        'post',
        creaturePath(campaignId)
    ).send(data);
}

async function prepareCreature(
    user = player,
    targetCampaign = campaign,
    overrides = {}
) {
    const response = await createCreature(
        user,
        targetCampaign.id,
        creatureData(overrides)
    );

    expect(
        response.status,
        JSON.stringify(response.body)
    ).toBe(201);

    return response.body;
}

function getCreatures(user, campaignId) {
    return api(
        user,
        'get',
        creaturePath(campaignId)
    );
}

function updateCreature(user, campaignId, id, data) {
    return api(
        user,
        'patch',
        `${creaturePath(campaignId)}/${id}`
    ).send(data);
}

function deleteCreature(user, campaignId, id) {
    return api(
        user,
        'delete',
        `${creaturePath(campaignId)}/${id}`
    );
}

async function getSavedCreature(
    id,
    user = player,
    targetCampaign = campaign
) {
    const response = await getCreatures(
        user,
        targetCampaign.id
    );

    expect(response.status).toBe(200);

    return response.body.find(item => item.id === id);
}

function expectDenied(response) {
    expect(
        [403, 404],
        JSON.stringify(response.body)
    ).toContain(response.status);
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
    player = await prepareUser('player');
    secondPlayer = await prepareUser('player');
    pendingPlayer = await prepareUser('player');
    rejectedPlayer = await prepareUser('player');
    outsider = await prepareUser('player');

    const worldResponse = await api(
        master,
        'post',
        '/api/worlds'
    ).send({
        name: `Test world ${randomUUID()}`,
        game_system_id: gameSystemId
    });

    expect(worldResponse.status).toBe(201);

    world = worldResponse.body;

    campaign = await prepareCampaign();
    secondCampaign = await prepareCampaign();

    await prepareParticipant(player, campaign);
    await prepareParticipant(secondPlayer, campaign);

    await prepareParticipant(
        pendingPlayer,
        campaign,
        'pending'
    );

    await prepareParticipant(
        rejectedPlayer,
        campaign,
        'rejected'
    );

    await prepareParticipant(player, secondCampaign);
});


afterAll(async () => {
    try {
        const db = await pool.query(
            'SELECT current_database() AS name'
        );

        expect(db.rows[0].name).toBe('ttrpg_test');

        for (const id of campaigns) {
            const response = await api(
                master,
                'delete',
                `/api/campaigns/${id}`
            );

            expect(
                [200, 404],
                JSON.stringify(response.body)
            ).toContain(response.status);
        }

        if (world) {
            const response = await api(
                master,
                'delete',
                `/api/worlds/${world.id}`
            );

            expect([200, 404])
                .toContain(response.status);
        }

        await deleteTestUsers(emails);

    } finally {
        await pool.end();
    }
});


describe('IT-10 — Групповой бестиарий', () => {

    it('IT-10-01: создание существа участником', async () => {
        const data = creatureData();

        const response = await createCreature(
            player,
            campaign.id,
            data
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(201);

        expect(response.body).toMatchObject(data);

        const saved = await getSavedCreature(
            response.body.id
        );

        expect(saved).toMatchObject(data);
    });

    it('IT-10-02: минимальный набор полей', async () => {
        const name = `Minimal ${randomUUID()}`;

        const response = await createCreature(
            player,
            campaign.id,
            { name }
        );

        expect(response.status).toBe(201);

        expect(response.body).toMatchObject({
            name,
            type: null,
            hp: null,
            ac: null,
            vulnerabilities: null,
            resistances: null,
            description: null
        });
    });

    it('IT-10-03: создание без имени', async () => {
        const response = await createCreature(
            player,
            campaign.id,
            { hp: 10 }
        );

        expect(response.status).toBe(400);
    });

    it('IT-10-04: создание с пустым именем', async () => {
        const response = await createCreature(
            player,
            campaign.id,
            { name: '' }
        );

        expect(response.status).toBe(400);
    });

    it('IT-10-05: получение списка существ', async () => {
        const first = await prepareCreature();
        const second = await prepareCreature();

        const response = await getCreatures(
            player,
            campaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ id: first.id }),
                expect.objectContaining({ id: second.id })
            ])
        );
    });

    it('IT-10-06: доступ второго участника к существу', async () => {
        const creature = await prepareCreature();

        const saved = await getSavedCreature(
            creature.id,
            secondPlayer
        );

        expect(saved).toEqual(creature);
    });

    it('IT-10-07: обновление всех основных полей', async () => {
        const creature = await prepareCreature();

        const changes = {
            name: 'Updated party creature',
            type: 'Зверь',
            hp: 45,
            ac: 18,
            vulnerabilities: 'Кислота',
            resistances: 'Огонь',
            description: 'Новое описание'
        };

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            changes
        );

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject(changes);

        const saved = await getSavedCreature(
            creature.id
        );

        expect(saved).toMatchObject(changes);
    });

    it('IT-10-08: частичное обновление', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            { name: 'Renamed creature' }
        );

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            ...creature,
            name: 'Renamed creature'
        });
    });

    it('IT-10-09: обновление другим участником', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            secondPlayer,
            campaign.id,
            creature.id,
            { description: 'Обновлено участником группы' }
        );

        expect(response.status).toBe(200);

        const saved = await getSavedCreature(
            creature.id
        );

        expect(saved.description)
            .toBe('Обновлено участником группы');
    });

    it('IT-10-10: удаление существа', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            player,
            campaign.id,
            creature.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(
            await getSavedCreature(creature.id)
        ).toBeUndefined();
    });

    it('IT-10-11: удаление другим участником', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            secondPlayer,
            campaign.id,
            creature.id
        );

        expect(response.status).toBe(200);

        expect(
            await getSavedCreature(creature.id)
        ).toBeUndefined();
    });

    it('IT-10-12: повторное удаление', async () => {
        const creature = await prepareCreature();

        const first = await deleteCreature(
            player,
            campaign.id,
            creature.id
        );

        expect(first.status).toBe(200);

        const second = await deleteCreature(
            player,
            campaign.id,
            creature.id
        );

        expect(second.status).toBe(404);
    });

    it('IT-10-13: обновление несуществующего существа', async () => {
        const response = await updateCreature(
            player,
            campaign.id,
            2147483647,
            { name: 'Missing creature' }
        );

        expect(response.status).toBe(404);
    });

    it('IT-10-14: изоляция списков разных кампаний', async () => {
        const first = await prepareCreature();

        const second = await prepareCreature(
            player,
            secondCampaign
        );

        const firstList = await getCreatures(
            player,
            campaign.id
        );

        const secondList = await getCreatures(
            player,
            secondCampaign.id
        );

        expect(firstList.status).toBe(200);
        expect(secondList.status).toBe(200);

        const firstIds = firstList.body.map(x => x.id);
        const secondIds = secondList.body.map(x => x.id);

        expect(firstIds).toContain(first.id);
        expect(firstIds).not.toContain(second.id);

        expect(secondIds).toContain(second.id);
        expect(secondIds).not.toContain(first.id);
    });

    it('IT-10-15: обновление через ID другой кампании', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            secondCampaign.id,
            creature.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(404);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it('IT-10-16: удаление через ID другой кампании', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            player,
            secondCampaign.id,
            creature.id
        );

        expect(response.status).toBe(404);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it.each([
        ['IT-10-17', 'pending'],
        ['IT-10-18', 'rejected'],
        ['IT-10-19', 'outsider']
    ])('%s: запрет чтения для %s', async (id, role) => {
        const users = {
            pending: pendingPlayer,
            rejected: rejectedPlayer,
            outsider
        };

        await prepareCreature();

        const response = await getCreatures(
            users[role],
            campaign.id
        );

        if (response.status === 200) {
            expect(response.body).toEqual([]);
        } else {
            expectDenied(response);
        }
    });

    it.each([
        ['IT-10-20', 'pending'],
        ['IT-10-21', 'rejected'],
        ['IT-10-22', 'outsider']
    ])('%s: запрет создания для %s', async (id, role) => {
        const users = {
            pending: pendingPlayer,
            rejected: rejectedPlayer,
            outsider
        };

        const data = creatureData();

        const response = await createCreature(
            users[role],
            campaign.id,
            data
        );

        const list = await getCreatures(
            player,
            campaign.id
        );

        expect(list.status).toBe(200);

        expect(
            list.body.some(x => x.name === data.name)
        ).toBe(false);

        expectDenied(response);
    });

    it.each([
        ['IT-10-23', 'pending'],
        ['IT-10-24', 'rejected'],
        ['IT-10-25', 'outsider']
    ])('%s: запрет обновления для %s', async (id, role) => {
        const users = {
            pending: pendingPlayer,
            rejected: rejectedPlayer,
            outsider
        };

        const creature = await prepareCreature();

        const response = await updateCreature(
            users[role],
            campaign.id,
            creature.id,
            { name: 'Unauthorized change' }
        );

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);

        expectDenied(response);
    });

    it.each([
        ['IT-10-26', 'pending'],
        ['IT-10-27', 'rejected'],
        ['IT-10-28', 'outsider']
    ])('%s: запрет удаления для %s', async (id, role) => {
        const users = {
            pending: pendingPlayer,
            rejected: rejectedPlayer,
            outsider
        };

        const creature = await prepareCreature();

        const response = await deleteCreature(
            users[role],
            campaign.id,
            creature.id
        );

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);

        expectDenied(response);
    });

    it('IT-10-29: запрет доступа мастеру через API игрока', async () => {
        const response = await getCreatures(
            master,
            campaign.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-10-30: получение списка без авторизации', async () => {
        const response = await getCreatures(
            null,
            campaign.id
        );

        expect(response.status).toBe(401);
    });

    it('IT-10-31: создание без авторизации', async () => {
        const response = await createCreature(
            null,
            campaign.id,
            creatureData()
        );

        expect(response.status).toBe(401);
    });

    it('IT-10-32: обновление без авторизации', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            null,
            campaign.id,
            creature.id,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(401);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it('IT-10-33: удаление без авторизации', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            null,
            campaign.id,
            creature.id
        );

        expect(response.status).toBe(401);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it('IT-10-34: создание существа с нулевым HP', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            { hp: 0 }
        );

        expect(creature.hp).toBe(0);

        const saved = await getSavedCreature(
            creature.id
        );

        expect(saved.hp).toBe(0);
    });

    it('IT-10-35: обновление HP до нуля', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            { hp: 0 }
        );

        expect(response.status).toBe(200);
        expect(response.body.hp).toBe(0);

        const saved = await getSavedCreature(
            creature.id
        );

        expect(saved.hp).toBe(0);
    });

    it('IT-10-36: числовые параметры в строковом формате', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            {
                hp: '25',
                ac: '14'
            }
        );

        expect(creature.hp).toBe(25);
        expect(creature.ac).toBe(14);
    });

    it.each([
        ['IT-10-37', { hp: '15abc' }],
        ['IT-10-38', { hp: 1.5 }],
        ['IT-10-39', { hp: 32768 }],
        ['IT-10-40', { ac: 'abc' }],
        ['IT-10-41', { ac: 1.5 }]
    ])('%s: некорректное числовое значение', async (id, data) => {
        const payload = creatureData(data);

        const response = await createCreature(
            player,
            campaign.id,
            payload
        );

        expect(response.status).toBe(400);

        const list = await getCreatures(
            player,
            campaign.id
        );

        expect(
            list.body.some(x => x.name === payload.name)
        ).toBe(false);
    });

    it('IT-10-42: некорректный HP при обновлении', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            { hp: '15abc' }
        );

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);

        expect(response.status).toBe(400);
    });

    it('IT-10-43: сортировка существ по имени', async () => {
        const first = await prepareCreature(
            player,
            campaign,
            { name: 'AAA Test creature' }
        );

        const second = await prepareCreature(
            player,
            campaign,
            { name: 'BBB Test creature' }
        );

        const third = await prepareCreature(
            player,
            campaign,
            { name: 'CCC Test creature' }
        );

        const response = await getCreatures(
            player,
            campaign.id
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

    it('IT-10-44: невозможность подмены кампании при создании', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            { campaign_id: secondCampaign.id }
        );

        expect(
            await getSavedCreature(creature.id)
        ).toBeDefined();

        expect(
            await getSavedCreature(
                creature.id,
                player,
                secondCampaign
            )
        ).toBeUndefined();
    });

    it('IT-10-45: невозможность переноса существа через PATCH', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            { campaign_id: secondCampaign.id }
        );

        expect(response.status).toBe(200);

        expect(
            await getSavedCreature(creature.id)
        ).toBeDefined();

        expect(
            await getSavedCreature(
                creature.id,
                player,
                secondCampaign
            )
        ).toBeUndefined();
    });
});


describe('IT-10 — Дополнительные проверки', () => {

    it.each([
        ['IT-10-46', -1],
        ['IT-10-47', true],
        ['IT-10-48', [15]],
        ['IT-10-49', {}],
        ['IT-10-50', '1.5'],
        ['IT-10-51', ' 15 ']
    ])('%s: недопустимое значение HP', async (id, hp) => {
        const response = await createCreature(
            player,
            campaign.id,
            creatureData({ hp })
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ['IT-10-52', -1],
        ['IT-10-53', 32768],
        ['IT-10-54', true]
    ])('%s: недопустимое значение AC', async (id, ac) => {
        const response = await createCreature(
            player,
            campaign.id,
            creatureData({ ac })
        );

        expect(response.status).toBe(400);
    });

    it('IT-10-55: верхняя граница HP и AC', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            {
                hp: 32767,
                ac: 32767
            }
        );

        expect(creature.hp).toBe(32767);
        expect(creature.ac).toBe(32767);
    });

    it('IT-10-56: нулевое значение AC', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            { ac: 0 }
        );

        expect(creature.ac).toBe(0);
    });

    it('IT-10-57: строковые нулевые значения', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            {
                hp: '0',
                ac: '0'
            }
        );

        expect(creature.hp).toBe(0);
        expect(creature.ac).toBe(0);
    });

    it('IT-10-58: пустые необязательные поля', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            {
                hp: '',
                ac: ''
            }
        );

        expect(creature.hp).toBeNull();
        expect(creature.ac).toBeNull();
    });

    it('IT-10-59: явные null в числовых полях', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            {
                hp: null,
                ac: null
            }
        );

        expect(creature.hp).toBeNull();
        expect(creature.ac).toBeNull();
    });

    it('IT-10-60: сохранение числовых полей при PATCH с null', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            {
                hp: null,
                ac: null
            }
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual(creature);
    });

    it.each([
        ['IT-10-61', '   '],
        ['IT-10-62', 123],
        ['IT-10-63', true],
        ['IT-10-64', null]
    ])('%s: недопустимое имя', async (id, name) => {
        const response = await createCreature(
            player,
            campaign.id,
            creatureData({ name })
        );

        expect(response.status).toBe(400);
    });

    it('IT-10-65: удаление пробелов по краям имени', async () => {
        const creature = await prepareCreature(
            player,
            campaign,
            { name: '  Test creature  ' }
        );

        expect(creature.name).toBe('Test creature');
    });

    it('IT-10-66: запрет обновления имени до пустого', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            creature.id,
            { name: '   ' }
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it.each([
        ['IT-10-67', '0'],
        ['IT-10-68', '-1'],
        ['IT-10-69', '1.5'],
        ['IT-10-70', '15abc'],
        ['IT-10-71', 'abc'],
        ['IT-10-72', '2147483648']
    ])('%s: некорректный ID кампании', async (id, campaignId) => {
        const response = await getCreatures(
            player,
            campaignId
        );

        expect(response.status).toBe(400);
    });

    it('IT-10-73: некорректный ID кампании при создании', async () => {
        const response = await createCreature(
            player,
            `${campaign.id}abc`,
            creatureData()
        );

        expect(response.status).toBe(400);
    });

    it('IT-10-74: некорректный ID существа при обновлении', async () => {
        const creature = await prepareCreature();

        const response = await updateCreature(
            player,
            campaign.id,
            `${creature.id}abc`,
            { name: 'Unauthorized change' }
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it('IT-10-75: некорректный ID существа при удалении', async () => {
        const creature = await prepareCreature();

        const response = await deleteCreature(
            player,
            campaign.id,
            `${creature.id}abc`
        );

        expect(response.status).toBe(400);

        expect(
            await getSavedCreature(creature.id)
        ).toEqual(creature);
    });

    it('IT-10-76: потеря доступа после отзыва одобрения', async () => {
        const creature = await prepareCreature();

        const participantPath =
            `/api/campaigns/${campaign.id}/participants/${secondPlayer.id}`;

        const revoked = await api(
            master,
            'put',
            participantPath
        ).send({ status: 'rejected' });

        expect(revoked.status).toBe(200);

        try {
            const list = await getCreatures(
                secondPlayer,
                campaign.id
            );

            expect(list.status).toBe(403);

            const created = await createCreature(
                secondPlayer,
                campaign.id,
                creatureData()
            );

            expect(created.status).toBe(403);

            const updated = await updateCreature(
                secondPlayer,
                campaign.id,
                creature.id,
                { name: 'Unauthorized change' }
            );

            expect(updated.status).toBe(403);

            const deleted = await deleteCreature(
                secondPlayer,
                campaign.id,
                creature.id
            );

            expect(deleted.status).toBe(403);

            expect(
                await getSavedCreature(creature.id)
            ).toEqual(creature);

        } finally {
            const restored = await api(
                master,
                'put',
                participantPath
            ).send({ status: 'approved' });

            expect(restored.status).toBe(200);
        }
    });
});

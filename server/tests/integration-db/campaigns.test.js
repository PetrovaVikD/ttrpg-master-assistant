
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
let secondWorld;
let foreignWorld;

const emails = [];
const worlds = [];
const campaigns = [];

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
    const response = await api(user, 'post', '/api/worlds')
        .send({
            name: `Test world ${randomUUID()}`,
            description: 'Integration test world',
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

function campaignData(overrides = {}) {
    return {
        world_id: world.id,
        name: `Test campaign ${randomUUID()}`,
        description: 'Integration test campaign',
        ...overrides
    };
}

async function createCampaign(user, overrides = {}) {
    const response = await api(
        user,
        'post',
        '/api/campaigns'
    ).send(campaignData(overrides));

    if (response.status === 201) {
        campaigns.push({
            id: response.body.id,
            owner: user
        });
    }

    return response;
}

async function prepareCampaign(
    user = master,
    targetWorld = world
) {
    const response = await createCampaign(user, {
        world_id: targetWorld.id
    });

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    return response.body;
}

function getCampaign(user, id) {
    return api(user, 'get', `/api/campaigns/${id}`);
}

function updateCampaign(user, id, data) {
    return api(user, 'put', `/api/campaigns/${id}`)
        .send(data);
}

function deleteCampaign(user, id) {
    return api(user, 'delete', `/api/campaigns/${id}`);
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
    secondWorld = await prepareWorld(master, gameSystemId);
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

        for (const campaign of campaigns) {
            const response = await deleteCampaign(
                campaign.owner,
                campaign.id
            );

            expect([200, 404]).toContain(response.status);
        }

        for (const item of worlds) {
            const response = await api(
                item.owner,
                'delete',
                `/api/worlds/${item.id}`
            );

            expect([200, 404]).toContain(response.status);
        }

        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-04 — Управление кампаниями', () => {

    it('IT-04-01: создание кампании в своём мире', async () => {
        const response = await createCampaign(master, {
            name: 'Test campaign creation'
        });

        expect(response.status, JSON.stringify(response.body))
            .toBe(201);

        expect(response.body).toMatchObject({
            world_id: world.id,
            name: 'Test campaign creation',
            description: 'Integration test campaign',
            is_session_active: false
        });

        expect(response.body.id).toBeDefined();

        const saved = await getCampaign(
            master,
            response.body.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe('Test campaign creation');
    });

    it('IT-04-02: создание без описания', async () => {
        const response = await createCampaign(master, {
            description: undefined
        });

        expect(response.status, JSON.stringify(response.body))
            .toBe(201);

        expect(response.body.description).toBeNull();
    });

    it('IT-04-03: генерация кода доступа', async () => {
        const campaign = await prepareCampaign();

        expect(campaign.access_code).toMatch(/^\d{6}$/);
    });

    it('IT-04-04: уникальность кодов доступа', async () => {
        const first = await prepareCampaign();
        const second = await prepareCampaign();

        expect(first.access_code)
            .not.toBe(second.access_code);
    });

    it('IT-04-05: создание без названия', async () => {
        const response = await createCampaign(master, {
            name: undefined
        });

        expect(response.status).toBe(400);
    });

    it('IT-04-06: создание без идентификатора мира', async () => {
        const response = await createCampaign(master, {
            world_id: undefined
        });

        expect(response.status).toBe(400);
    });

    it('IT-04-07: создание кампании игроком', async () => {
        const response = await createCampaign(player);

        expect(response.status).toBe(403);
    });

    it('IT-04-08: создание без авторизации', async () => {
        const response = await api(
            null,
            'post',
            '/api/campaigns'
        ).send(campaignData());

        expect(response.status).toBe(401);
    });


    it('IT-04-09: создание кампании в чужом мире', async () => {
        const name = `Unauthorized campaign ${randomUUID()}`;

        const response = await createCampaign(master, {
            world_id: foreignWorld.id,
            name
        });

        expect(response.status).toBe(403);

        expect(response.body).toEqual({
            error: 'Access denied'
        });

        const saved = await api(
            otherMaster,
            'get',
            '/api/campaigns'
        ).query({
            world_id: foreignWorld.id
        });

        expect(saved.status).toBe(200);

        expect(
            saved.body.some(item => item.name === name)
        ).toBe(false);
    });


    it('IT-04-10: получение списка своих кампаний', async () => {
        const first = await prepareCampaign();
        const second = await prepareCampaign();

        const response = await api(
            master,
            'get',
            '/api/campaigns'
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(first.id);
        expect(ids).toContain(second.id);
    });

    it('IT-04-11: фильтрация кампаний по миру', async () => {
        const first = await prepareCampaign();
        const second = await prepareCampaign(
            master,
            secondWorld
        );

        const response = await api(
            master,
            'get',
            '/api/campaigns'
        ).query({ world_id: world.id });

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(first.id);
        expect(ids).not.toContain(second.id);

        expect(
            response.body.every(
                item => item.world_id === world.id
            )
        ).toBe(true);
    });

    it('IT-04-12: чужие кампании отсутствуют в списке', async () => {
        const own = await prepareCampaign();

        const foreign = await prepareCampaign(
            otherMaster,
            foreignWorld
        );

        const response = await api(
            master,
            'get',
            '/api/campaigns'
        );

        expect(response.status).toBe(200);

        const ids = response.body.map(item => item.id);

        expect(ids).toContain(own.id);
        expect(ids).not.toContain(foreign.id);
    });

    it('IT-04-13: получение кампании по ID', async () => {
        const campaign = await prepareCampaign();

        const response = await getCampaign(
            master,
            campaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            id: campaign.id,
            name: campaign.name,
            world_id: world.id,
            world_name: world.name,
            world_owner_id: master.id
        });
    });

    it('IT-04-14: получение чужой кампании', async () => {
        const campaign = await prepareCampaign(
            otherMaster,
            foreignWorld
        );

        const response = await getCampaign(
            master,
            campaign.id
        );

        expect(response.status).toBe(404);
    });

    it('IT-04-15: получение несуществующей кампании', async () => {
        const response = await getCampaign(master, -1);

        expect(response.status).toBe(404);
    });

    it('IT-04-16: изменение своей кампании', async () => {
        const campaign = await prepareCampaign();

        const response = await updateCampaign(
            master,
            campaign.id,
            {
                name: 'Updated campaign',
                description: 'Updated description'
            }
        );

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            id: campaign.id,
            name: 'Updated campaign',
            description: 'Updated description'
        });

        const saved = await getCampaign(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe('Updated campaign');
        expect(saved.body.description)
            .toBe('Updated description');
    });

    it('IT-04-17: частичное изменение кампании', async () => {
        const campaign = await prepareCampaign();

        const response = await updateCampaign(
            master,
            campaign.id,
            { name: 'Partially updated campaign' }
        );

        expect(response.status).toBe(200);

        expect(response.body.name)
            .toBe('Partially updated campaign');

        expect(response.body.description)
            .toBe(campaign.description);

        expect(response.body.world_id)
            .toBe(campaign.world_id);

        expect(response.body.access_code)
            .toBe(campaign.access_code);
    });

    it('IT-04-18: изменение чужой кампании', async () => {
        const campaign = await prepareCampaign(
            otherMaster,
            foreignWorld
        );

        const response = await updateCampaign(
            master,
            campaign.id,
            { name: 'Unauthorized update' }
        );

        expect(response.status).toBe(404);

        const saved = await getCampaign(
            otherMaster,
            campaign.id
        );

        expect(saved.status).toBe(200);
        expect(saved.body.name).toBe(campaign.name);
    });

    it('IT-04-19: удаление чужой кампании', async () => {
        const campaign = await prepareCampaign(
            otherMaster,
            foreignWorld
        );

        const response = await deleteCampaign(
            master,
            campaign.id
        );

        expect(response.status).toBe(404);

        const saved = await getCampaign(
            otherMaster,
            campaign.id
        );

        expect(saved.status).toBe(200);
    });

    it('IT-04-20: удаление своей кампании', async () => {
        const campaign = await prepareCampaign();

        const response = await deleteCampaign(
            master,
            campaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getCampaign(
            master,
            campaign.id
        );

        expect(saved.status).toBe(404);
    });

    it('IT-04-21: повторное удаление кампании', async () => {
        const campaign = await prepareCampaign();

        const first = await deleteCampaign(
            master,
            campaign.id
        );

        expect(first.status).toBe(200);

        const second = await deleteCampaign(
            master,
            campaign.id
        );

        expect(second.status).toBe(404);
    });

    it('IT-04-22: получение списка без авторизации', async () => {
        const response = await api(
            null,
            'get',
            '/api/campaigns'
        );

        expect(response.status).toBe(401);
    });

    it('IT-04-23: изменение кампании игроком', async () => {
        const campaign = await prepareCampaign();

        const response = await updateCampaign(
            player,
            campaign.id,
            { name: 'Unauthorized update' }
        );

        expect(response.status).toBe(403);
    });

    it('IT-04-24: удаление кампании игроком', async () => {
        const campaign = await prepareCampaign();

        const response = await deleteCampaign(
            player,
            campaign.id
        );

        expect(response.status).toBe(403);
    });
});

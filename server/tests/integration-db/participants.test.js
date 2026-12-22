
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
let secondPlayer;
let thirdPlayer;
let world;

const emails = [];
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

async function prepareCampaign() {
    const response = await api(
        master,
        'post',
        '/api/campaigns'
    ).send({
        world_id: world.id,
        name: `Test campaign ${randomUUID()}`,
        description: 'Participants integration test'
    });

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    campaigns.push(response.body.id);

    return response.body;
}

function joinCampaign(user, code) {
    return api(user, 'post', '/api/campaigns/join')
        .send({ access_code: code });
}

async function prepareApplication(user = player) {
    const campaign = await prepareCampaign();

    const response = await joinCampaign(
        user,
        campaign.access_code
    );

    expect(response.status, JSON.stringify(response.body))
        .toBe(200);

    return campaign;
}

function getAllParticipants(user, campaignId) {
    return api(
        user,
        'get',
        `/api/campaigns/${campaignId}/all-participants`
    );
}

function getApprovedParticipants(user, campaignId) {
    return api(
        user,
        'get',
        `/api/campaigns/${campaignId}/participants`
    );
}

function changeStatus(user, campaignId, userId, status) {
    return api(
        user,
        'put',
        `/api/campaigns/${campaignId}/participants/${userId}`
    ).send({ status });
}

function getCampaign(user, campaignId) {
    return api(
        user,
        'get',
        `/api/campaigns/${campaignId}`
    );
}

beforeAll(async () => {
    const result = await pool.query(
        'SELECT id FROM game_systems WHERE name = $1',
        ['D&D 5e']
    );

    expect(result.rows.length).toBeGreaterThan(0);

    master = await prepareUser('master');
    otherMaster = await prepareUser('master');

    player = await prepareUser('player');
    secondPlayer = await prepareUser('player');
    thirdPlayer = await prepareUser('player');

    const response = await api(
        master,
        'post',
        '/api/worlds'
    ).send({
        name: `Test world ${randomUUID()}`,
        game_system_id: result.rows[0].id
    });

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    world = response.body;
});

afterAll(async () => {
    try {
        const result = await pool.query(
            'SELECT current_database() AS database'
        );

        if (result.rows[0].database !== 'ttrpg_test') {
            throw new Error('Unsafe database cleanup');
        }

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

            expect([200, 404]).toContain(response.status);
        }

        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-05 — Управление участниками кампаний', () => {

    it('IT-05-01: присоединение по действующему коду', async () => {
        const campaign = await prepareCampaign();

        const response = await joinCampaign(
            player,
            campaign.access_code
        );

        expect(response.status, JSON.stringify(response.body))
            .toBe(200);

        expect(response.body).toMatchObject({
            success: true,
            campaign_id: campaign.id,
            campaign_name: campaign.name
        });
    });

    it('IT-05-02: статус новой заявки pending', async () => {
        const campaign = await prepareApplication();

        const response = await getAllParticipants(
            master,
            campaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    user_id: player.id,
                    email: player.email,
                    status: 'pending'
                })
            ])
        );
    });

    it('IT-05-03: несуществующий код', async () => {
        const response = await joinCampaign(
            player,
            '000000'
        );

        expect(response.status).toBe(404);
    });

    it('IT-05-04: код отсутствует', async () => {
        const response = await joinCampaign(
            player,
            undefined
        );

        expect(response.status).toBe(400);
    });

    it('IT-05-05: пустой код', async () => {
        const response = await joinCampaign(player, '');

        expect(response.status).toBe(400);
    });

    it('IT-05-06: код короче шести цифр', async () => {
        const response = await joinCampaign(
            player,
            '12345'
        );

        expect(response.status).toBe(400);
    });

    it('IT-05-07: код из букв', async () => {
        const response = await joinCampaign(
            player,
            'abcdef'
        );

        expect(response.status).toBe(400);
    });

    it('IT-05-08: повторная заявка', async () => {
        const campaign = await prepareApplication();

        const response = await joinCampaign(
            player,
            campaign.access_code
        );

        expect(response.status).toBe(409);

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        expect(
            saved.body.filter(
                item => item.user_id === player.id
            )
        ).toHaveLength(1);
    });

    it('IT-05-09: присоединение без авторизации', async () => {
        const campaign = await prepareCampaign();

        const response = await joinCampaign(
            null,
            campaign.access_code
        );

        expect(response.status).toBe(401);
    });

    it('IT-05-10: получение всех заявок мастером', async () => {
        const campaign = await prepareApplication();

        const joined = await joinCampaign(
            secondPlayer,
            campaign.access_code
        );

        expect(joined.status).toBe(200);

        const response = await getAllParticipants(
            master,
            campaign.id
        );

        expect(response.status).toBe(200);

        expect(
            response.body.map(item => item.user_id)
        ).toEqual(
            expect.arrayContaining([
                player.id,
                secondPlayer.id
            ])
        );
    });

    it('IT-05-11: получение всех заявок игроком', async () => {
        const campaign = await prepareApplication();

        const response = await getAllParticipants(
            player,
            campaign.id
        );

        expect(response.status).toBe(403);
    });

    it('IT-05-12: одобрение заявки', async () => {
        const campaign = await prepareApplication();

        const response = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(response.status, JSON.stringify(response.body))
            .toBe(200);

        expect(response.body).toMatchObject({
            user_id: player.id,
            campaign_id: campaign.id,
            status: 'approved'
        });

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        expect(
            saved.body.find(
                item => item.user_id === player.id
            ).status
        ).toBe('approved');
    });

    it('IT-05-13: отклонение заявки', async () => {
        const campaign = await prepareApplication();

        const response = await changeStatus(
            master,
            campaign.id,
            player.id,
            'rejected'
        );

        expect(response.status).toBe(200);
        expect(response.body.status).toBe('rejected');

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        expect(
            saved.body.find(
                item => item.user_id === player.id
            ).status
        ).toBe('rejected');
    });

    it('IT-05-14: недопустимый статус заявки', async () => {
        const campaign = await prepareApplication();

        const response = await changeStatus(
            master,
            campaign.id,
            player.id,
            'invalid'
        );

        expect(response.status).toBe(400);

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        expect(
            saved.body.find(
                item => item.user_id === player.id
            ).status
        ).toBe('pending');
    });

    it('IT-05-15: изменение несуществующей заявки', async () => {
        const campaign = await prepareCampaign();

        const response = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(response.status).toBe(404);
    });

    it('IT-05-16: самостоятельное одобрение игроком', async () => {
        const campaign = await prepareApplication();

        const response = await changeStatus(
            player,
            campaign.id,
            player.id,
            'approved'
        );

        expect(response.status).toBe(403);

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        expect(
            saved.body.find(
                item => item.user_id === player.id
            ).status
        ).toBe('pending');
    });

    it('IT-05-17: изменение заявки посторонним мастером', async () => {
        const campaign = await prepareApplication();

        const response = await changeStatus(
            otherMaster,
            campaign.id,
            player.id,
            'approved'
        );

        expect(response.status).toBe(404);

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        expect(
            saved.body.find(
                item => item.user_id === player.id
            ).status
        ).toBe('pending');
    });

    it('IT-05-18: фильтрация одобренных участников', async () => {
        const campaign = await prepareApplication();

        for (const user of [secondPlayer, thirdPlayer]) {
            const response = await joinCampaign(
                user,
                campaign.access_code
            );

            expect(response.status).toBe(200);
        }

        const approved = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(approved.status).toBe(200);

        const rejected = await changeStatus(
            master,
            campaign.id,
            thirdPlayer.id,
            'rejected'
        );

        expect(rejected.status).toBe(200);

        const response = await getApprovedParticipants(
            master,
            campaign.id
        );

        expect(response.status).toBe(200);

        expect(response.body).toHaveLength(1);

        expect(response.body[0]).toMatchObject({
            user_id: player.id,
            status: 'approved'
        });
    });

    it('IT-05-19: просмотр заявок чужой кампании', async () => {
        const campaign = await prepareApplication();

        const response = await getAllParticipants(
            otherMaster,
            campaign.id
        );

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-05-20: доступ одобренного игрока к кампании', async () => {
        const campaign = await prepareApplication();

        const approved = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(approved.status).toBe(200);

        const response = await getCampaign(
            player,
            campaign.id
        );

        expect(response.status, JSON.stringify(response.body))
            .toBe(200);

        expect(response.body.id).toBe(campaign.id);
    });

    it('IT-05-21: доступ игрока с ожидающей заявкой', async () => {
        const campaign = await prepareApplication();

        const response = await getCampaign(
            player,
            campaign.id
        );

        expect(response.status).toBe(404);
    });

    it('IT-05-22: доступ игрока с отклонённой заявкой', async () => {
        const campaign = await prepareApplication();

        const rejected = await changeStatus(
            master,
            campaign.id,
            player.id,
            'rejected'
        );

        expect(rejected.status).toBe(200);

        const response = await getCampaign(
            player,
            campaign.id
        );

        expect(response.status).toBe(404);
    });
});


describe('IT-05 — Дополнительные проверки доступа', () => {

    it('IT-05-23: повторная заявка после одобрения', async () => {
        const campaign = await prepareApplication();

        const approved = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(approved.status).toBe(200);

        const response = await joinCampaign(
            player,
            campaign.access_code
        );

        expect(response.status).toBe(409);

        const saved = await getAllParticipants(
            master,
            campaign.id
        );

        expect(saved.status).toBe(200);

        const applications = saved.body.filter(
            item => item.user_id === player.id
        );

        expect(applications).toHaveLength(1);
        expect(applications[0].status).toBe('approved');
    });

    it('IT-05-24: доступ к миру одобренного игрока', async () => {
        const campaign = await prepareApplication();

        const approved = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(approved.status).toBe(200);

        const response = await api(
            player,
            'get',
            `/api/worlds/${world.id}`
        );

        expect(response.status).toBe(200);
        expect(response.body.id).toBe(world.id);
    });

    it('IT-05-25: посторонний игрок не видит мир', async () => {
        const response = await api(
            thirdPlayer,
            'get',
            `/api/worlds/${world.id}`
        );

        const outsider = await prepareUser('player');

        const denied = await api(
            outsider,
            'get',
            `/api/worlds/${world.id}`
        );

        expect(denied.status).toBe(404);
    });

    it('IT-05-26: отзыв доступа после отклонения', async () => {
        const campaign = await prepareApplication();

        const approved = await changeStatus(
            master,
            campaign.id,
            player.id,
            'approved'
        );

        expect(approved.status).toBe(200);

        const allowed = await getCampaign(
            player,
            campaign.id
        );

        expect(allowed.status).toBe(200);

        const rejected = await changeStatus(
            master,
            campaign.id,
            player.id,
            'rejected'
        );

        expect(rejected.status).toBe(200);

        const denied = await getCampaign(
            player,
            campaign.id
        );

        expect(denied.status).toBe(404);
    });

    it('IT-05-27: отзыв доступа к миру', async () => {
        const isolatedPlayer = await prepareUser('player');

        const campaign = await prepareApplication(
            isolatedPlayer
        );

        const approved = await changeStatus(
            master,
            campaign.id,
            isolatedPlayer.id,
            'approved'
        );

        expect(approved.status).toBe(200);

        const allowed = await api(
            isolatedPlayer,
            'get',
            `/api/worlds/${world.id}`
        );

        expect(allowed.status).toBe(200);

        const rejected = await changeStatus(
            master,
            campaign.id,
            isolatedPlayer.id,
            'rejected'
        );

        expect(rejected.status).toBe(200);

        const denied = await api(
            isolatedPlayer,
            'get',
            `/api/worlds/${world.id}`
        );

        expect(denied.status).toBe(404);
    });
});

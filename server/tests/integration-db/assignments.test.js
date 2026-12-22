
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

let master;
let otherMaster;
let player;
let secondPlayer;
let pendingPlayer;
let rejectedPlayer;
let outsider;

let world;
let foreignWorld;
let campaign;
let foreignCharacter;

const emails = [];
const worlds = [];
const characters = [];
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

async function prepareCampaign() {
    const response = await api(
        master,
        'post',
        '/api/campaigns'
    ).send({
        world_id: world.id,
        name: `Test campaign ${randomUUID()}`
    });

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    campaigns.push(response.body.id);

    return response.body;
}

async function prepareCharacter(
    owner = master,
    targetWorld = world,
    type = 'pc'
) {
    const response = await api(
        owner,
        'post',
        `/api/worlds/${targetWorld.id}/characters`
    ).send({
        type,
        name: `Test character ${randomUUID()}`,
        level: 1,
        stats: {
            strength: 14,
            dexterity: 12
        }
    });

    expect(response.status, JSON.stringify(response.body))
        .toBe(201);

    characters.push({
        id: response.body.id,
        owner
    });

    return response.body;
}

async function prepareParticipant(user, status) {
    const joined = await api(
        user,
        'post',
        '/api/campaigns/join'
    ).send({
        access_code: campaign.access_code
    });

    expect(joined.status, JSON.stringify(joined.body))
        .toBe(200);

    if (status !== 'pending') {
        const updated = await api(
            master,
            'put',
            `/api/campaigns/${campaign.id}/participants/${user.id}`
        ).send({ status });

        expect(updated.status, JSON.stringify(updated.body))
            .toBe(200);
    }
}

function assign(
    user,
    characterId,
    playerId,
    campaignId = campaign.id
) {
    return api(
        user,
        'post',
        `/api/campaigns/${campaignId}/assign-character`
    ).send({
        character_id: characterId,
        user_id: playerId
    });
}

function getAssignments(
    user = master,
    campaignId = campaign.id
) {
    return api(
        user,
        'get',
        `/api/campaigns/${campaignId}/characters`
    );
}


async function expectNotAssigned(characterId) {
    const response = await getAssignments();

    expect(response.status).toBe(200);

    expect(
        response.body.some(
            item => item.id === characterId
        )
    ).toBe(false);

    const saved = await queryAsUser(
        master.id,
        `SELECT campaign_id, character_id, user_id
         FROM character_assignments
         WHERE campaign_id = $1
           AND character_id = $2`,
        [campaign.id, characterId]
    );

    expect(saved.rows).toHaveLength(0);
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
    secondPlayer = await prepareUser('player');
    pendingPlayer = await prepareUser('player');
    rejectedPlayer = await prepareUser('player');
    outsider = await prepareUser('player');

    world = await prepareWorld(
        master,
        gameSystemId
    );

    foreignWorld = await prepareWorld(
        otherMaster,
        gameSystemId
    );

    campaign = await prepareCampaign();

    await prepareParticipant(player, 'approved');
    await prepareParticipant(secondPlayer, 'approved');
    await prepareParticipant(pendingPlayer, 'pending');
    await prepareParticipant(rejectedPlayer, 'rejected');

    foreignCharacter = await prepareCharacter(
        otherMaster,
        foreignWorld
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

        for (const item of characters) {
            const response = await api(
                item.owner,
                'delete',
                `/api/characters/${item.id}`
            );

            expect([200, 404])
                .toContain(response.status);
        }

        for (const item of worlds) {
            const response = await api(
                item.owner,
                'delete',
                `/api/worlds/${item.id}`
            );

            expect([200, 404])
                .toContain(response.status);
        }

        await deleteTestUsers(emails);
    } finally {
        await pool.end();
    }
});

describe('IT-07 — Назначение персонажей', () => {

    it('IT-07-01: назначение PC одобренному игроку', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            player.id
        );

        expect(response.status, JSON.stringify(response.body))
            .toBe(200);

        expect(response.body.success).toBe(true);

        const saved = await getAssignments();

        expect(saved.status).toBe(200);

        expect(saved.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: character.id,
                    user_id: player.id
                })
            ])
        );
    });

    it('IT-07-02: получение назначенных персонажей', async () => {
        const character = await prepareCharacter();

        const assigned = await assign(
            master,
            character.id,
            player.id
        );

        expect(assigned.status).toBe(200);

        const response = await getAssignments();

        expect(response.status).toBe(200);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: character.id,
                    world_id: world.id,
                    name: character.name,
                    level: character.level,
                    stats: character.stats,
                    user_id: player.id,
                    player_email: player.email
                })
            ])
        );
    });

    it('IT-07-03: переназначение другому игроку', async () => {
        const character = await prepareCharacter();

        const first = await assign(
            master,
            character.id,
            player.id
        );

        expect(first.status).toBe(200);

        const second = await assign(
            master,
            character.id,
            secondPlayer.id
        );

        expect(second.status).toBe(200);

        const saved = await getAssignments();

        expect(saved.status).toBe(200);

        const matches = saved.body.filter(
            item => item.id === character.id
        );

        expect(matches).toHaveLength(1);
        expect(matches[0].user_id).toBe(secondPlayer.id);
    });

    it('IT-07-04: повторное назначение тому же игроку', async () => {
        const character = await prepareCharacter();

        for (let i = 0; i < 2; i++) {
            const response = await assign(
                master,
                character.id,
                player.id
            );

            expect(response.status).toBe(200);
        }

        const saved = await getAssignments();

        expect(saved.status).toBe(200);

        expect(
            saved.body.filter(
                item => item.id === character.id
            )
        ).toHaveLength(1);
    });

    it('IT-07-05: отсутствует character_id', async () => {
        const response = await assign(
            master,
            undefined,
            player.id
        );

        expect(response.status).toBe(400);
    });

    it('IT-07-06: отсутствует user_id', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            undefined
        );

        expect(response.status).toBe(400);
    });

    it('IT-07-07: назначение без авторизации', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            null,
            character.id,
            player.id
        );

        expect(response.status).toBe(401);

        await expectNotAssigned(character.id);
    });

    it('IT-07-08: назначение игроком', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            player,
            character.id,
            player.id
        );

        expect(
            response.status,
            JSON.stringify(response.body)
        ).toBe(403);

        await expectNotAssigned(character.id);
    });

    it('IT-07-09: назначение посторонним мастером', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            otherMaster,
            character.id,
            player.id
        );

        expect(
            [403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        await expectNotAssigned(character.id);
    });

    it('IT-07-10: просмотр назначений чужой кампании', async () => {
        const character = await prepareCharacter();

        const assigned = await assign(
            master,
            character.id,
            player.id
        );

        expect(assigned.status).toBe(200);

        const response = await getAssignments(otherMaster);

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    it('IT-07-11: назначение персонажа другого мира', async () => {
        const response = await assign(
            master,
            foreignCharacter.id,
            player.id
        );

        expect(
            [400, 403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
        await expectNotAssigned(foreignCharacter.id);
    });

    it('IT-07-12: назначение персонажа mpc', async () => {
        const character = await prepareCharacter(
            master,
            world,
            'mpc'
        );

        const response = await assign(
            master,
            character.id,
            player.id
        );

        expect(
            [400, 403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
        await expectNotAssigned(character.id);
    });

    it('IT-07-13: назначение игроку без одобрения', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            pendingPlayer.id
        );

        expect(
            [400, 403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        await expectNotAssigned(character.id);
    });

    it('IT-07-14: назначение постороннему игроку', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            outsider.id
        );

        expect(
            [400, 403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        await expectNotAssigned(character.id);
    });

    it('IT-07-15: несуществующий персонаж', async () => {
        const response = await assign(
            master,
            -1,
            player.id
        );

        expect(
            [400, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);
    });

    it('IT-07-16: несуществующий пользователь', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            -1
        );

        expect(
            [400, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        await expectNotAssigned(character.id);
    });

    it('IT-07-17: назначение игроку с отклонённой заявкой', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            rejectedPlayer.id
        );

        expect(
            [400, 403, 404],
            JSON.stringify(response.body)
        ).toContain(response.status);

        await expectNotAssigned(character.id);
    });

    it('IT-07-18: просмотр списка без авторизации', async () => {
        const response = await getAssignments(null);

        expect(response.status).toBe(401);
    });
});


describe('IT-07 — Дополнительная валидация', () => {

    it.each([
        ['IT-07-19', 0],
        ['IT-07-20', -1],
        ['IT-07-21', 1.5],
        ['IT-07-22', '15abc'],
        ['IT-07-23', true],
        ['IT-07-24', [1]],
        ['IT-07-25', null],
        ['IT-07-26', 2147483648]
    ])('%s: недопустимый ID персонажа (%s)', async (id, value) => {
        const response = await assign(
            master,
            value,
            player.id
        );

        expect(response.status).toBe(400);
    });

    it('IT-07-27: недопустимый ID пользователя', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            `${player.id}abc`
        );

        expect(response.status).toBe(400);

        await expectNotAssigned(character.id);
    });

    it('IT-07-28: недопустимый ID кампании', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            player.id,
            `${campaign.id}abc`
        );

        expect(response.status).toBe(400);

        await expectNotAssigned(character.id);
    });

    it('IT-07-29: назначение персонажа мастеру', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            master.id
        );

        expect(response.status).toBe(400);

        await expectNotAssigned(character.id);
    });

    it('IT-07-30: несуществующая кампания', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            character.id,
            player.id,
            2147483647
        );

        expect(response.status).toBe(404);

        await expectNotAssigned(character.id);
    });

    it('IT-07-31: корректные строковые идентификаторы', async () => {
        const character = await prepareCharacter();

        const response = await assign(
            master,
            String(character.id),
            String(player.id),
            String(campaign.id)
        );

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const saved = await getAssignments();

        expect(saved.status).toBe(200);

        expect(saved.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: character.id,
                    user_id: player.id
                })
            ])
        );
    });
});
